import {checkFetched,inventoryReceipt} from './category.mjs';
import {unlinkedPage,ownerGap} from './unlinked.mjs';
import {linkedPage} from './links.mjs';
import {ancillaryPage} from './ancillary.mjs';
import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {withCheckpoint} from './checkpoint.mjs';
import {WikiClient} from './client.mjs';
import {indexFor} from './evidence.mjs';
import {verifyReport} from './report.mjs';
import {parseGeneral, parseSkills, uniqueRecords, sourceFor, wikiText, countCapabilities, materialScope, versionCoverage} from './parse.mjs';

export function buildSnapshot({generalPages, skillPages, inventories, failures = [], indexSource = null, fetchedAt}, {observe} = {}) {
  const issues = [...failures];
  const generals = [];
  const skills = [];
  const unlinked = [];
  for (const page of generalPages) {
    try { generals.push(parseGeneral(page)); }
    catch (error) { issues.push({stage: 'general-parse', pageId: page.pageid, title: page.title, message: error.message}); }
  }
  const byName = new Map();
  const ambiguousNames = new Set();
  for (const general of generals) {
    for (const name of new Set([general.name, general.source.title])) {
      if (ambiguousNames.has(name)) continue;
      const previous = byName.get(name);
      if (previous && previous.id !== general.id) {
        issues.push({stage: 'general-identity', title: name, message: 'Ambiguous general name'});
        byName.delete(name);
        ambiguousNames.add(name);
      } else byName.set(name, general);
    }
  }
  let parsedSkillPages = 0;
  const excludedPages=[],mixedExclusions=[];
  const ancillaryPages=[];
  const record = (skill,text) => {
    skill.index=indexFor(text,skill.types);
    observe?.(skill,text);
  };
  const knownOwners=new Set([...byName.keys(),...ambiguousNames]);
  // Resolve linked marker rules only after the ordinary skill rows. A
  // missing parent remains an acquisition issue, never an invented owner.
  for (const page of [...skillPages].sort((a,b)=>Number(linkedPage(a.pageid))-Number(linkedPage(b.pageid)))) {
    try {
      const independent=unlinkedPage(page,knownOwners,record);
      if(independent){
        unlinked.push(...independent);
        issues.push(ownerGap(independent[0]));
        parsedSkillPages++;
        continue;
      }
      const info=ancillaryPage(page,byName);
      if(info){
        ancillaryPages.push(info);
        parsedSkillPages++;
        continue;
      }
      const excludedOwners=new Set();
      const parsed=parseSkills(page,byName,record,excludedOwners,skills);
      if(!parsed.length)excludedPages.push({source:sourceFor(page),generalIds:[...excludedOwners].sort()});
      else if(excludedOwners.size)mixedExclusions.push({
        pageId:page.pageid,revisionId:sourceFor(page).revisionId,generalIds:[...excludedOwners].sort(),
        sourceSha256:createHash('sha256').update(wikiText(page)).digest('hex'),
      });
      skills.push(...parsed);
      parsedSkillPages++;
    }
    catch (error) { issues.push({stage: 'skill-parse', pageId: page.pageid, title: page.title, message: error.message}); }
  }
  const uniqueGenerals = uniqueRecords(generals);
  const uniqueSkills = uniqueRecords(skills);
  const uniqueUnlinked = uniqueRecords(unlinked);
  const included = uniqueGenerals.filter(item => item.inclusion === 'included');
  const references = uniqueGenerals.filter(item => item.inclusion === 'reference');
  const excluded = uniqueGenerals.filter(item => item.inclusion === 'excluded');
  const unresolved = uniqueGenerals.filter(item => item.inclusion === 'unresolved');
  for (const general of unresolved) issues.push({stage: 'general-classification', title: general.name, message: general.issues.join(', ')});
  const represented = new Set(uniqueSkills.filter(item => !item.ownerType).map(item => item.generalId));
  const referenceOwners = new Set(uniqueSkills.filter(item => item.ownerType === 'reference').map(item => item.generalId));
  const noSkills = included.filter(item => !represented.has(item.id)).map(item => item.id);
  for (const id of noSkills) issues.push({stage: 'general-coverage', generalId: id, message: 'No skill material found'});
  const countsMatch = inventories.length === 2 && inventories.every(item => item.complete && item.enumerated > 0)
    && inventories.find(item => item.category === '分类:武将')?.enumerated === generalPages.length
    && inventories.find(item => item.category === '分类:技能')?.enumerated === skillPages.length;
  const capabilityCounts = countCapabilities(uniqueSkills);
  const unlinkedCapabilityCounts = countCapabilities(uniqueUnlinked);
  const manifest = {
    schemaVersion: 1, source: 'biligame-msgs', fetchedAt, indexSource,
    scope: materialScope(),
    status: countsMatch && !issues.length ? 'complete' : 'incomplete',
    semanticStatus: 'unreviewed', admissionStatus: 'material-only',
    inventories: inventories.map(item=>inventoryReceipt(item,item.category==='分类:武将'?generalPages:skillPages)),
    counts: {
      generalPagesFetched: generalPages.length, generalsParsed: uniqueGenerals.length,
      includedGenerals: included.length, excludedGenerals: excluded.length, unresolvedGenerals: unresolved.length,
      referencePages: references.length, referencesWithSkills: referenceOwners.size,
      referenceVariants: uniqueSkills.filter(item => item.ownerType === 'reference').length,
      linkedVariants: uniqueSkills.filter(item => item.ownerType === 'linked').length,
      skillPagesFetched: skillPages.length, skillPagesParsed: parsedSkillPages,
      ruleBearingPages: new Set(uniqueSkills.map(s=>s.source.pageId)).size, excludedSkillPages:excludedPages.length,
      ancillaryPages:ancillaryPages.length, inheritedVariants:uniqueSkills.filter(x=>x.modeDefaults).length,
      skillVariants: uniqueSkills.length, generalsWithSkills: represented.size,
      unlinkedSkillPages: new Set(uniqueUnlinked.map(s=>s.source.pageId)).size,
      unlinkedVariants: uniqueUnlinked.length, totalVariants: uniqueSkills.length + uniqueUnlinked.length,
    },
    versionCoverage:versionCoverage([...uniqueSkills,...uniqueUnlinked]),
    ancillaryPages, excludedPages, mixedExclusions, capabilityCounts, unlinkedCapabilityCounts, issues,
    completenessMeaning: 'Acquisition and parsing coverage only; lexical tags do not establish semantic equivalence or runtime admission.',
    rights: 'Only names, classification, revision references, fingerprints, and independently selected mechanism labels are published. Descriptions, voice lines, artwork, and audio are not redistributed.',
  };
  return {manifest, generals: uniqueGenerals, skills: uniqueSkills, unlinked: uniqueUnlinked};
}

export async function collect(client, progress = () => {}) {
  const collection = {generalPages: [], skillPages: [], inventories: [], failures: [], indexSource: null, fetchedAt: new Date().toISOString()};
  let stage = 'index';
  try {
    const index = await client.request({action: 'query', titles: '武将图鉴', prop: 'revisions', rvprop: 'ids|timestamp'});
    collection.indexSource = sourceFor(Object.values(index.query?.pages ?? {})[0] ?? {});
    for (const [category, field] of [['分类:武将', 'generalPages'], ['分类:技能', 'skillPages']]) {
      stage = `enumerate:${category}`;
      const inventory = await client.category(category);
      collection.inventories.push(inventory);
      progress({stage, enumerated: inventory.enumerated, expected: inventory.expected});
      for (let start = 0; start < inventory.members.length; start += 50) {
        stage = `fetch:${category}`;
        const members = inventory.members.slice(start, start + 50);
        const pages=await client.pages(members.map(item => item.pageid));
        if(checkFetched(pages,members,category).size)throw Error('Missing category member in batch');
        collection[field].push(...pages);
        progress({stage, fetched: collection[field].length, total: inventory.enumerated});
      }
    }
  } catch (error) {
    collection.failures.push({stage, message: error.message, ...(error.details ?? {})});
  }
  return collection;
}

export async function saveSnapshot(output, snapshot) {
  await mkdir(output, {recursive: true});
  let prior;
  try { prior = JSON.parse(await readFile(resolve(output, 'manifest.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (prior?.status === 'complete' && snapshot.manifest.status !== 'complete') {
    await writeFile(resolve(output, 'last-attempt.json'), `${JSON.stringify(snapshot.manifest, null, 2)}\n`);
    return {published: false, reason: 'preserved-complete-snapshot'};
  }
  if(prior?.artifacts?.['evidence.json']&&!snapshot.evidence)
    throw Error('Existing analysis would be lost. Use a fresh directory or publish with validated evidence.');
  const lines=rows=>rows.length?'[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]':'[]';
  const data = {
    generals: `${JSON.stringify(snapshot.generals, null, 2)}\n`,
    skills: `${lines(snapshot.skills)}\n`,
    unlinked: `${lines(snapshot.unlinked)}\n`,
  };
  if(snapshot.evidence){
    verifyReport(snapshot,snapshot.evidence);
    const {analyzed,missing,...info}=snapshot.evidence;
    data.evidence=JSON.stringify(info,null,2).slice(0,-2)+',\n"analyzed":'+lines(analyzed)+',\n"missing":'+lines(missing)+'}\n';
  }
  const manifest = {...snapshot.manifest, artifacts: Object.fromEntries(Object.entries(data).map(([name, text]) => [
    `${name}.json`, {sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text)},
  ]))};
  data.manifest = `${JSON.stringify(manifest, null, 2)}\n`;
  for (const [name, text] of Object.entries(data)) {
    const path = resolve(output, `${name}.json`);
    await writeFile(`${path}.tmp`, text);
    await rename(`${path}.tmp`, path);
  }
  return {published: true};
}

async function main() {
  const args = process.argv.slice(2);
  const options = {};
  while (args.length) {
    const option = args.shift();
    if (!['--output', '--from-archive', '--checkpoint', '--interval-ms'].includes(option) || !args.length) throw new Error(`Unknown or missing option: ${option}`);
    options[option.slice(2)] = args.shift();
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const output = resolve(options.output ?? resolve(root, 'content/skill-materials'));
  const intervalMs = Number(options['interval-ms'] ?? 30000);
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1250 || intervalMs > 3_600_000) throw new Error('Invalid request interval');
  const client = new WikiClient({intervalMs});
  if (options.checkpoint) {
    if (options['from-archive'] || resolve(options.checkpoint) === output) throw new Error('Expected a separate, private checkpoint directory');
    withCheckpoint(client, resolve(options.checkpoint));
  }
  const collection = options['from-archive']
    ? JSON.parse(await readFile(options['from-archive'], 'utf8'))
    : await collect(client, progress => console.error(JSON.stringify(progress)));
  const snapshot = buildSnapshot(collection);
  const receipt = await saveSnapshot(output, snapshot);
  console.log(JSON.stringify({status: snapshot.manifest.status, counts: snapshot.manifest.counts, issues: snapshot.manifest.issues, ...receipt}, null, 2));
  if (snapshot.manifest.status !== 'complete') process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
