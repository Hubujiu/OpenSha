import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {rescueTrial,mode} from "./jingxie-rescue-trial.mjs";
import {encode,restore} from "../engine/index.ts";
import {certify} from "../engine/kernel.ts";
import {checkDyingRecast,validJingxieFrame,recastPaid} from "../engine/abilities/jingxie-kernel.ts";
const lean=process.argv.includes("--lean"),hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-jingxie-dying-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const evidence=JSON.parse(readFileSync(new URL("../docs/tasks/jingxie-dying-native-evidence.json",import.meta.url),"utf8"));
const results=[],mutants=[],start=Date.now();let unupgradedTrace;
function mutate(trace,kind,f){const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";mutants.push({kind,sha:hash(raw),lean:verify(raw,kind)});}
function oldProjection(trace){const t=structuredClone(trace);for(const f of [t.initial,...t.moves.map(x=>x.next)]){delete f.jingxie.rescueEnabled;delete f.jingxie.rescueOffer;}return t;}
for(const e of evidence.results){
 const {match,trace,traceSHA,...actual}=rescueTrial(e.seed,e.strategy);
 const {traceSHA:oldTraceSHA,...expected}=e;
 assert.deepEqual(actual,expected);
 assert.equal(hash(JSON.stringify(oldProjection(trace))+"\n"),oldTraceSHA);
 const raw=JSON.stringify(trace)+"\n",save=encode(match);assert.equal(hash(raw),traceSHA);assert.equal(hash(save),e.saveSHA);assert.equal(encode(restore(mode,save)),save);
 results.push({seed:e.seed,strategy:e.strategy,steps:e.steps,oldTraceSHA,traceSHA,saveSHA:e.saveSHA,lean:verify(raw,"real"),noArmorDying:e.noArmorDying,events:e.events});
 const event=actual.events[0],i=trace.moves.findIndex(m=>m.next.revision===event.at+1);assert.ok(i>0);
 const prior=trace.moves[i-1].next,next=trace.moves[i].next,action=trace.moves[i].action;
 assert.ok(validJingxieFrame(prior));assert.ok(checkDyingRecast(prior,next,action));assert.equal(prior.jingxie.rescueEnabled,true);
 if(event.card!==null)assert.ok(recastPaid(prior,next,event.card));
 if(e.seed===1&&e.strategy==="hand"){
  const seat=event.owner,card=event.card,src=3+4*seat,draws=next.transfers.filter(m=>m.src===0&&m.dst===src);
  assert.equal(draws.length,1);
  const pay=next.transfers.findIndex(m=>m.id===card&&m.src===src&&m.dst===1),draw=next.transfers.findIndex(m=>m.id===draws[0].id&&m.src===0&&m.dst===src);assert.ok(pay>=0&&draw>pay);
  mutate(trace,"lost-rescue-mode",t=>delete t.moves[i].next.jingxie.rescueEnabled);
  mutate(trace,"wrong-owner-cost",t=>{const n=t.moves[i].next;n.transfers[pay].src=3+4*((seat+1)%5);assert.equal(recastPaid(prior,n,card),false);});
  mutate(trace,"no-recast-draw",t=>{const n=t.moves[i].next;n.transfers.splice(draw,1);assert.equal(recastPaid(prior,n,card),false);});
  mutate(trace,"draw-before-payment",t=>{const n=t.moves[i].next;[n.transfers[pay],n.transfers[draw]]=[n.transfers[draw],n.transfers[pay]];assert.equal(recastPaid(prior,n,card),false);});
  mutate(trace,"cancel-with-recast-benefit",t=>{const m=t.moves[i];m.action.choice=prior.jingxie.rescueOffer.length;assert.equal(checkDyingRecast(prior,m.next,m.action),false);});
  mutate(trace,"nonarmor-dying-menu",t=>{const s=t.moves[i-1].next;s.jingxie.rescueOffer[0]=135;assert.equal(validJingxieFrame(s),false);});
  mutate(trace,"dead-owner-menu",t=>{const s=t.moves[i-1].next;s.people[seat].life=2;assert.equal(validJingxieFrame(s),false);});
  mutate(trace,"extra-recovery",t=>{const n=t.moves[i].next;n.people[seat].hp=2;n.people[seat].changes[0].amount=2;assert.equal(recastPaid(prior,n,card),false);});
  for(const [kind,value] of [["null",null],["number",1],["string","true"]])mutate(trace,"invalid-rescueEnabled-"+kind,t=>t.initial.jingxie.rescueEnabled=value);
  for(const [kind,value] of [["null",null],["string-card",["149"]]])mutate(trace,"invalid-rescueOffer-"+kind,t=>t.initial.jingxie.rescueOffer=value);
 }
 if(e.seed===68&&e.strategy==="hand")unupgradedTrace={trace,prior,next,action,event};
 if(e.seed===97&&e.strategy==="gear"){
  const seat=event.owner;
  assert.equal(prior.people[seat].hp,-1);assert.equal(next.people[seat].hp,1);
  mutate(trace,"negative-hp-fixed-one-heal",t=>{const n=t.moves[i].next;n.people[seat].hp=0;n.people[seat].life=1;n.people[seat].changes[0].amount=1;assert.equal(recastPaid(prior,n,event.card),false);});
 }
}
// The exact additional real upgraded Lion mixture uses the full v6
// projection from its independent probe; the previous five are unchanged.
{
 const expected=evidence.lionMixed.result,{match,trace,...actual}=rescueTrial(expected.seed,expected.strategy);
 assert.deepEqual(actual,expected);
 const raw=JSON.stringify(trace)+"\n",save=encode(match);
 assert.equal(hash(raw),expected.traceSHA);assert.equal(hash(save),expected.saveSHA);assert.equal(encode(restore(mode,save)),save);
 results.push({seed:expected.seed,strategy:expected.strategy,steps:expected.steps,traceSHA:expected.traceSHA,saveSHA:expected.saveSHA,lean:verify(raw,"real"),noArmorDying:expected.noArmorDying,events:expected.events});
 const event=actual.events[0],i=trace.moves.findIndex(m=>m.next.revision===event.at+1);assert.ok(i>0);
 const prior=trace.moves[i-1].next,next=trace.moves[i].next,action=trace.moves[i].action,seat=event.owner,hand=3+4*seat,gear=hand+1;
 assert.equal(event.card,153);assert.equal(event.zone,"gear");assert.equal(event.upgraded,true);
 assert.deepEqual(event.draws,[2,1]);assert.deepEqual(event.heals,[1]);
 assert.ok(prior.jingxie.issued.some(e=>e.card===153));assert.equal(prior.people[seat].hp,0);assert.equal(next.people[seat].hp,1);
 const pay=next.transfers.findIndex(m=>m.id===153&&m.src===gear&&m.dst===1),drawIndices=next.transfers.flatMap((m,j)=>m.src===0&&m.dst===hand?[j]:[]);
 assert.ok(pay>=0&&drawIndices.length===3&&drawIndices.every(j=>j>pay));
 assert.deepEqual(drawIndices.map(j=>next.transfers[j].id),[71,109,147]);
 assert.ok(recastPaid(prior,next,153));assert.ok(checkDyingRecast(prior,next,action));
 mutate(trace,"upgraded-lion-loses-two-extra-draws",t=>{
  const n=t.moves[i].next;n.transfers=n.transfers.filter((_,j)=>!drawIndices.slice(0,2).includes(j));
  assert.equal(recastPaid(prior,n,153),false);
 });
 mutate(trace,"upgraded-lion-fakes-third-physical-card",t=>{
  const n=t.moves[i].next;n.transfers[drawIndices[2]].id=n.transfers[drawIndices[0]].id;
  // A fabricated duplicate might have the right scalar count; the actual
  // physical inventory checker must reject the impossible card movement.
  assert.throws(()=>certify(prior,n,action));
 });
}
{
 const {trace,prior,next,event}=unupgradedTrace;
 const i=trace.moves.findIndex(m=>m.next.revision===event.at+1);assert.ok(i>0);
 assert.equal(event.card,153);assert.equal(event.upgraded,false);assert.equal(event.zone,"hand");
 mutate(trace,"unupgraded-lion-illegal-extra-two-draws",t=>{
  const n=t.moves[i].next,seat=event.owner,hand=3+4*seat;
  for(let j=0;j<2;j++){const id=n.draw.pop();assert.ok(id!==undefined);n.people[seat].hand.push(id);n.transfers.push({id,src:0,dst:hand,bottom:false});}
  assert.equal(recastPaid(prior,n,153),false);assert.equal(checkDyingRecast(prior,n,t.moves[i].action),false);
 });
}
assert.equal(results.length,6);assert.equal(mutants.length,17);
console.log(JSON.stringify({rescueVerification:lean,elapsedMs:Date.now()-start,results,mutants},null,2));
console.log(JSON.stringify({rescueVerification:lean,elapsedMs:Date.now()-start,accepted:results.map(({seed,strategy,steps,traceSHA,oldTraceSHA,saveSHA,events,noArmorDying})=>({seed,strategy,steps,traceSHA,oldTraceSHA,saveSHA,events,noArmorDying})),rejected:mutants.length}));
