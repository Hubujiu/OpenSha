import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,trySubmit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {project,command} from "../../engine/kernel.ts";
import {randomIndex} from "../../engine/zones.ts";
import {pool} from "../../engine/abilities/h2-yang-borrow.ts";
const version="msgs-3664-classic",mode=pilotIdentity(5,version);
const sha=x=>createHash("sha256").update(x).digest("hex");
const out=".nsh/verify/yang-borrow";mkdirSync(out,{recursive:true});
function rejected(m,a){const r=trySubmit(m,a);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
function run(seed,policy){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]};const checks=[];
 for(let i=0;i<1800&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor);
  const draft=v.candidates.findIndex(h=>h.versionKey===version);
  let a;
  if(g.draft&&draft>=0)a=v.actions[draft];
  const borrow=q.title==="借兵 · 选择其他角色";
  let step,expected;
  if(borrow){
   const all=q.options.flatMap((o,index)=>o.steps[0]?.kind==="yangBorrow"?[{...o.steps[0],index}]:[]);
   assert.equal(all.length,q.options.length);
   const hit=all[0].hit;
   const source=g.events.find(e=>e.seq===hit.seq);
   assert.equal(source?.type,"damage");assert.equal(source.actor,q.actor);assert.equal(source.source,hit.source);assert.equal(source.amount,hit.amount);
   assert.ok(all.every(x=>x.actor===q.actor&&x.hit.seq===hit.seq));
   const expectedTargets=g.players.filter(t=>t.life==="alive"&&t.seat!==q.actor&&t.seat!==hit.source&&pool(g,q.actor,t.seat).length).map(t=>t.seat);
   assert.deepEqual(all.map(x=>x.target),[...expectedTargets,null]);
   for(const other of g.players.filter(p=>p.seat!==q.actor)){
    const view=perspective(g,other.seat);assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);
   }
   const options=all.filter(x=>x.target!==null).map(x=>{
    const cards=pool(g,q.actor,x.target),copy=structuredClone(g),card=cards[randomIndex(copy,cards.length)];
    return {...x,card,gear:g.scenario.cards[card].effect.kind==="equipment",src:g.players[x.target].hand.includes(card)?3+4*x.target:4+4*x.target};
   });
   expected=policy==="cancel"?null:options.find(x=>x.gear)===(undefined)?options[0]:policy==="gear"?options.find(x=>x.gear):options.find(x=>!x.gear)??options[0];
   if(policy==="hand")expected=options.find(x=>!x.gear)??options[0];
   step=expected??all.at(-1);a=v.actions[step.index];
   rejected(m,{...a,actor:(q.actor+1)%g.players.length});rejected(m,{...a,at:a.at-1});rejected(m,{...a,index:9999});
   const rec=restore(mode,encode(m));assert.deepEqual(rec.state,g);assert.deepEqual(submit(rec,a).state,submit(m,a).state);
  }
  a??=chooseBotAction({...v,actions:v.actions.filter(a=>!(a.type==="activate"&&a.name===version+"/sk-3668"))});
  m=submit(m,a);checkState(m.state);const next=project(m.state);trace.moves.push({action:command(a),next});
  if(borrow){
   const events=m.state.events.filter(e=>e.seq>g.sequence),cue=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===version&&e.origin.skillId==="sk-3667");
   assert.ok(m.state.yangBorrowClosed.includes(step.hit.seq));
   if(expected){
    assert.equal(cue.length,1);assert.equal(cue[0].origin.branchId,"take");
    assert.ok(events.some(e=>e.type==="reveal"&&e.actor===q.actor&&e.card===expected.card));
    assert.ok(m.state.transfers.some(x=>x.id===expected.card&&x.src===expected.src&&x.dst===3+4*q.actor));
   }else assert.equal(cue.length,0);
   const equipment=expected?Object.values(m.state.players[q.actor].equipment).includes(expected.card):false;
   checks.push({at:i,hit:step.hit.seq,source:step.hit.source,amount:step.hit.amount,target:step.target,card:expected?.card??null,gear:expected?.gear??false,equipment,src:expected?.src??null,restored:true,publicCues:cue.length});
  }
 }
 if(m.state.result===null||!checks.length)return null;
 assert.deepEqual(restore(mode,encode(m)).state,m.state);
 return {trace,summary:{seed,policy,steps:trace.moves.length,checks,save:sha(encode(m)),trace:sha(JSON.stringify(trace)+"\n"),result:m.state.result}};
}
const summaries=[];
for(const policy of ["cancel","hand","gear"]){
 let found=null;for(let seed=0;seed<20&&!found;seed++){
  const r=run(seed,policy);if(r&&(policy!=="gear"||r.summary.checks.some(x=>x.gear&&x.equipment))&&(policy!=="hand"||r.summary.checks.some(x=>x.card!==null&&!x.gear)))found=r;
 }
 assert.ok(found,"no actual completed "+policy+" game");writeFileSync(out+"/"+policy+".ndjson",JSON.stringify(found.trace)+"\n");
 console.log("REAL_JIEBING "+JSON.stringify(found.summary));summaries.push(found.summary);
}
console.log("JIEBING_HOST "+JSON.stringify({games:summaries.length,steps:summaries.reduce((n,s)=>n+s.steps,0),offers:summaries.reduce((n,s)=>n+s.checks.length,0),scope:"host-only trial; independent borrow proof not added"}));
