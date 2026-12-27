import assert from "node:assert/strict";
import {checkHu} from "../../engine/abilities/huban-check.ts";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {huHero,huSkill,huHostId} from "../../engine/abilities/huban-binding.ts";
import {newMatch,submit,trySubmit,restore,encode} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
const base=identity(5);
const scenario=sealScenario({...base,id:huHostId,identity:{roles:base.identity.roles,generals:[
  ...base.identity.generals.slice(0,14),{...huHero,skills:[huSkill.key]}]}});
const progress=[];let verified=0,negativeWitness=0;
for(let seed=0;seed<12;seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,actor=g.prompt.actor,v=perspective(g,actor),ix=v.candidates.findIndex(h=>h.versionKey===huHero.versionKey);
  if(ix>=0)owner=actor;
  m=submit(m,ix>=0?legalActions(g).find(a=>a.type==="choose"&&a.index===ix):chooseBotAction(v));
 }
 const g=m.state;
 assert.notEqual(owner,undefined);
 assert.equal(g.prompt.kind,"pick");assert.equal(g.prompt.actor,owner);
 assert.equal(g.turn.number,1);assert.equal(g.turn.phase,"prepare");
 assert.equal(g.events.filter(e=>e.type==="phase"&&e.phase!=="prepare").length,0);
 assert.equal(g.huban.ward,null);assert.equal(g.prompt.options.length,4);
 const q=perspective(g,owner).prompt;
 assert.equal(q.options.length,4);assert.equal(q.options.some(o=>o.target===owner),false);
 for(let s=0;s<5;s++)if(s!==owner)assert.deepEqual(perspective(g,s).prompt.options,[]);
 const candidates=legalActions(g);assert.equal(candidates.length,4);
 const choose=candidates.at(-1),raw=encode(m);
 for(const x of [{...choose,actor:(owner+1)%5},{...choose,at:-1},{...choose,type:"pass"},{...choose,index:4}]){
  assert.equal(trySubmit(m,x).accepted,false);assert.equal(encode(m),raw);
 }
 assert.deepEqual(restore(scenario,raw).state,g);
 m=submit(m,choose);
 const wrongWard=structuredClone(m.state);wrongWard.huban.ward=owner;
 assert.throws(()=>checkHu(g,wrongWard,choose),/Hu Ban witness/);negativeWitness++;
 const missingGuard=structuredClone(m.state);missingGuard.events=missingGuard.events.filter(x=>x.origin?.branchId!=="guard"||x.origin.versionKey!==huHero.versionKey);
 assert.throws(()=>checkHu(g,missingGuard,choose),/Hu Ban witness/);negativeWitness++;
 assert.equal(m.state.huban.ward,q.options.at(-1).target);
 assert.equal(m.state.events.filter(e=>e.origin?.versionKey===huHero.versionKey&&e.origin.branchId==="guard").length,1);
 assert.equal(trySubmit(m,choose).accepted,false);
 assert.deepEqual(restore(scenario,encode(m)).state,m.state);
 verified++;
 console.log(JSON.stringify({opening:seed,owner,ward:m.state.huban.ward,moves:m.state.revision,negative:4,restore:true}));
 for(let n=0;n<450&&!m.state.result;n++){
   const b=m.state;const v=perspective(b,b.prompt.actor),action=chooseBotAction(v);m=submit(m,action);checkState(m.state);
   const h=m.state.huHits?.find(x=>x.prevented);
   if(h){
     const forged=structuredClone(m.state);forged.huHits.find(x=>x.seq===h.seq).final++;
     assert.throws(()=>checkHu(b,forged,action),/Hu Ban witness/);negativeWitness++;
     const dropped=structuredClone(m.state);dropped.huHits=dropped.huHits.filter(x=>x.seq!==h.seq);
     assert.throws(()=>checkHu(b,dropped,action),/Hu Ban witness/);negativeWitness++;
   }
   const events=m.state.events.filter(e=>e.seq>b.sequence);
   for(const e of events.filter(e=>e.origin?.versionKey===huHero.versionKey)){
    const context=events.filter(x=>["shield","absorb","damage","draw","loseHp","heal"].includes(x.type));
    progress.push({seed,step:m.state.revision,branch:e.origin.branchId,context});
   }
 }
 console.log(JSON.stringify({seed,terminal:m.state.result,moves:m.state.revision,branches:progress.filter(p=>p.seed===seed).map(p=>p.branch)}));
}
console.log(JSON.stringify({verifiedOpening:verified,negativeWitness,events:progress}));
assert.equal(verified,12);
