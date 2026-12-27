import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {identity} from "../standard/identity.ts";
import {run} from "./probe-jinglue.mjs";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");
mkdirSync(work,{recursive:true});
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
const proof=!process.argv.includes("--host"),receipt=JSON.parse(readFileSync(resolve(root,"docs/tasks/jinglue-probe-receipt.json"),"utf8"));
const traces=[],batch=proof?negativeReplays(runner,"identity"):null,labels=[];
const started=Date.now();
for(const expected of receipt.results){
 const actual=run(expected.seed,expected.strategy,true),{trace,save,...result}=actual;
 assert.deepEqual(result,expected,"actual historical Jinglue trace or receipt drift");
 traces.push(trace);
 const path=resolve(work,"jinglue-"+expected.strategy+".trace.ndjson");
 writeFileSync(path,JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"jinglue-"+expected.strategy+".save.json"),save);
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
}
function reject(label,predicate,mutate){
 for(const tr of traces){
  let s=tr.initial;
  for(let i=0;i<tr.moves.length;i++){
   const e=tr.moves[i];
   if(predicate(e,s)){
    const clone=structuredClone(e);mutate(clone,s);
    assert.throws(()=>certify(s,clone.next,clone.action),undefined,label+" host accepted");
    if(batch)batch.add(label,{initial:tr.initial,moves:[...tr.moves.slice(0,i),clone]},s.revision);
    labels.push(label);return;
   }
   s=e.next;
  }
 }
 throw Error("No actual source for "+label);
}
const marked=(e,s)=>s.pilot.jinglue.stage==="card"&&e.next.pilot.jinglue.mark.length===4;
const menu=(e,s)=>s.pilot.jinglue.stage==="target"&&e.next.pilot.jinglue.stage==="card";
const recovery=(e,s)=>s.pilot.jinglue.mark.length===4&&e.next.transfers.some(m=>m.src===1&&m.id===s.pilot.jinglue.mark[2]&&m.dst===3+4*s.pilot.jinglue.mark[0]);
const clear=(e,s)=>s.pilot.jinglue.mark.length===4&&!e.next.pilot.jinglue.mark.length&&e.next.result===0&&e.next.transfers.some(m=>m.id===s.pilot.jinglue.mark[2]);
reject("wrong marked physical ID",marked,(e,s)=>{const j=s.pilot.jinglue;e.next.pilot.jinglue.mark[2]=j.menu.find(i=>i!==e.next.pilot.jinglue.mark[2])??999;});
reject("wrong marked holder",marked,e=>{e.next.pilot.jinglue.mark[1]=e.next.pilot.jinglue.mark[0];});
reject("wrong marked revision",marked,e=>{e.next.pilot.jinglue.mark[3]--;});
reject("wrong selected menu owner",menu,e=>{e.next.pilot.jinglue.target=e.next.actor+1;});
reject("forged private card menu",menu,e=>{e.next.pilot.jinglue.menu[0]=999;});
reject("forget visited recipient",marked,e=>{e.next.pilot.jinglue.visited=[];});
reject("missing activation quota flag",marked,e=>{e.next.flags=e.next.flags.filter(f=>f!=="msgs-2211-classic/sk-2245");});
reject("marked recovery on wrong physical card",recovery,(e,s)=>{e.next.transfers.find(m=>m.src===1&&m.id===s.pilot.jinglue.mark[2]).id=999;});
reject("keep stale consumed mark",clear,(e,s)=>{e.next.pilot.jinglue.mark=s.pilot.jinglue.mark.slice();});
if(batch)assert.equal(batch.finish(),labels.length);

// A real unrelated identity prefix, both old absence and explicit
// empty extension. Explicit malformed JSON must fail decoding, never
// count as an independently rejected game rule.
const mode=identity(5);let game=newMatch(mode,0),legacy={initial:project(game.state),moves:[]};
for(let i=0;i<12&&game.state.prompt;i++){
 const act=chooseBotAction(perspective(game.state,game.state.prompt.actor));game=submit(game,act);
 legacy.moves.push({action:command(act),next:project(game.state)});
}
const frames=t=>[t.initial,...t.moves.map(e=>e.next)];
assert.ok(frames(legacy).every(f=>!Object.hasOwn(f.pilot,"jinglue")));
const explicit=structuredClone(legacy);
for(const f of frames(explicit))f.pilot.jinglue={mark:[],visited:[],stage:"",target:0,menu:[]};
const verifyPrefix=(label,t)=>{const path=resolve(work,"jinglue-decode-"+label+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");
 return spawnSync(runner,["prefix",path],{encoding:"utf8",windowsHide:true,timeout:30000});};
let decoderControls=0;
if(proof){
 for(const [label,t] of [["legacy",legacy],["explicit-empty",explicit]]){const r=verifyPrefix(label,t);assert.equal(r.status,0,r.stderr||r.signal);console.log(r.stdout.trim());decoderControls++;}
 for(const [label,j] of [["null",null],["scalar","bad"],["non-array",{mark:"bad",visited:[],stage:"",target:0,menu:[]}],["missing-field",{mark:[],visited:[],stage:"",target:0}]]){
  const t=structuredClone(legacy);t.initial.pilot.jinglue=j;
  const r=verifyPrefix(label,t);assert.equal(r.status,1,r.stderr||r.signal);assert.ok(r.stderr&&!r.stderr.includes("rejected after revision")&&!r.stderr.includes("invalid initial frame"),r.stderr);console.log("decode-reject "+label+" "+r.stderr.trim());decoderControls++;
 }
}
console.log(JSON.stringify({jinglueVerification:proof,elapsedMs:Date.now()-started,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,decoderControls}));
