import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditCapabilityLinks} from '../skill-materials/capabilities.mjs';
import {deriveDemand} from '../skill-materials/demand.mjs';
import {candidatePlan} from '../skill-materials/programs.mjs';
import {reviewedCandidates} from './candidates.mjs';
import {attention} from './attention.mjs';
import {demandGroups} from './demand-tags.mjs';
import {distinct,exact,expand,index,tags} from './shared.mjs';

const directory=new URL('../../content/skill-materials/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',directory),'utf8'));

// One owner can have several versions, historical slots and derived skills.
// Join installed receipts by immutable source identity, never by title.
export function sourceBindings(installed,profiles,rows){
  const byId=index(rows,r=>r.id,'material version');
  const original=index(installed.rows,r=>r.reference.material,'installed material');
  const links=new Map();
  for(const p of profiles){
    if(p.product){
      const id=p.product.material,entry=original.get(id),row=byId.get(id);
      assert(entry&&row&&entry.key===p.key&&entry.versionKey===p.version,'Unbound installed source '+p.id);
      const ref=entry.reference;
      assert(row.owner==='biligame-msgs:general:'+ref.generalPageId&&row.page===ref.skillPageId&&
        row.revision===ref.skillRevision&&row.ruleFingerprint===ref.ruleFingerprint&&
        row.version===ref.mode&&!row.historical&&!row.derived&&row.name===p.title,'Changed source '+id);
      links.set(id,{scope:'initial',profile:p.id,key:p.key,ruleIds:p.ruleIds,assessment:entry.status,
        boundary:entry.scope,signals:entry.signals,receipt:entry.receipt});
      original.delete(id);
    }else if(!p.initial&&p.version){
      const match=/^msgs-(\d+)-classic\/sk-(\d+)$/.exec(p.key);
      assert(match,'Unknown derived identity '+p.id);
      const candidates=rows.filter(r=>r.owner==='biligame-msgs:general:'+match[1]&&r.page===Number(match[2])&&
        r.version==='经典'&&r.derived&&!r.historical);
      assert.equal(candidates.length,1,'Ambiguous derived source '+p.key);
      const row=candidates[0];
      assert(row.name===p.title&&p.owner===row.ownerName&&!links.has(row.id),'Foreign derived source '+p.key);
      links.set(row.id,{scope:'derived',profile:p.id,key:p.key,ruleIds:p.ruleIds});
      p.derivedMaterial=row.id;
    }
  }
  assert.equal(original.size,0,'Missing installed receipts');
  return links;
}

export function reviewNotes(rows){
  const needed=rows.filter(r=>!r.missing&&(r.flags.length||!r.clauses.some(c=>c.trigger)));
  const notes=index(attention,r=>r[0],'review note');
  exact(notes.keys(),needed.map(r=>r.id),'Revision-specific notes');
  const result=new Map();
  for(const r of needed){
    const [,revision,hash,flags,focus,concepts,note]=notes.get(r.id);
    assert(r.revision===revision&&hash===r.ruleFingerprint&&focus&&note,'Stale note '+r.id);
    assert.deepEqual(r.flags,flags,'Changed review flags '+r.id);
    result.set(r.id,{focus,concepts:tags(concepts,r.id),note});
  }
  return result;
}

// Distinguish three levels: a whole-text lexical hit, a clause-local hit,
// and a selected atom. A gap can be selected. A hit alone never counts.
export function candidates(row,source){
  const lexical=source.requirements.capabilityTags;
  const chosen=index(row.needs,n=>n.tag,'selected tag '+row.id);
  const lexicalOnly=[],unselected=[];
  for(const tag of lexical){
    const positions=source.index.labels['atom.'+tag];
    if(!positions){lexicalOnly.push(tag);continue;}
    const selected=chosen.get(tag)?.positions??[];
    assert(selected.every(n=>positions.includes(n)),'No clause for '+tag+' on '+row.id);
    const unused=positions.filter(n=>!selected.includes(n));
    if(unused.length)unselected.push({tag,positions:unused});
    chosen.delete(tag);
  }
  assert(!chosen.size,'Unsupported selection '+row.id);
  return {lexicalOnly,unselected};
}

function demandIndex(mechanisms,rows,rt){
  const byAtom=index(rt.operations,a=>a.id,'operation ID');
  const meanings=expand(demandGroups,mechanisms.map(m=>m.tag),'material vocabulary');
  const demands=mechanisms.map(m=>{
    const {tag,status,counts,witnesses=[],...detail}=m;
    const cited=rows.filter(r=>r.needs.some(n=>n.tag===tag));
    const unselected=rows.filter(r=>r.unselected.some(n=>n.tag===tag)&&!r.needs.some(n=>n.tag===tag));
    const lexicalOnly=rows.filter(r=>r.lexicalOnly.includes(tag));
    const witnessed=cited.length+unselected.length;
    assert.deepEqual({lexical:witnessed+lexicalOnly.length,witnessed,selected:cited.length},counts,'Evidence counts '+tag);
    const examples=witnesses.map(({atoms,...w})=>{
      const capabilities=atoms.map(a=>a.id);
      if(w.rule){
        const rule=rt.skills.find(s=>s.key===w.key)?.executableRules.find(r=>r.id===w.rule);
        assert(rule&&capabilities.every(id=>rule.capabilities.includes(id)),'Foreign witness '+tag);
      }else assert(capabilities.every(id=>byAtom.get(id).nativeBackendKinds.includes(w.kind)),'Unknown lowering '+tag);
      return {...w,capabilities};
    });
    const capabilities=distinct(examples.flatMap(w=>w.capabilities));
    const evidence=status==='gap'?'gap':examples.some(w=>w.rule)?'candidate':'lowering';
    for(const r of cited)assert(r.needs.find(n=>n.tag===tag).evidence===evidence,'Inconsistent evidence '+r.id);
    return {tag,evidence,concepts:meanings[tag],...detail,counts,witnesses:examples,capabilities,
      backend:distinct(capabilities.flatMap(id=>byAtom.get(id).nativeBackendKinds)),
      versions:cited.map(r=>r.id),clauseOnly:unselected.map(r=>r.id),lexicalOnly:lexicalOnly.map(r=>r.id)};
  });
  for(const op of rt.operations)op.demands=demands.filter(m=>m.capabilities.includes(op.id)).map(m=>m.tag);
  for(const e of rt.effects)e.demands=distinct(demands.filter(m=>m.backend.includes(e.kind)).map(m=>m.tag));
  for(const s of rt.skills)s.witnessFor=demands.filter(m=>m.witnesses.some(w=>w.key===s.key)).map(m=>m.tag);
  return demands;
}

export async function materialMap(inputs,installed,rt){
  // The candidate pipeline checks the snapshot, its revisions, evidence,
  // roster and installed slots before returning any compiled program.
  const plan=await candidatePlan();
  const {mechanisms,versions}=auditCapabilityLinks(inputs);
  const sources=[...read('skills'),...read('unlinked')];
  const byId=index(sources,s=>s.id,'source');
  const demand=deriveDemand(sources,inputs.evidence,mechanisms,read('generals'));
  const {summary,groups,order,admission,reviewStatus}=demand;
  assert.equal(summary.gap,versions.selectingGap);
  assert.equal(summary.lowering,versions.selectingLoweringOnly);
  assert.equal(versions.withoutSelectedAtom,0,'No mapped need on available source');
  const links=sourceBindings(installed,rt.profiles,demand.rows);
  const notes=reviewNotes(demand.rows);
  const fingerprints=Object.groupBy(demand.rows,r=>r.ruleFingerprint);
  const differences=Object.values(fingerprints).filter(group=>new Set(group.map(r=>JSON.stringify(r.clauses))).size>1);
  const compare=new Set(differences.map(g=>g[0].ruleFingerprint));
  const rows=demand.rows.map(row=>{
    const source=byId.get(row.id),group=fingerprints[row.ruleFingerprint];
    const siblings=compare.has(row.ruleFingerprint)?group.map(s=>s.id).filter(id=>id!==row.id):[];
    return {...row,revisionUrl:source.source.revisionUrl,types:source.types,clauseCount:source.index.count,
      ...candidates(row,source),binding:links.get(row.id),review:notes.get(row.id),differentAnnotations:siblings};
  });
  const candidatesIndex=reviewedCandidates(plan,rows,rt);
  const demands=demandIndex(mechanisms,rows,rt);
  const byTag=index(demands,d=>d.tag,'demand');
  for(const r of rows){
    r.concepts=distinct(r.needs.flatMap(n=>byTag.get(n.tag).concepts));
    r.candidateCapabilities=distinct(r.needs.flatMap(n=>byTag.get(n.tag).capabilities));
    assert(r.missing?!r.needs.length&&!r.binding:r.concepts.length,'Unexplained material '+r.id);
  }
  const lexicalOnly=rows.filter(r=>r.lexicalOnly.length).length;
  assert.equal(lexicalOnly,inputs.evidence.coverage.lexicalOnlyVersions);
  const issues=read('manifest').issues;
  return {admission,reviewStatus,snapshot:plan.acquisition,issues,model:inputs.evidence.model,
    candidatePlanDigest:candidatesIndex.planDigest,
    summary:{...summary,lexicalOnly,lexicalHits:rows.reduce((n,r)=>n+r.lexicalOnly.length,0),
      differentAnnotations:differences.length,notes:notes.size,initial:installed.rows.length,candidates:candidatesIndex.counts,
      derivedBindings:links.size-installed.rows.length,gapTags:demands.filter(m=>m.evidence==='gap').length,
      candidateTags:demands.filter(m=>m.evidence==='candidate').length,
      loweringTags:demands.filter(m=>m.evidence==='lowering').length},
    groups,order,demands,rows};
}
