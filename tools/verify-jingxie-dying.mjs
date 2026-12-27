import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {rescueTrial,mode} from "./jingxie-rescue-trial.mjs";
import {encode,restore} from "../engine/index.ts";
import {checkDyingRecast,validJingxieFrame,recastPaid} from "../engine/abilities/jingxie-kernel.ts";
const lean=process.argv.includes("--lean"),hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-jingxie-dying-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const evidence=JSON.parse(readFileSync(new URL("../docs/tasks/jingxie-dying-native-evidence.json",import.meta.url),"utf8"));
const results=[],mutants=[],start=Date.now();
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
 if(e.seed===97&&e.strategy==="gear"){
  const seat=event.owner;
  assert.equal(prior.people[seat].hp,-1);assert.equal(next.people[seat].hp,1);
  mutate(trace,"negative-hp-fixed-one-heal",t=>{const n=t.moves[i].next;n.people[seat].hp=0;n.people[seat].life=1;n.people[seat].changes[0].amount=1;assert.equal(recastPaid(prior,n,event.card),false);});
 }
}
assert.equal(results.length,5);assert.equal(mutants.length,14);
console.log(JSON.stringify({rescueVerification:lean,elapsedMs:Date.now()-start,results,mutants},null,2));
console.log(JSON.stringify({rescueVerification:lean,elapsedMs:Date.now()-start,accepted:results.map(({seed,strategy,steps,traceSHA,oldTraceSHA,saveSHA,events,noArmorDying})=>({seed,strategy,steps,traceSHA,oldTraceSHA,saveSHA,events,noArmorDying})),rejected:mutants.length}));
