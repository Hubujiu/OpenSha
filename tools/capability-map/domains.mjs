import assert from 'node:assert/strict';
import * as programs from '../../engine/skill-dsl/installed.ts';
import {distinct,exact,index} from './shared.mjs';

// Predicates are keyed by the resolved declaration's lexical caller, never
// by a mutable line number. A group is an upper bound on the possible keys
// at this site. It says nothing about the current owner or eligibility.
const all=()=>true;
const hasOp=(...names)=>a=>a.blocks.some(block=>block.some(op=>names.includes(op[0])));
const group=(name,filter=all,field='key')=>{
  const source=Array.isArray(name)?name:[name];
  const records=source.flatMap(k=>programs[k].filter(filter).map(row=>({
    program:k,id:row.id,key:field==='grant.key'?row.grant?.key:row.key,
  })));
  assert(records.length&&records.every(r=>r.key),'Empty compiled key domain '+name);
  return {via:'compiled-programs',records,keys:distinct(records.map(r=>r.key))};
};

// The expression and the predicate are part of the join. A new filter or
// an additional call at the same lexical path requires an explicit review.
const table=[
  ['actions.allowed','actionPrograms',a=>a.order!=='equipment'],
  ['active-skill.owner',['collectionPrograms','phasePrograms'],all,'skill.key'],
  ['challenges.authorized','challengePrograms'],
  ['claims.entitled','claimPrograms'],
  ['counters.resumeReaction','counterPrograms'],
  ['decisions.convertFace','decisionPrograms',a=>a.decision==='face'],
  ['decisions.recordFace','decisionPrograms',a=>a.decision==='face'],
  ['decisions.matrixReady','decisionPrograms',a=>a.decision==='matrix'],
  ['delays.ready','delayPrograms'],
  ['events.eventRules','eventPrograms',all,'row.key'],
  ['events.lower','eventPrograms',a=>a.blocks.some(b=>b.some(op=>op[0]==='arrangeTop'&&op[3]==='survey')),'a.key','learned'],
  ['events.startEvent','eventPrograms',a=>!a.record],
  ['events.eventCondition','eventPrograms',hasOp('ifHandBelow','drawTo')],
  ['events.eventTurnOver','eventPrograms',a=>a.closing?.flip],
  ['events.eventGifts','eventPrograms',hasOp('giveUpTo')],
  ['fields.ready','fieldPrograms'],
  ['fields.activeField','fieldPrograms',a=>a.grant,'a.grant.key'],
  ['gifts.available','giftPrograms'],
  ['history.eligible','historyPrograms',a=>a.listen==='use'],
  ['history.historyReady','historyPrograms',a=>a.close],
  ['intercepts.active','interceptPrograms'],
  ['judgments.ready','judgmentPrograms'],
  ['offers.ready','offerPrograms'],
  ['progress.ready','progressPrograms'],
  ['progress.ownsGrant','progressPrograms',a=>a.grant,'a.grant.key'],
  ['queries.active','compiledQueries',all,'key'],
  ['reactions.ready','reactionPrograms'],
  ['records.authorized','eventPrograms',a=>a.record],
  ['refunds.listener','refundPrograms'],
  ['reserves.ready','reservePrograms'],
  ['sequences.enabled','sequencePrograms'],
  ['sets.bearer','setPrograms'],
  ['staged.owner','stagedPrograms'],
  ['stocks.ready','stockPrograms'],
  ['strikes.enabled','strikePrograms'],
  ['suits.ready','suitPrograms'],
  ['transfers.program','transferPrograms',all,'h.key'],
];
const locationKey=row=>row.file+':'+row.line+':'+row.expression;

export function resolveDomains(inv){
  const known=new Set(inv.skillMappings.map(x=>x.key));
  const grants=index(inv.acquisitions.domains,d=>d.kind,'acquisition domain');
  const at=new Map();
  for(const domain of grants.values()){
    for(const key of domain.keys)assert(known.has(key),'Unknown dynamic grant '+key);
    for(const site of domain.sites){
      const id=locationKey(site);
      assert(!at.has(id),'Ambiguous assignment '+id);
      at.set(id,domain.kind);
    }
  }
  const raw=inv.unresolved;
  exact(at.keys(),raw.dynamicSkillAcquisition.map(locationKey),'Acquisition sites');
  const assignments=raw.dynamicSkillAcquisition.map(({file,line,expression})=>({
    file,line,expression,domain:at.get(locationKey({file,line,expression})),
  }));
  const rules=new Map();
  function bind(path,expression,predicate,resolve){
    const id=path+'.'+predicate+'('+expression+')';
    assert(!rules.has(id),'Duplicate query selector '+id);
    rules.set(id,resolve);
  }
  for(const [path,source,filter,arg='a.key',predicate='has'] of table)
    bind('atomic/'+path,arg,predicate,()=>group(source,filter,arg==='a.grant.key'?'grant.key':'key'));
  bind('rules.materials','key','has',()=>group('strikePrograms',a=>a.strike==='onlyTarget'));
  bind('abilities/loadout.has','skill','learned',()=>({via:'registry-forwarding',keys:distinct(known)}));
  bind('abilities/seizure.skills','s','has',()=>({via:'loan-options',keys:distinct(grants.get('loan').keys)}));
  for(const [path,arg] of [
    ['abilities/actions.activeTalents.ready','name'],['abilities/awakening.eligible','name'],
    ['abilities/jobs.each','skill'],['rules.activeSkills.ready','name'],
  ])bind(path,arg,'has',row=>{
    assert(row.callers?.length&&row.callers.every(c=>c.keys.length),'Unbounded skill argument '+path);
    return {via:'literal-callers',keys:distinct(row.callers.flatMap(c=>c.keys))};
  });
  const presence=raw.dynamicSkillPresenceQueries.map(row=>{
    const path=row.file.replace(/^engine\//,'').replace(/\.ts$/,'')+'.'+row.context;
    const id=path+'.'+row.predicate+'('+row.expression+')';
    const resolve=rules.get(id);
    assert(resolve,'Unmapped or duplicate dynamic skill query '+id);
    rules.delete(id);
    const domain=resolve(row);
    assert(domain.keys.length,'Empty skill domain '+id);
    for(const key of domain.keys)assert(known.has(key),'Unknown queried skill '+key+' at '+id);
    return {...row,id,...domain};
  });
  assert(!rules.size,'Missing dynamic skill queries '+[...rules.keys()]);
  return {assignments,acquisitions:[...grants.values()],presence};
}
