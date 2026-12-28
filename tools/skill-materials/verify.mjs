import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {uniqueRecords, capabilityPatterns, excludedPacks} from './parse.mjs';

export async function verifySnapshot(directory, {requireComplete = false} = {}) {
  const manifest = JSON.parse(await readFile(resolve(directory, 'manifest.json'), 'utf8'));
  const data = {};
  for (const name of ['generals', 'skills']) {
    const body = await readFile(resolve(directory, `${name}.json`));
    const digest = createHash('sha256').update(body).digest('hex');
    const expected = manifest.artifacts?.[`${name}.json`];
    if (expected?.sha256 !== digest || expected?.bytes !== body.length) throw new Error(`Snapshot artifact mismatch: ${name}`);
    data[name] = JSON.parse(body);
    if (!Array.isArray(data[name]) || uniqueRecords(data[name]).length !== data[name].length) throw new Error(`Duplicate or malformed ${name}`);
  }
  if (manifest.schemaVersion !== 1 || !['complete', 'incomplete'].includes(manifest.status)) throw new Error('Unknown material manifest schema/status');
  if (manifest.semanticStatus !== 'unreviewed' || manifest.admissionStatus !== 'material-only') throw new Error('Unproven material admission claim');
  const generals = new Map(data.generals.map(item => [item.id, item]));
  const tags = new Set(capabilityPatterns.map(([tag]) => tag));
  for (const general of data.generals) {
    if (general.packs.some(pack => excludedPacks.has(pack)) && general.inclusion !== 'excluded') throw new Error(`Excluded pack entered corpus: ${general.name}`);
    if (!Number.isInteger(general.source?.revisionId) || !Number.isInteger(general.source?.pageId)) throw new Error(`Missing general revision: ${general.id}`);
  }
  for (const skill of data.skills) {
    if (generals.get(skill.generalId)?.inclusion !== 'included') throw new Error(`Unresolved owner: ${skill.id}`);
    if (!Number.isInteger(skill.source?.revisionId) || !Number.isInteger(skill.source?.pageId)) throw new Error(`Missing skill revision: ${skill.id}`);
    if (!skill.version || skill.admission !== 'material-only' || skill.requirements?.reviewStatus !== 'unreviewed') throw new Error(`Invalid skill material: ${skill.id}`);
    if (skill.requirements.capabilityTags.some(tag => !tags.has(tag))) throw new Error(`Unknown requirement tag: ${skill.id}`);
  }
  if (manifest.counts.generalsParsed !== data.generals.length || manifest.counts.skillVariants !== data.skills.length) throw new Error('Material count mismatch');
  for (const value of Object.values(manifest.counts)) if (!Number.isInteger(value) || value < 0) throw new Error('Invalid material counter');
  const included = data.generals.filter(item => item.inclusion === 'included').length;
  const excluded = data.generals.filter(item => item.inclusion === 'excluded').length;
  const unresolved = data.generals.filter(item => item.inclusion === 'unresolved').length;
  if (included !== manifest.counts.includedGenerals || excluded !== manifest.counts.excludedGenerals || unresolved !== manifest.counts.unresolvedGenerals) throw new Error('Classification count mismatch');
  if (manifest.status === 'complete') {
    if (manifest.issues.length || manifest.inventories.length !== 2 || manifest.inventories.some(item => !item.complete || item.expected !== item.enumerated)) throw new Error('Invalid completeness claim');
    const generalInventory = manifest.inventories.find(item => item.category === '分类:武将');
    const skillInventory = manifest.inventories.find(item => item.category === '分类:技能');
    if (generalInventory?.enumerated !== data.generals.length || generalInventory?.enumerated !== manifest.counts.generalPagesFetched ||
        skillInventory?.enumerated !== manifest.counts.skillPagesFetched || manifest.counts.skillPagesParsed !== manifest.counts.skillPagesFetched) throw new Error('Source count does not match acquired material');
    const represented = new Set(data.skills.map(item => item.generalId));
    if (data.generals.some(item => item.inclusion === 'unresolved' || item.inclusion === 'included' && !represented.has(item.id))) throw new Error('Incomplete general coverage');
  }
  if (requireComplete && manifest.status !== 'complete') throw new Error(`Source acquisition incomplete: ${manifest.issues.map(item => item.message).join('; ')}`);
  return {status: manifest.status, counts: manifest.counts, semanticStatus: manifest.semanticStatus};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const requireComplete = args.includes('--require-complete');
  const paths = args.filter(item => item !== '--require-complete');
  if (paths.length > 1) throw new Error('Usage: node verify.mjs [directory] [--require-complete]');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  verifySnapshot(resolve(paths[0] ?? resolve(root, 'content/skill-materials')), {requireComplete})
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
