import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {run} from "./probe-jinglue.mjs";
import {certify} from "../engine/kernel.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host");
mkdirSync(work,{recursive:true});
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
const receipt=JSON.parse(readFileSync(resolve(root,"docs/tasks/jinglue-self-probe-receipt.json"),"utf8")),traces=[],labels=[];
const batch=proof?negativeReplays(runner,"identity"):null,started=Date.now();
for(const expected of receipt.results){
 const result=run(expected.seed,expected.strategy,true,true),{trace,save,...record}=result;
 assert.deepEqual(record,expected);
 traces.push(trace);
 const file=resolve(work,"jinglue-self-"+expected.strategy+".trace.ndjson");
 writeFileSync(file,JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"jinglue-self-"+expected.strategy+".save.json"),save);
 if(proof)execFileSync(runner,["verify",file],{stdio:"inherit",timeout:120000});
}
const selfReturn=(e,s)=>s.prompt===4&&e.action.kind===5&&s.pilot.jinglue.mark.length===4&&s.pilot.jinglue.mark[0]===s.pilot.jinglue.mark[1]&&e.action.costs[0]===s.pilot.jinglue.mark[2]&&e.next.prompt===4&&e.next.count===s.count;
function reject(label,predicate,mutate){
 for(const tr of traces){let s=tr.initial;
  for(let i=0;i<tr.moves.length;i++){
   const e=tr.moves[i];
   if(predicate(e,s)){
    const clone=structuredClone(e);mutate(clone,s);
    assert.throws(()=>certify(s,clone.next,clone.action),undefined,label);
    if(batch)batch.add(label,{initial:tr.initial,moves:[...tr.moves.slice(0,i),clone]},s.revision);
    labels.push(label);return;
   }
   s=e.next;
  }
 }
 throw Error("No observed real source "+label);
}
reject("return without explicit v2 scope",selfReturn,e=>{e.next.pilot.jinglue.selfTrial=false;});
reject("keep budget token after self return",selfReturn,(e,s)=>{e.next.pilot.jinglue.mark=s.pilot.jinglue.mark.slice();});
reject("pretend self return reduces debt",selfReturn,e=>{e.next.count--;});
reject("increase mandatory debt on self return",selfReturn,e=>{e.next.count++;});
reject("wrong physical self refund",selfReturn,e=>{e.next.transfers[1].id=999;});
reject("reopen play instead of spending sole budget",selfReturn,e=>{e.next.prompt=3;e.next.phase=3;e.next.count=0;});
reject("free second self return after marker consumed",(e,s)=>s.prompt===4&&s.count>1&&e.action.kind===5&&!s.pilot.jinglue.mark.length&&s.flags.includes("msgs-2211-classic/sk-2245")&&e.next.prompt===4,(e,s)=>{e.next.count=s.count;});
reject("clear mark before holding turn ends",(e,s)=>s.pilot.jinglue.mark.length===4&&e.next.pilot.jinglue.mark.length===4&&s.owner===s.pilot.jinglue.mark[0]&&e.next.turn===s.turn&&!e.next.transfers.some(m=>m.id===s.pilot.jinglue.mark[2]),e=>{e.next.pilot.jinglue.mark=[];});
if(batch)assert.equal(batch.finish(),labels.length);
let decodeRejects=0,scopeControls=0;
if(proof){
 // Real zero-action opening from the exact self trace, not a manufactured
 // game. Two typed book mutations must pass the earlier opening checks
 // but fail precisely the isolated scenario's complete standard-book seal.
 const prefix={initial:traces[0].initial,moves:[]};
 assert.equal(prefix.initial.book.length,8);
 for(const [name,mutate] of [["standard",()=>{}],["missing-rule",t=>{t.initial.book.pop();}],["changed-rule",t=>{t.initial.book[0].order.priority++;}]]){
  const t=structuredClone(prefix);mutate(t);
  const file=resolve(work,"jinglue-self-scope-"+name+".ndjson");writeFileSync(file,JSON.stringify(t)+"\n");
  const result=spawnSync(runner,["prefix",file],{encoding:"utf8",timeout:30000,windowsHide:true});
  if(name==="standard"){assert.equal(result.status,0,result.stderr||result.signal);assert.match(result.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);}
  else {assert.equal(result.status,1,result.stderr||result.signal);assert.match(result.stderr,/invalid Jinglue self-trial ruleset scope/);}
  console.log("self-scope-control "+JSON.stringify({name,status:result.status,stdout:result.stdout.trim(),stderr:result.stderr.trim()}));scopeControls++;
 }
 for(const value of ["true",null,1]){
  const trace=structuredClone(traces[0]);trace.initial.pilot.jinglue.selfTrial=value;
  const file=resolve(work,"jinglue-self-decode-"+decodeRejects+".ndjson");writeFileSync(file,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",file],{encoding:"utf8",timeout:30000,windowsHide:true});
  assert.equal(r.status,1,r.stderr||r.signal);assert.ok(r.stderr&&!r.stderr.includes("rejected after revision")&&!r.stderr.includes("invalid initial frame"),r.stderr);decodeRejects++;
 }
}
console.log(JSON.stringify({jinglueSelfVerification:proof,elapsedMs:Date.now()-started,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,decodeRejects,scopeControls}));
