// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import { lowerOptionalOnce, oncePerTurnDomain } from "../../engine/compat/noname-once.ts";
import { actOn, definePack, readTable, sequence } from "../../engine/ruleset/pack.ts";
import { newMatch, submit, trySubmit, encode, restore } from "../../engine/match.ts";
import { checkState } from "../../engine/invariants.ts";
import { legalActions } from "../../engine/rules.ts";
import { perspective } from "../../engine/view.ts";
const draw=actOn({draw:{who:"owner",n:1}}), sig=actOn({signal:{name:"once-fixture"}});
const id=702, spec={id,title:"一次应令",point:"signal/once-fixture",bindTo:"every"};
const reaction=lowerOptionalOnce(oncePerTurnDomain,spec,draw);
assert.deepEqual(reaction.requireAll,[{unmarked:{n:id}}]);
assert.deepEqual(reaction.body,{ask:{yes:sequence(actOn({mark:{n:id}}),draw),no:"skip"}});
let rejected=[];
const reject=(label,fn)=>{assert.throws(fn);rejected.push(label)};
for(const [k,v] of [["limit",2],["lifetime","owner-turn"],["consume","offered"],["decline","consume"],["decision","AI"],["reset","source-reset"]])
 reject("domain-"+k,()=>lowerOptionalOnce({...oncePerTurnDomain,[k]:v},spec,draw));
for(const [label,patch] of [["phase-before",{point:"回合开始时"}],["direct-active",{point:"主动发动"}],["extra-body",{body:"skip"}],["caller-guard",{requireAll:[{unmarked:{n:id}}]}]])
 reject(label,()=>lowerOptionalOnce(oncePerTurnDomain,{...spec,...patch},draw));
reject("foreign-marker",()=>lowerOptionalOnce(oncePerTurnDomain,spec,actOn({mark:{n:999}})));
const pack=JSON.parse(definePack([
 {id:701,title:"三次发令",point:"主动发动",bindTo:"current",body:sequence(sig,sig,sig,draw)},
 reaction,
 {id:703,title:"试验牌",point:"卡牌效果",bindTo:{card:{name:"试验牌"}},body:actOn("announce")}
]));
const table=readTable(JSON.stringify({id:"optional-once-synthetic",version:1,initialHand:1,drawCount:0,pack,seats:[
 {name:"甲",team:0,hp:12},{name:"乙",team:1,hp:12},{name:"丙",team:2,hp:12}],
 cards:[{name:"试验牌",aim:"self",copies:[...Array.from({length:13},(_,i)=>({rank:i+1,suit:"♠"})),...Array.from({length:13},(_,i)=>({rank:i+1,suit:"♥"}))]}]}));
const stateSig=g=>({turn:g.turn,seed:g.seed,rng:g.rng,revision:g.revision,marks:g.ruleMarks,prompt:g.prompt,stack:g.stack,hands:g.players.map(p=>p.hand),events:g.events,journal:g.journal});
function restored(m){const r=restore(table,encode(m));assert.equal(encode(r),encode(m));assert.deepEqual(stateSig(r.state),stateSig(m.state));return r}
const same=(m,a,label)=>{const before=encode(m),s=stateSig(m.state),r=trySubmit(m,a);assert(!r.accepted,label);assert.equal(r.match,m);assert.equal(encode(m),before);assert.deepEqual(stateSig(m.state),s);rejected.push(label)};
const has=(g,owner)=>g.ruleMarks.some(k=>k.id===id&&k.owner===owner);
const markerNotes=g=>g.journal.filter(x=>x?.step?.label?.automatic?.note?.execute?.effect?.mark?.n===id);
let m=newMatch(table,1);
const totals=[];
for(let phase=0;phase<2;phase++){
 const start=m.state,turn=start.turn.number,activeOwner=start.turn.seat;
 assert.equal(start.prompt.kind,"play");assert.deepEqual(start.ruleMarks,[]);
 const startHands=start.players.map(p=>p.hand.length),counts=[0,0,0],accepted=[0,0,0],trace=[];
 const a=legalActions(start).find(a=>a.type==="activate"&&a.name==="rule#701");assert(a);
 m=submit(m,a);
 while(m.state.prompt?.kind==="pick"){
  const g=m.state,actor=g.prompt.actor;assert.equal(g.prompt.title,"一次应令");
  assert.equal(g.turn.number,turn);assert(!has(g,actor),"already-marked owner offered again");
  counts[actor]++;const yes=actor===1&&counts[actor]===2||actor===2&&counts[actor]===1;
  const accept=legalActions(g).find(a=>a.type==="choose"&&a.index===0),decline=legalActions(g).find(a=>a.type==="choose"&&a.index===1);
  assert(accept&&decline);
  assert.deepEqual(perspective(g,(actor+1)%3).prompt.options,[]);
  same(m,{...accept,actor:(actor+1)%3},"wrong-owner");same(m,{...accept,at:accept.at-1},"stale");same(m,{...accept,index:2},"invalid-choice");
  const r=restored(m),selected=yes?accept:decline;
  m=submit(r,selected);checkState(m.state);
  assert.equal(has(m.state,actor),yes);
  const answer=m.state.journal.find(x=>x?.step?.label?.answer?.key.id===id)?.step.label.answer;
  assert.deepEqual(answer,{key:{id,owner:actor},yes});
  assert.equal(markerNotes(m.state).length,+yes);
  if(yes){
   const notes=m.state.journal.map(x=>x?.step?.label?.automatic?.note?.execute?.effect);
   const marker=notes.findIndex(x=>x?.mark?.n===id),effect=notes.findIndex(x=>x?.draw?.who==="owner");
   assert(marker>=0&&effect>marker,"marker before accepted effect");accepted[actor]++;
  }
  same(m,selected,"repeated-answer");
  trace.push({owner:actor,yes,turn,revision:g.revision});
  m=restored(m);
 }
 assert.equal(m.state.prompt.kind,"play");assert.deepEqual(counts,[3,2,1]);assert.deepEqual(accepted,[0,1,1]);
 assert.deepEqual(m.state.ruleMarks.filter(k=>k.id===id).map(k=>k.owner).sort(),[1,2]);
 assert.deepEqual(m.state.players.map((p,i)=>p.hand.length-startHands[i]),accepted.map((n,i)=>n+Number(i===activeOwner)));
 assert(!legalActions(m.state).some(a=>a.type==="activate"&&a.name==="rule#701"),"parent active repeated");
 totals.push({turn,activeOwner,counts,accepted,trace,restored:true});
 if(phase===0){
  const end=legalActions(m.state).find(a=>a.type==="end");assert(end);m=submit(m,end);
  for(let i=0;i<40&&(m.state.turn.number===turn||m.state.prompt.kind!=="play");i++){const a=legalActions(m.state)[0];assert(a);m=submit(m,a)}
  assert.equal(m.state.turn.number,turn+1);assert.notEqual(m.state.turn.seat,activeOwner);assert.deepEqual(m.state.ruleMarks,[]);
 }
}
console.log("NONAME_ONCE_NATIVE_OK "+JSON.stringify({totals,rejected,actualNativeKernel:true,syntheticPortableTable:true,wholeSkillAccepted:false,sourcePhaseBeforeHeld:true}));
