import {legacyFrame,legacyTranscript} from "../legacy-replay.mjs";
// Cross-check the archived producer outputs listed in I52-Guan.md.
// No history-dependent fixtures are needed by the standard CI driver.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {spawnSync,execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

const sha=x=>createHash("sha256").update(x).digest("hex");
const file=(base,path)=>resolve(base,".nsh/verify",path+".ndjson");
const raw=path=>readFileSync(path,"utf8");
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
function check(path,reason){
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reason?1:0,r.stderr);
  if(reason)assert.ok(r.stderr.includes(reason),r.stderr);
  else assert.match(r.stdout,/Lean accepted 1 complete match/);
}
async function api(root){
  const result={};
  for(const path of ["standard/hero-pilot","engine/index","engine/kernel","engine/generated",root==="."?"engine/atomic/active-skill":"engine/abilities/pilot-contract"])
    Object.assign(result,await import(pathToFileURL(resolve(root,path+".ts"))));
  return result;
}
const a=await api(".nsh/base52"),b=await api(".");
assert.equal(a.pilotKeys.length,52);
assert.deepEqual(b.pilotKeys,[...a.pilotKeys,"msgs-2224-classic","msgs-3120-classic"]);
assert.deepEqual(b.pilotRoster.slice(0,52),a.pilotRoster);
assert.deepEqual(b.nativeSkills.slice(0,a.nativeSkills.length),a.nativeSkills);
for(const key of a.pilotKeys){
  const x=a.pilotIdentity(5,key),y=b.pilotIdentity(5,key);
  assert.deepEqual(x,y);
  let m=a.newMatch(x,1);
  while(m.state.draft)m=a.submit(m,a.legalActions(m.state)[0]);
  const old=a.encode(m),fresh=b.restore(y,old);
  assert.equal(b.encode(fresh),old);
  const current=legacyFrame(b.project(fresh.state));for(const k of ["yuePending","yueReceipt","yueMenu"]){assert.deepEqual(current.pilot[k],[]);delete current.pilot[k];}
  assert.deepEqual(current,a.project(m.state));
}
const receipts=[];
for(const [version,path,pin] of [
  [49,"chen-experiment/seed1","3f46e30e2d0dab5d7e08d71c278f768eedd7a6eecddabfb268de32d594d9ceee"],
  [50,"yang-borrow/hand","bd4846528e6046bf1f941f34591421d814c83a07393ffc8b0070439b571172c0"],
  [51,"qian-shixia/shield-take-loss","6de4cc51095e82f25e673cfbc1335b024ad6144b9b6ce4d3a2372e9f1cea308a"],
  [52,"jie-dai/mount-32","3f30419256e9294a1d014e75ce0064760e2d338ff722cff64574aacfc1f82320"]
]){
  const input=file(".nsh/base"+version,path),text=raw(input);
  assert.equal(sha(text),pin);
  if(version===52){const t=legacyTranscript(JSON.parse(raw(file(".",path))));for(const f of [t.initial,...t.moves.map(x=>x.next)])for(const k of ["yuePending","yueReceipt","yueMenu"]){assert.deepEqual(f.pilot[k],[]);delete f.pilot[k];}assert.equal(sha(JSON.stringify(t)+"\n"),pin);}
  check(input);
  receipts.push({version,path,steps:JSON.parse(text).moves.length,sha256:pin});
}
const key="msgs-3120-classic",trace=legacyTranscript(JSON.parse(raw(file(".",key))));
const before=JSON.parse(execFileSync("git",["show","a974ce0072bec155f9eb9a7708ec1d212f9d5c0c:docs/tasks/hero-bundles/candidates/"+key+".json"]));
const after=JSON.parse(raw(".nsh/verify/"+key+".candidate.json"));
assert.equal(before.events.filter(e=>e.route==="blocked"&&e.skillId==="sk-3123").length,4);
assert.deepEqual(after,{...before,commit:after.commit,traceSha256:after.traceSha256,
  events:before.events.map(e=>({...e,route:"missing"}))});
const frames=t=>[t.initial,...t.moves.map(x=>x.next)];
const strip=(t,prefixes)=>{
  const c=structuredClone(t);
  for(const f of frames(c)){
    const keys=Object.keys(f.pilot).filter(k=>prefixes.some(prefix=>k.startsWith(prefix)));
    assert.equal(keys.length,(prefixes.includes("qian")?14:0)+(prefixes.includes("dai")?4:0)+(prefixes.includes("yue")?3:0));
    for(const k of keys){
      const v=f.pilot[k];assert.deepEqual(v,Array.isArray(v)?[]:0);
      delete f.pilot[k];
    }
  }
  return c;
};
const legacy=strip(trace,["qian","dai","yue"]);
assert.equal(sha(JSON.stringify(legacy)+"\n"),before.traceSha256);
function probe(name,t,reason){
  const path=file(".","guan-"+name);
  writeFileSync(path,JSON.stringify(t)+"\n");
  check(path,reason);
}
probe("isolated50",legacy);
probe("old52-guan",strip(trace,["yue"]));
probe("impossible-yue-without-qian-dai",strip(trace,["qian","dai"]),"invalid Guan wire scope");
probe("qian-only",strip(trace,["dai"]),"invalid Guan wire scope");
probe("dai-only",strip(trace,["qian"]),"invalid Guan wire scope");
for(const [k,why] of [["yangRng","Yang"],["daiMenu","Jie Dai"],["qianRng","Qian"],["yuePending","Yue"]]){
  const bad=structuredClone(trace);delete bad.moves[256].next.pilot[k];
  probe(k,bad,"mixed or partial "+why+" wire fields");
}
for(const k of ["awakened","fields"]){
  const bad=structuredClone(trace);delete bad.moves[256].next.people[4][k];
  probe(k,bad,k);
}
console.log(JSON.stringify({draftSaves:52,receipts,isolated:before.traceSha256,current:after.traceSha256,wireRejected:9}));
