import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {haoHero,haoSkill,haoDelta} from "../tests/h4b-hao-reference.ts";
import {haoDecision} from "../tests/h4b-hao-policy.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
const dir=".nsh/verify/hao";
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const mode=pilotIdentity(5,haoHero.versionKey),stats=[],runs=[];
const sha=s=>createHash("sha256").update(s).digest("hex");
const policies=["draw","discard","zero","decline"];
for(const policy of policies){
 let found=false;
 for(let seed=0;seed<30&&!found;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},receipts=[],offers=0,origins=0,restores=0,large=[];
  while(m.state.prompt&&trace.moves.length<3000){
   const g=m.state,q=g.prompt,a=haoDecision(g,policy),before=project(g);
   const isOffer=before.pilot.tag==="orderChoice",isPay=before.pilot.tag==="orderPayment";
   if(isOffer||isPay){
     assert.deepEqual(restore(mode,encode(m)).state,g);
     assert.equal(perspective(g,(q.actor+1)%5).actions.length,0);
     restores++;
   }
   m=submit(m,a);checkState(m.state);const after=project(m.state);
   trace.moves.push({action:command(a),next:after});
   if(isOffer||isPay){
     assert.equal(trySubmit(m,a).accepted,false);
     assert.deepEqual(restore(mode,encode(m)).state,m.state);
     restores++;
   }
   for(const r of after.pilot.handSettlements){
    receipts.push(r);
    const h=after.people.findIndex(p=>p.general===haoHero.versionKey),zone=i=>3+4*i;
    const count=i=>before.people[i].hand.length+after.transfers.slice(0,r.start).reduce((n,m)=>n+Number(m.dst===zone(i))-Number(m.src===zone(i)),0);
    if(!r.expired){assert.equal(r.delta,haoDelta(count(h),count(r.target)));if(count(h)>5)large.push([count(h),count(r.target),r.delta]);}
   }
   const events=m.state.events.filter(e=>e.seq>g.sequence);
   const voice=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===haoHero.versionKey);
   if(isOffer){offers++;assert.equal(voice.length,policy==="decline"?0:1);}
   for(const e of voice)assert.deepEqual(e.origin,{versionKey:haoHero.versionKey,skillId:haoSkill.id,sourceId:"printed",branchId:"base"});
   origins+=voice.length;
   const queue=heroVoiceQueue([]);queue.reset("hao",g.sequence);queue.observe(publicVoiceEvents("hao",events));assert.equal(queue.take(),undefined);
  }
  const own=receipts.filter(r=>r.turn===r.orderTurn&&!r.expired).length,other=receipts.filter(r=>r.turn>r.orderTurn&&!r.expired).length;
  const wanted=policy==="draw"?receipts.some(r=>r.delta>0):policy==="discard"?receipts.some(r=>r.delta<0):policy==="zero"?receipts.some(r=>r.delta===0&&!r.expired):origins===0&&receipts.length===0;
  if(!offers||!m.state.result||!wanted||policy!=="decline"&&(!own||!other))continue;
  found=true;
  // Preserve the complete historic seed0 draw test and exactly-once second settlement.
  if(policy==="draw"){
    assert.equal(seed,0,"original full seed0 draw must still finish");
    const first=receipts.find(r=>!r.expired&&r.turn===r.orderTurn);
    assert.ok(first);
    assert.equal(receipts.filter(r=>!r.expired&&r.orderTurn===first.orderTurn&&r.turn>r.orderTurn&&r.target===first.target).length,1);
  }
  const saved=restore(mode,encode(m));assert.deepEqual(saved.state,m.state);assert.equal(encode(saved),encode(m));
  const path=dir+"/"+policy+".ndjson",data=JSON.stringify(trace)+"\n";writeFileSync(path,data);
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);
  const evidence={policy,seed,steps:trace.moves.length,result:m.state.result,offers,origins,own,other,draw:receipts.filter(r=>r.delta>0).length,discard:receipts.filter(r=>r.delta<0).length,zero:receipts.filter(r=>r.delta===0&&!r.expired).length,expired:receipts.filter(r=>r.expired).length,large,restores,traceSHA:sha(data),saveSHA:sha(encode(m))};
  console.log(r.stdout.trim(),JSON.stringify(evidence));stats.push(evidence);runs.push(trace);
 }
 assert.ok(found,"no completed required policy "+policy);
}
const trace=runs[0],idx=trace.moves.findIndex(m=>m.next.pilot.handSettlements.length>0);
const payTrace=runs[1],pi=payTrace.moves.findIndex(m=>m.next.pilot.tag==="orderPayment");
for(const [name,t0,i,mutate] of [
 ["wrong-owner-count",trace,idx,m=>m.next.pilot.handSettlements[0].delta++],
 ["wrong-boundary",trace,idx,m=>m.next.pilot.handSettlements[0].closing=(m.next.pilot.handSettlements[0].closing+1)%5],
 ["missing-order",trace,idx,m=>m.next.pilot.handOrders=[]],
 ["forged-private-debt",payTrace,pi,m=>m.next.pilot.handCost++],
]){
 const t=structuredClone(t0);assert.ok(i>=0);mutate(t.moves[i]);
 const prev=i===0?t.initial:t.moves[i-1].next;
 assert.throws(()=>certify(prev,t.moves[i].next,t.moves[i].action));
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
