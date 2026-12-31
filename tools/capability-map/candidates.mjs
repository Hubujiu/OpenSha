import assert from 'node:assert/strict';
import {packOperations,eventOperations,challengeOperations} from '../ability-inventory/instructions.mjs';
import {distinct,exact,index} from './shared.mjs';

// Only these families currently have reviewed but uninstalled programs.
// Derive the instruction set from the actual executable, not a same-named
// installed version. An additional family must supply its own extraction.
function inspect(kind,rule){
  switch(kind){
    case 'challenge':return challengeOperations(rule);
    case 'library':return packOperations(rule);
    case 'event':return eventOperations(rule);
    case 'query':return [rule.point];
    default:throw Error('No candidate extractor for '+kind);
  }
}

export function reviewedCandidates(plan,rows,rt){
  const sources=index(plan.materials,m=>m.materialId,'candidate provenance');
  const reviewed=index(plan.skills,x=>x.evidence.material.materialId,'reviewed candidate');
  const bySkill=index(rt.skills,s=>s.key,'runtime skill');
  const operations=index(rt.operations,o=>o.operation,'atom');
  exact(sources.keys(),rows.map(r=>r.id),'Candidate source coverage');
  const programs=[];
  for(const row of rows){
    const s=sources.get(row.id);
    assert(row.ruleFingerprint===s.ruleFingerprint&&row.page===s.skillPageId&&row.revision===s.skillRevision&&
      row.version===s.mode&&row.historical===s.historical,'Changed candidate source '+row.id);
    row.exclusions=s.reasons;
    if(s.expression)row.expression=s.expression;
    const candidate=reviewed.get(row.id);
    if(!candidate){
      assert(s.reasons.length,'No review or exclusion for '+row.id);
      continue;
    }
    const {key,evidence,groupReasons,compiled}=candidate;
    assert(!s.reasons.length&&evidence.material.ruleFingerprint===row.ruleFingerprint,'Ineligible candidate '+row.id);
    const installed=row.binding?.scope==='initial';
    const kinds=(candidate.programs??[candidate.program]).map(p=>p.kind);
    const executable=compiled.pack?.rules??compiled;
    const version=evidence.material.versionKey;
    if(installed){
      assert.equal(row.binding.key,key,'Candidate skill drift');
      exact(executable.map(r=>r.id),row.binding.ruleIds,'Candidate rule IDs '+key);
    }else{
      assert(!rt.profiles.some(p=>p.product&&p.version===version),'Candidate has no installed reference '+key);
      assert.equal(executable.length,kinds.length,'Uninspected candidate rules '+key);
    }
    const rules=executable.map((rule,i)=>{
      const id=rule.id,kind=kinds[i]??kinds[0];
      const live=installed?bySkill.get(key)?.executableRules.find(r=>r.id===id):null;
      if(installed)assert(live,'No installed operation source '+key+' '+id);
      const names=live?.operations??[...inspect(kind,rule)].sort();
      assert(names.length&&names.every(n=>operations.has(n)),'Unknown candidate operation '+id);
      const capabilities=names.map(n=>operations.get(n).id);
      const backend=distinct(names.flatMap(n=>operations.get(n).nativeBackendKinds));
      return {id,kind,point:rule.point??rule.timing??live?.point,capabilities,backend};
    });
    row.reviewedProgram={version,key,installed,groupReasons,rules};
    programs.push({id:row.id,...row.reviewedProgram});
    reviewed.delete(row.id);
  }
  assert(!reviewed.size,'Orphan reviewed program');
  for(const op of rt.operations){
    op.reviewedMaterials=programs.filter(p=>p.rules.some(r=>r.capabilities.includes(op.id))).map(p=>p.id);
  }
  const counts={...plan.counts,installed:programs.filter(p=>p.installed).length,
    candidateOnly:programs.filter(p=>!p.installed).length,expressions:rows.filter(r=>r.expression).length};
  return {counts,planDigest:plan.planDigest};
}
