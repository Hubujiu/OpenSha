import {checkPublished,checkIndex,fingerprint,unavailable} from './evidence.mjs';
import {allMaterials} from './unlinked.mjs';
import {model,policy,pilotPolicy} from './review.mjs';

export function reportFor(snapshot,result){
  const rows=allMaterials(snapshot);
  const byId=new Map(rows.map(skill=>[skill.id,skill]));
  if(rows.length!==byId.size)throw Error('Duplicate material identity');
  const checked=new Set();
  for(const row of result.analyzed){
    if(!byId.has(row.id)||checked.has(row.id))throw Error('Duplicate or foreign analysis');
    checkPublished(row,byId.get(row.id));
    checked.add(row.id);
  }
  for(const gap of result.missing){
    if(!gap||Object.keys(gap).sort().join(' ')!=='id reason')throw Error('Invalid gap fields');
    const {id,reason}=gap;
    if(!byId.has(id)||checked.has(id)||!['pending','invalid','uncertain','source-unavailable'].includes(reason)||
       unavailable(byId.get(id))!==(reason==='source-unavailable'))throw Error('Invalid gap');
    checked.add(id);
  }
  if(checked.size!==byId.size)throw Error('Incomplete analysis accounting');
  const inventory=fingerprint(JSON.stringify(rows.map(s=>[s.id,s.source.revisionId,s.ruleFingerprint])));
  return {schema:1,sourceStatus:snapshot.manifest.status,inventory,model:result.model,policy:result.policy,policies:result.policies,
    admission:'material-only',reviewStatus:'unreviewed',total:checked.size,analyzed:result.analyzed,missing:result.missing};
}

export function verifyReport(snapshot,report){
  if(!report||!Array.isArray(report.analyzed)||!Array.isArray(report.missing)||report.model!==model||
    report.policy!==policy||!Array.isArray(report.policies)||!report.policies.includes(policy)||
    new Set(report.policies).size!==report.policies.length||report.policies.some(p=>p!==policy&&p!==pilotPolicy))
    throw Error('Invalid analysis provenance');
  for(const s of allMaterials(snapshot))checkIndex(s.index);
  const rebuilt=reportFor(snapshot,report);
  if(Object.keys(report).length!==Object.keys(rebuilt).length||
      Object.entries(rebuilt).some(([k,v])=>JSON.stringify(v)!==JSON.stringify(report[k])))
    throw Error('Analysis inventory or status mismatch');
  const ids=new Set(snapshot.unlinked?.map(s=>s.id));
  const unlinkedAnalyzed=report.analyzed.filter(s=>ids.has(s.id));
  return {...(ids.size?{unlinked:{
      total:ids.size,analyzed:unlinkedAnalyzed.length,missing:ids.size-unlinkedAnalyzed.length,
      unmapped:unlinkedAnalyzed.filter(x=>x.flags.includes('unmapped')).length}}:{}),
    total:report.total,analyzed:report.analyzed.length,missing:report.missing.length,
    unavailable:report.missing.filter(x=>x.reason==='source-unavailable').length,
    unmapped:report.analyzed.filter(x=>x.flags.includes('unmapped')).length};
}
