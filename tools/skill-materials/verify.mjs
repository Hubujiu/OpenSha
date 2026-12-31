import {verifyInventories} from './category.mjs';
import {checkUnlinked,allMaterials} from './unlinked.mjs';
import {checkLinkedRules} from './links.mjs';
import {isDeepStrictEqual} from 'node:util';
import {validatePages,assertSource} from './ancillary.mjs';
import {verifyDefaults} from './modes.mjs';
import {readFile,readdir} from 'node:fs/promises';
import {checkIndex,unavailable} from './evidence.mjs';
import {verifyReport} from './report.mjs';
import {createHash} from 'node:crypto';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {versionCoverage,excludedCategoryNames,materialScope,countCapabilities,verifyHistorySlots, ownerEvidence, uniqueRecords, skillIdentity, skillRepair, capabilityPatterns, excludedPacks, referenceRevisions} from './parse.mjs';

function acquisitionGaps(manifest){
  const counts=manifest.inventories.flatMap(i=>{
    const gaps=[];
    if(!i.complete)gaps.push(i.category+' ns='+i.namespace+' enumerated='+i.enumerated+' expected='+i.expected);
    if(i.pending?.length)gaps.push(i.category+' pending='+i.pending.length);
    return gaps;
  });
  const issues=manifest.issues.map(i=>i.stage==='owner-unlinked'?
    i.stage+' '+i.pageId+' ('+i.declaredOwner+')':i.stage+' '+i.message);
  return [...counts,...issues];
}

export async function verifySnapshot(directory, {requireComplete = false, requireAnalysis = false} = {}) {
  const manifest = JSON.parse(await readFile(resolve(directory, 'manifest.json'), 'utf8'));
  const data = {};
  for (const name of ['generals', 'skills', 'unlinked']) {
    const body = await readFile(resolve(directory, `${name}.json`));
    const digest = createHash('sha256').update(body).digest('hex');
    const expected = manifest.artifacts?.[`${name}.json`];
    if (expected?.sha256 !== digest || expected?.bytes !== body.length) throw new Error(`Snapshot artifact mismatch: ${name}`);
    data[name] = JSON.parse(body);
    if (!Array.isArray(data[name]) || uniqueRecords(data[name]).length !== data[name].length) throw new Error(`Duplicate or malformed ${name}`);
  }
  if (manifest.schemaVersion !== 1 || !['complete', 'incomplete'].includes(manifest.status)) throw new Error('Unknown material manifest schema/status');
  if (manifest.semanticStatus !== 'unreviewed' || manifest.admissionStatus !== 'material-only') throw new Error('Unproven material admission claim');
  if(manifest.source!=='biligame-msgs'||!isDeepStrictEqual(manifest.scope,materialScope()))
    throw Error('Unexpected material scope');
  if(manifest.indexSource){
    assertSource(manifest.indexSource);
    if(manifest.indexSource.title!=='武将图鉴')throw Error('Unexpected material index');
  }
  const generals = new Map(data.generals.map(item => [item.id, item]));
  const tags = new Set(capabilityPatterns.map(([tag]) => tag));
  for (const general of data.generals) {
    if (!['included','excluded','unresolved','reference'].includes(general.inclusion))
      throw new Error(`Missing general classification: ${general.id}`);
    const entry = referenceRevisions.get(general.source?.pageId);
    if (general.inclusion === 'reference') {
      const recipient = general.source?.pageId === 16985;
      const valid = recipient ?
        isDeepStrictEqual(general.modes,['身份','欢乐']) && isDeepStrictEqual(general.packs,['无']) &&
          !general.nationalPacks.length && general.classificationEvidence==='recipient-page' :
        isDeepStrictEqual(general.modes,['国战']) && !general.packs.length && !general.nationalPacks.length;
      if (!entry || entry[0] !== general.source.revisionId || entry[1] !== general.name || general.name !== general.source.title || !valid)
        throw new Error(`Unreviewed reference page: ${general.id}`);
    }
    if (general.inclusion === 'included' && (entry || general.packs.includes('无') || general.classificationEvidence==='recipient-page'))
      throw new Error('Reference page counted as a playable general: '+general.id);
    if (general.inclusion === 'included' && !general.packs.length && !general.nationalPacks.length &&
        !(general.source?.pageId === 2862 && general.source.revisionId === 34824 && general.name === '牛金' &&
          general.modes.length === 1 && general.modes[0] === '1V1' && general.classificationEvidence === 'solo-acquisition'))
      throw new Error(`Missing general package: ${general.id}`);
    if (general.packs.some(pack => excludedPacks.has(pack)) && general.inclusion !== 'excluded') throw new Error(`Excluded pack entered corpus: ${general.name}`);
    assertSource(general.source);
    if(general.id!=='biligame-msgs:general:'+general.source.pageId||typeof general.name!=='string'||!general.name.trim())
      throw Error('Invalid general identity');
    const packExclusions=general.packs.filter(p=>excludedPacks.has(p));
    if(!Array.isArray(general.exclusionReasons)||!Array.isArray(general.issues)||
       !isDeepStrictEqual(packExclusions,general.exclusionReasons.slice(0,packExclusions.length))||
       general.exclusionReasons.slice(packExclusions.length).some(k=>!excludedCategoryNames.has(k))||
       (general.exclusionReasons.length!==0)!==(general.inclusion==='excluded')||
       (general.inclusion!=='excluded'&&!!general.issues.length!==(general.inclusion==='unresolved')))
      throw Error('General classification evidence mismatch');
  }
  const skillsById=new Map(data.skills.map(row=>[row.id,row]));
  for (const skill of allMaterials(data)) {
    checkIndex(skill.index);
    unavailable(skill);
    if (!skill.version || skill.admission !== 'material-only' || skill.requirements?.reviewStatus !== 'unreviewed' ||
        skill.requirements.detection !== 'lexical-candidates-v1') throw new Error(`Invalid skill material: ${skill.id}`);
    const candidates=skill.requirements.capabilityTags;
    if (!Array.isArray(candidates)||!isDeepStrictEqual(candidates,[...tags].filter(t=>candidates.includes(t)))||
        Object.keys(skill.index.labels).some(key=>key.startsWith('atom.')&&!candidates.includes(key.slice(5))))
      throw new Error(`Unknown requirement tag: ${skill.id}`);
  }
  const unlinkedPages=checkUnlinked(manifest,data.unlinked,data.skills,data.generals);
  if(!isDeepStrictEqual(manifest.capabilityCounts,countCapabilities(data.skills))||
     !isDeepStrictEqual(manifest.unlinkedCapabilityCounts,countCapabilities(data.unlinked)))
    throw Error('Capability count mismatch');
  for (const skill of data.skills) {
    if (skill.ownerType !== undefined && !['reference','linked'].includes(skill.ownerType)) throw new Error(`Unknown owner type: ${skill.id}`);
    if (generals.get(skill.generalId)?.inclusion !== (skill.ownerType === 'reference' ? 'reference' : 'included')) throw new Error(`Unresolved owner: ${skill.id}`);
    if (!Number.isInteger(skill.source?.revisionId) || !Number.isInteger(skill.source?.pageId)) throw new Error(`Missing skill revision: ${skill.id}`);
    const owner=generals.get(skill.generalId);
    if(skill.generalName!==owner.name||!isDeepStrictEqual(skill.generalSource,owner.source)||
       !isDeepStrictEqual(skill.packs,owner.packs)||!isDeepStrictEqual(skill.nationalPacks,owner.nationalPacks)||
       !isDeepStrictEqual(skill.ownerRedirect,ownerEvidence(skill.source,owner,skill.historical,skill.name,skill.version)))
      throw Error('Unverified skill owner evidence: '+skill.id);
    if (skill.repair !== skillRepair(skill.source)) throw new Error(`Unreviewed skill correction: ${skill.id}`);
    if (skill.repair==='paired-history-in-mode' &&
      (skill.generalName!=='高望'||skill.version!=='经典'||(skill.historical ?
        !['爆料版','I版'].includes(skill.historical)||skill.name!=='安弱':skill.name!=='妙语')))throw Error('Invalid paired history');
    if(skill.repair==='lowercase-solo'&&(skill.name!=='奇谋'||skill.generalName!=='界魏延'||
      !['经典','1V1'].includes(skill.version)||skill.historical))throw Error('Invalid solo mode');
    if(skill.repair==='identity-label'&&(skill.name!=='雄争'||skill.generalName!=='马腾'||
      owner.source.pageId!==1292||skill.ordinal!=='2'||skill.historical||skill.version!=='经典'))
      throw Error('Invalid identity mode label');
    const solo=skill.repair==='lowercase-solo'&&skill.version==='1V1';
    const declared=solo?'1v1':skill.repair==='paired-history-in-mode'?skill.historical:skill.historical ? undefined : {'identity-label':'身份','owner-in-mode':'嵇康','history-in-mode':'测试服原版'}[skill.repair];
    if (skill.declaredVersion !== declared || declared && !solo && skill.version !== '经典') throw Error('Invalid source mode correction');
    if (skill.id !== skillIdentity(skill.source.pageId, generals.get(skill.generalId).source.pageId, skill.version, skill.historical, skill.templateIndex) ||
        skill.historical !== undefined && (typeof skill.historical !== 'string' || !skill.historical.trim()) ||
        !/^[a-f0-9]{64}$/.test(skill.ruleFingerprint)) throw new Error(`Invalid variant identity: ${skill.id}`);
    verifyDefaults(skill,skillsById,skillIdentity(skill.source.pageId,generals.get(skill.generalId).source.pageId,'经典',skill.historical));
  }
  if(checkLinkedRules(data.skills)!==(manifest.counts.linkedVariants??0))throw Error('Linked rule count mismatch');
  verifyHistorySlots(data.skills);
  if(!isDeepStrictEqual(manifest.versionCoverage,versionCoverage(allMaterials(data))))throw Error('Version coverage mismatch');
  validatePages(manifest,data.skills,generals,unlinkedPages);
  if ((manifest.counts.inheritedVariants??0)!==data.skills.filter(x=>x.modeDefaults).length)throw Error('Variant inheritance count mismatch');
  if (manifest.counts.generalsParsed !== data.generals.length || manifest.counts.skillVariants !== data.skills.length) throw new Error('Material count mismatch');
  for (const value of Object.values(manifest.counts)) if (!Number.isInteger(value) || value < 0) throw new Error('Invalid material counter');
  const included = data.generals.filter(item => item.inclusion === 'included').length;
  const excluded = data.generals.filter(item => item.inclusion === 'excluded').length;
  const unresolved = data.generals.filter(item => item.inclusion === 'unresolved').length;
  if (included !== manifest.counts.includedGenerals || excluded !== manifest.counts.excludedGenerals || unresolved !== manifest.counts.unresolvedGenerals) throw new Error('Classification count mismatch');
  const references = data.generals.filter(item => item.inclusion === 'reference');
  const extras = data.skills.filter(item => item.ownerType === 'reference');
  if (references.length !== (manifest.counts.referencePages ?? 0) ||
      extras.length !== (manifest.counts.referenceVariants ?? 0) ||
      new Set(extras.map(item => item.generalId)).size !== (manifest.counts.referencesWithSkills ?? 0) ||
      new Set(data.skills.filter(item => !item.ownerType).map(item => item.generalId)).size !== manifest.counts.generalsWithSkills ||
      included + excluded + unresolved + references.length !== data.generals.length) throw new Error('Material owner count mismatch');
  const represented = new Set(data.skills.filter(item=>!item.ownerType).map(item=>item.generalId));
  const missing=data.generals.filter(item=>item.inclusion==='included'&&!represented.has(item.id)).map(g=>g.id).sort();
  const gaps=manifest.issues.filter(i=>i.stage==='general-coverage').map(i=>i.generalId).sort();
  if(!isDeepStrictEqual(missing,gaps))throw Error('Inconsistent general coverage warnings');
  verifyInventories(manifest,data);
  if (manifest.status === 'complete') {
    if (manifest.issues.length || manifest.inventories.length !== 2 || manifest.inventories.some(item => !item.complete || !item.enumerated || item.expected !== item.enumerated)) throw new Error('Invalid completeness claim');
    const generalInventory = manifest.inventories.find(item => item.category === '分类:武将');
    const skillInventory = manifest.inventories.find(item => item.category === '分类:技能');
    if (generalInventory?.enumerated !== data.generals.length || generalInventory?.enumerated !== manifest.counts.generalPagesFetched ||
        skillInventory?.enumerated !== manifest.counts.skillPagesFetched || manifest.counts.skillPagesParsed !== manifest.counts.skillPagesFetched) throw new Error('Source count does not match acquired material');
    if (data.generals.some(item => item.inclusion === 'unresolved' || item.inclusion === 'included' && !represented.has(item.id))) throw new Error('Incomplete general coverage');
  }
  if((await readdir(directory)).includes('evidence.json')!==!!manifest.artifacts?.['evidence.json'])
    throw Error('Missing or untracked analysis artifact');
  let analysis,analysisMissing=[];
  if(manifest.artifacts?.['evidence.json']){
    const body=await readFile(resolve(directory,'evidence.json'));
    const hash=manifest.artifacts['evidence.json'];
    if(hash.sha256!==createHash('sha256').update(body).digest('hex')||hash.bytes!==body.length)
      throw Error('Analysis artifact mismatch');
    const report=JSON.parse(body);
    const verified=verifyReport({...data,manifest},report);
    analysisMissing=report.missing;
    const {flaggedVersions,flags,lexicalOnlyVersions,dimensions,atoms}=report.coverage;
    analysis={...verified,flaggedVersions,flags,lexicalOnlyVersions,
      withoutSelectedTrigger:verified.analyzed-dimensions.trigger.selected,
      distinctSelectedAtoms:Object.values(atoms).filter(row=>row.selected).length};
  }
  const sourceGaps=acquisitionGaps(manifest);
  if(requireAnalysis&&(!analysis||analysis.missing||analysis.unmapped||!analysis.total||manifest.status!=='complete')){
    const causes=analysis?['missing='+analysis.missing,'unmapped='+analysis.unmapped,
      ...analysisMissing.filter(r=>r.reason==='source-unavailable').map(r=>r.reason+' '+r.id)]:['No analysis artifact'];
    throw Error('Incomplete analysis or acquisition: '+[...causes,...sourceGaps].join(', '));
  }
  if(requireComplete&&manifest.status!=='complete')throw Error('Source acquisition incomplete: '+sourceGaps.join(', '));
  return {status: manifest.status, counts: manifest.counts, versionCoverage:manifest.versionCoverage, semanticStatus: manifest.semanticStatus,...(analysis?{analysis}:{})};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const requireComplete = args.includes('--require-complete');
  const requireAnalysis=args.includes('--require-analysis');
  const paths = args.filter(item => !['--require-complete','--require-analysis'].includes(item));
  if (paths.length > 1) throw new Error('Usage: node verify.mjs [directory] [--require-complete] [--require-analysis]');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  verifySnapshot(resolve(paths[0] ?? resolve(root, 'content/skill-materials')), {requireComplete,requireAnalysis})
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
