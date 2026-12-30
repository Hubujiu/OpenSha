import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {types} from 'node:util';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {freezeData} from '../../engine/skill-dsl/data.ts';
import {profileRows,standardPrograms} from '../compile-roster.mjs';
import {compareInstalled,installedInputs} from '../skill-materials/installed.mjs';
import {digest,selectCandidate} from '../skill-materials/programs.mjs';
import {auditAssignments,auditModes} from '../skill-materials/versions.mjs';
import {installedWitnesses} from '../skill-materials/witnesses.mjs';
import {inspectCandidate,receiptContract,UnsupportedReceipt} from './preflight.mjs';

const reports=new WeakMap();
const json=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
const unique=values=>[...new Set(values)];
const version=record=>record.input.hero.versionKey;
const count=(rows,predicate)=>rows.filter(predicate).length;

// Recheck the field receipts against the complete installed executables.
// Exact source generation and the observed behavior have separate outcomes.
function installedReview(inputs){
  const audit=compareInstalled(inputs);
  const witnesses=installedWitnesses(audit,productionCatalog.heroes);
  const slots=new Map();
  for(const row of audit.rows){
    const {reference,status}=row;
    const observed=witnesses.filter(w=>w.page===reference.skillPageId);
    const reasons=status==='bounded'?[]:['installed-scope-'+status];
    for(const witness of observed){
      assert.deepEqual(witness.reference,reference);
      if(!witness.aligned)reasons.push('runtime-difference');
    }
    assert(!slots.has(reference.material));
    slots.set(reference.material,{...row,reasons,witnesses:observed});
  }
  const owners=new Map();
  for(const owner of audit.owners){
    const skills=[...slots.values()].filter(s=>s.versionKey===owner.versionKey);
    const reasons=unique(skills.flatMap(s=>s.reasons));
    if(owner.faction!=='exact')reasons.push('faction-review');
    owners.set(owner.versionKey,{...owner,skills,semanticReasons:reasons});
  }
  assert.deepEqual([...owners.keys()],productionCatalog.heroes.map(h=>h.versionKey));
  return {owners,slots,witnesses,counts:audit.counts};
}

// Individual checks use the real intake compiler, including its narrower
// import routes. Cross-version linking still belongs to compilePlan.
function inspect(plan,record,installed,reserved){
  const evidence={sourceDigest:record.input.sourceDigest,heroDigest:record.input.heroDigest,
    candidateDigest:digest(record),kinds:record.input.hero.skills.map(s=>s.programs.map(p=>p.kind))};
  let check;
  try{
    check=inspectCandidate(plan,record);
    if(!installed)profileRows([{versionKey:check.versionKey,general:check.profile}],[]);
  }catch(error){
    if(error instanceof UnsupportedReceipt)
      return {...evidence,accepted:false,reason:'unsupported-receipt',key:error.key};
    return {...evidence,accepted:false,reason:installed?'recompile-rejected':'import-rejected'};
  }
  assert.equal(check.installed,installed);
  const ids=check.compiled.flatMap(s=>s.executables.map(e=>e.id));
  if(!installed&&ids.some(id=>reserved.has(id)))
    return {...evidence,ids,accepted:false,reason:'reserved-program-id'};
  return {...evidence,ids,accepted:true,compiledDigest:digest(check.compiled)};
}

function screenGroups(plan,snapshot,audit){
  const {manifest,generals}=snapshot;
  const versions=json('legacy-versions'),scope=json('source-scope');
  const assignments=auditAssignments(snapshot,versions,scope);
  const {details}=auditModes(snapshot,versions,json('legacy-exclusions'),scope,assignments);
  const preserved=new Map(details.rows.map(r=>[r.key,r]));
  const pending=new Set(manifest.inventories.find(i=>i.category==='分类:技能').pending.map(p=>p.pageId));
  const owners=new Map(generals.map(g=>[g.source.pageId,g]));
  const materials=new Map(plan.materials.map(m=>[m.materialId,m]));
  const candidates=new Map(plan.heroes.map(h=>[version(h),h]));
  const reserved=new Set([...standardPrograms.map(p=>p.id),
    ...[...audit.slots.values()].flatMap(s=>s.programs.map(p=>p.id))]);
  const membership=new Map();
  const groups=plan.groups.map((group,index)=>{
    const {versionKey,mode,generalPageId,generalRevision,current=[],historical=[]}=group;
    const owner=owners.get(generalPageId);
    assert.equal(owner.source.revisionId,generalRevision);
    const archive=preserved.get(versionKey);
    if(versionKey){
      assert(archive&&archive.mode===mode&&archive.revision===generalRevision);
      preserved.delete(versionKey);
    }
    const pendingPages=archive?.pending??group.excludedPages?.filter(page=>pending.has(page))??[];
    const previous=audit.owners.get(versionKey);
    const record=candidates.get(versionKey);
    const reasons=new Set(group.reasons);
    if(owner.inclusion!=='included')reasons.add(owner.inclusion);
    if(!owner.modes.includes('身份')||mode!=='经典')reasons.add('unreviewed-mode');
    if(!current.length&&!group.excludedPages)reasons.add('no-current-skills');
    if(pendingPages.length)reasons.add('pending-pages');
    for(const id of [...current,...historical]){
      const m=materials.get(id);
      assert(m&&m.generalPageId===generalPageId&&m.generalRevision===generalRevision);
      assert.equal(!!m.historical,historical.includes(id));
      assert(!membership.has(id),'Duplicate material group');
      membership.set(id,index);
    }
    // Historical variants are retained as evidence and cannot fill a slot.
    for(const id of current)for(const reason of materials.get(id).reasons)reasons.add(reason);
    if(previous){
      reasons.add('already-installed');
      for(const reason of previous.semanticReasons)reasons.add(reason);
    }
    let compiler=null;
    if(record){
      assert.deepEqual(record.input.evidence.map(e=>e.material.materialId),current);
      assert.equal(record.input.mode,mode);
      compiler=inspect(plan,record,!!previous,reserved);
      if(!compiler.accepted)reasons.add(compiler.reason);
    }else reasons.add('incomplete-group');
    return {...group,current,historical,pendingPages,installed:!!previous,reviewed:!!record,
      eligible:reasons.size===0,reasons:[...reasons],
      evidence:{name:owner.name,inclusion:owner.inclusion,identityMode:owner.modes.includes('身份'),
        assignments:archive?.assignments??group.excludedPages?.length??null,compiler}};
  });
  assert.equal(preserved.size,0);
  assert.equal(groups.length,plan.counts.modes+plan.counts.extraModes);
  assert.deepEqual(groups.filter(g=>g.reviewed).map(g=>g.versionKey),plan.heroes.map(version));
  assert.equal(membership.size+details.linked.length+details.unlinked.length,materials.size);
  return {groups,membership};
}

function screenMaterials(plan,snapshot,audit,groups,membership){
  const sources=new Map([...snapshot.skills,...snapshot.unlinked].map(s=>[s.id,s]));
  const programs=new Map(plan.skills.map(s=>[s.evidence.material.materialId,s]));
  const materials=plan.materials.map(m=>{
    const {materialId:id}=m,source=sources.get(id);
    assert(source&&sources.delete(id),'Missing or repeated material');
    assert.deepEqual([source.source.pageId,source.source.revisionId,source.ruleFingerprint,source.version,
      source.historical??null,source.generalSource?.pageId??null,source.generalSource?.revisionId??null],
    [m.skillPageId,m.skillRevision,m.ruleFingerprint,m.mode,m.historical,m.generalPageId,m.generalRevision]);
    const groupIndex=membership.get(id)??null;
    const group=groupIndex===null?undefined:groups[groupIndex],slot=audit.slots.get(id);
    const program=programs.get(id);
    const reasons=new Set(m.reasons);
    if(!group){
      assert(['linked','unlinked'].includes(source.ownerType));
      reasons.add(source.ownerType+'-owner');
    }else if(!group.eligible){
      reasons.add(slot?'already-installed':'blocked-group');
    }
    if(slot){
      assert.equal(slot.versionKey,group.versionKey);
      for(const reason of slot.reasons)reasons.add(reason);
    }
    let review=null;
    if(program){
      programs.delete(id);
      assert.equal(program.evidence.material.versionKey,group.versionKey);
      assert(group.current.includes(id));
      review={key:program.key,kinds:(program.programs??[program.program]).map(p=>p.kind),
        sourceDigest:digest([program.evidence]),compiledDigest:digest(program.compiled)};
      if(!slot){
        review.receiptContract=receiptContract(program.evidence.material,review.kinds,program.compiled);
        if(!review.receiptContract)reasons.add('unsupported-receipt');
      }
    }else reasons.add('no-exact-review');
    return {...m,groupIndex,versionKey:group?.versionKey??null,installed:!!slot,reviewed:!!program,
      eligible:reasons.size===0,reasons:[...reasons],
      evidence:{name:source.name,owner:source.declaredOwner??source.ownerLink?.declaredOwner??source.generalName,
        ownerType:source.ownerType??'direct',ordinal:source.ordinal,derived:source.derived,review}};
  });
  assert.equal(sources.size,0);
  assert.equal(programs.size,0);
  assert.equal(count(materials,m=>m.installed),audit.counts.skills);
  return materials;
}

// Version keys and canonical records are both explicit selections. Never
// expand an iterable, getter or sparse input into an implicit batch.
export function batchValues(values,maximum,message){
  assert(!types.isProxy(values)&&Array.isArray(values)&&values.length>0&&values.length<=maximum,message);
  assert(Object.getPrototypeOf(values)===Array.prototype&&Reflect.ownKeys(values).length===values.length+1,
    'Expected a dense array of strings');
  const items=[];
  for(let i=0;i<values.length;i++){
    const d=Object.getOwnPropertyDescriptor(values,String(i));
    assert(d?.enumerable&&Object.hasOwn(d,'value')&&typeof d.value==='string',message);
    items.push(d.value);
  }
  return items;
}

// The plan includes every complete source review. A future review can be
// valid even when its import or physical evidence is not yet supported.
export function selectableVersions(groups,keys){
  const batch=groups.filter(g=>g.reviewed&&g.evidence.compiler?.accepted&&(g.installed||g.eligible))
    .map(g=>g.versionKey);
  if(keys===undefined)return batch;
  const selected=new Set(),usable=new Set(batch);
  for(const key of batchValues(keys,batch.length,'Expected a nonempty reviewed batch')){
    assert(usable.has(key),'Expected a complete reviewed candidate');
    assert(!selected.has(key),'Duplicate candidate');
    selected.add(key);
  }
  return batch.filter(key=>selected.has(key));
}

/** Only an in-process candidatePlan receipt can authorize screening. The
 * returned JSON is evidence, never an input to selection or compilation. */
export function screen(plan){
  selectCandidate(plan,'--plan');
  if(reports.has(plan))return reports.get(plan);
  const inputs=installedInputs();
  const snapshot={...inputs.snapshot,unlinked:json('unlinked'),manifest:json('manifest')};
  assert.equal(snapshot.manifest.status,plan.acquisition);
  const audit=installedReview(inputs);
  const {groups,membership}=screenGroups(plan,snapshot,audit);
  const materials=screenMaterials(plan,snapshot,audit,groups,membership);
  const byVersion=new Map(groups.filter(g=>g.versionKey).map(g=>[g.versionKey,g]));
  const installed=productionCatalog.heroes.map(hero=>{
    const row=audit.owners.get(hero.versionKey),group=byVersion.get(hero.versionKey);
    assert(row&&group?.installed);
    return {...row,profile:hero.profile,catalogDigest:digest(hero),eligible:false,reviewed:group.reviewed,
      canRecompile:group.evidence.compiler?.accepted??false,reasons:group.reasons};
  });
  const reviewed=plan.heroes.map(version);
  const eligible=groups.filter(g=>g.eligible).map(g=>g.versionKey);
  const batch=selectableVersions(groups);
  const pending=snapshot.manifest.inventories.flatMap(i=>i.pending.map(p=>({category:i.category,...p})));
  const {classifications}=audit.counts;
  const summary={
    materials:materials.length,groups:groups.length,modes:plan.counts.modes,extraModes:plan.counts.extraModes,
    exactSkills:plan.counts.compiledSkills,eligibleSkills:count(materials,m=>m.eligible),
    unlinked:count(materials,m=>m.evidence.ownerType==='unlinked'),
    linked:count(materials,m=>m.evidence.ownerType==='linked'),
    historical:count(materials,m=>!!m.historical),sourceUnavailable:count(materials,m=>m.reasons.includes('source-unavailable')),
    pendingPages:pending.length,installed:installed.length,installedSkills:audit.counts.skills,
    installedPrograms:audit.counts.programs,classifications,unresolved:classifications.unresolved??0,
    differences:count([...audit.slots.values()],s=>['different','narrower','wider'].includes(s.status)),
    witnesses:audit.witnesses.length,divergentWitnesses:count(audit.witnesses,w=>!w.aligned),
    factionReviews:count(installed,h=>h.faction!=='exact'),
    reviewed:reviewed.length,reviewedInstalled:count(installed,h=>h.reviewed),
    compilerRejected:count(groups,g=>g.reviewed&&!g.evidence.compiler.accepted),
    unsupportedReceipts:count(groups,g=>g.evidence.compiler?.reason==='unsupported-receipt'),
    unsupportedSkills:count(materials,m=>m.reasons.includes('unsupported-receipt')),
    batch:batch.length,eligible:eligible.length,
  };
  const report=freezeData({schema:1,admission:plan.admission,acquisition:plan.acquisition,planDigest:plan.planDigest,
    summary,materials,groups,installed,pending,reviewed,eligible,batch});
  reports.set(plan,report);
  return report;
}

/** An explicit list is a set of version keys. Always preserve plan order. */
export function selectBatch(plan,keys){
  const report=screen(plan);
  const selected=new Set(keys===undefined?report.batch:selectableVersions(report.groups,keys));
  assert(selected.size,'No usable reviewed candidates');
  return plan.heroes.filter(record=>selected.has(version(record))).map(record=>JSON.stringify(record)+'\n');
}
