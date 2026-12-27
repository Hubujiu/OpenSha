import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,perspective,chooseBotAction,checkState} from "../engine/index.ts";
import {project,command,certify,authorize} from "../engine/kernel.ts";
import {cardTag} from "../engine/intent.ts";
import {identity} from "../standard/identity.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),started=Date.now();
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const raw=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-seat-ring.mjs","--capture"],{cwd:root,encoding:"utf8",timeout:120000});
const actual=JSON.parse(raw.split("\n").find(l=>l.startsWith("seat-ring-summary ")).slice("seat-ring-summary ".length));
const receipt=JSON.parse(readFileSync(resolve(root,"docs/tasks/seat-ring-host-receipt.json"),"utf8"));
assert.deepEqual(actual.results,receipt.results,"actual ring trace/save or observed decisions changed");
console.log(raw.trim());
const traces=[],batch=proof?negativeReplays(runner,"identity"):null,labels=[];
for(const row of actual.results){
 const path=resolve(work,"seat-ring-"+row.seed+".trace.ndjson"),trace=JSON.parse(readFileSync(path,"utf8"));
 traces.push(trace);
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
}
function reject(label,predicate,mutate,actionOnly=false){
 for(const tr of traces){let s=tr.initial;
  for(let i=0;i<tr.moves.length;i++){
   const e=tr.moves[i],w=predicate(e,s);
   if(w){
    const clone=structuredClone(e);mutate(clone,s,w);
    assert.throws(()=>actionOnly?authorize(s,clone.action):certify(s,clone.next,clone.action),undefined,label+" host accepted");
    if(batch)batch.add(label,{initial:tr.initial,moves:[...tr.moves.slice(0,i),clone]},s.revision);
    labels.push(label);return;
   }
   s=e.next;
  }
 }
 throw Error("No actual positive source for "+label);
}
reject("forged static ring permutation",(e,s)=>s.prompt===1,e=>{e.next.seatRing=[0,1,2,3,4];});
reject("duplicate static participant",(e,s)=>s.prompt===1,e=>{e.next.seatRing=[0,2,1,4,4];});
reject("wrong draft participant according to ring",(e,s)=>s.prompt===1&&e.next.prompt===1,e=>{e.next.actor=(e.next.actor+1)%5;});
reject("wrong initial physical dealing order",(e,s)=>s.prompt===1&&e.next.prompt!==1,e=>{e.next.transfers[0].dst=e.next.transfers[4].dst;});
reject("wrong actor in normal turn tick",(e,s)=>e.next.ticks.some(t=>t.kind===0),e=>{const tick=e.next.ticks.find(t=>t.kind===0);tick.value=(tick.value+1)%5;});
reject("skip ring round rollover",(e,s)=>s.round>0&&e.next.round>s.round,(e,s)=>{e.next.round=s.round;});
reject("wrong response priority order",(e,s)=>e.next.windows.some(w=>w.seats.length>1),e=>{e.next.windows.find(w=>w.seats.length>1).seats.reverse();});
reject("schedule dead participant",(e,s)=>s.people.some(p=>p.life===2)&&e.next.ticks.some(t=>t.kind===0),(e,s)=>{e.next.ticks.find(t=>t.kind===0).value=s.people.findIndex(p=>p.life===2);});
const legal=(s,c)=>{try{authorize(s,c);return true;}catch{return false;}};
reject("natural-ring slash target that static ring cannot reach",(e,s)=>{
 if(e.action.kind!==2||cardTag(e.action)!==1||e.action.targets.length!==1)return null;
 const ordinary={...s,seatRing:[0,1,2,3,4]};
 const target=s.people.findIndex((p,t)=>p.life===0&&t!==s.actor&&t!==e.action.targets[0]&&
   legal(ordinary,{...e.action,targets:[t]})&&!legal(s,{...e.action,targets:[t]}));
 return target>=0?{target}:null;
},(e,s,w)=>{e.action.targets=[w.target];},true);
if(batch)assert.equal(batch.finish(),labels.length);

// An independently played natural-ring identity trace. Retaining or
// explicitly encoding the natural ring must not weaken any acceptance.
let m=newMatch(identity(5),0),old={initial:project(m.state),moves:[]};
while(m.state.prompt&&old.moves.length<900){
 const a=chooseBotAction(perspective(m.state,m.state.prompt.actor));m=submit(m,a);checkState(m.state);
 old.moves.push({action:command(a),next:project(m.state)});
}
assert.ok(m.state.result);const frames=t=>[t.initial,...t.moves.map(e=>e.next)];
assert.ok(frames(old).every(f=>!Object.hasOwn(f,"seatRing")));
const natural=structuredClone(old);
for(const f of frames(natural))f.seatRing=[0,1,2,3,4];
let s=natural.initial;for(const e of natural.moves){authorize(s,e.action);certify(s,e.next,e.action);s=e.next;}
let compatibility=0;
function invoke(name,trace,mode="verify"){
 const path=resolve(work,"seat-ring-compat-"+name+".ndjson");writeFileSync(path,JSON.stringify(trace)+"\n");
 return spawnSync(runner,[mode,path],{encoding:"utf8",timeout:120000,windowsHide:true});
}
if(proof){
 for(const [name,t] of [["omitted",old],["identity",natural]]){
  const r=invoke(name,t);assert.equal(r.status,0,r.stderr||r.signal);console.log(r.stdout.trim());compatibility++;
 }
 for(const [name,ring] of [["null",null],["wrong-type","0,2,1"],["empty",[]],["negative",[0,2,1,4,-1]]]){
  const t={initial:structuredClone(old.initial),moves:[]};t.initial.seatRing=ring;
  const r=invoke(name,t,"prefix");assert.equal(r.status,1,r.stderr||r.signal);
  assert.ok(r.stderr&&!r.stderr.includes("invalid initial frame")&&!r.stderr.includes("rejected after revision"),r.stderr);
  compatibility++;
 }
 const t={initial:structuredClone(old.initial),moves:[]};t.initial.seatRing=[0,1,1,3,4];
 const r=invoke("duplicate-opening",t,"prefix");assert.equal(r.status,1,r.stderr||r.signal);assert.match(r.stderr,/invalid initial frame/);compatibility++;
}
console.log(JSON.stringify({seatRingVerification:proof,elapsedMs:Date.now()-started,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,compatibility,oldSteps:old.moves.length}));
