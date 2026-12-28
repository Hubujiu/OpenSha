// Cross-check the archived producer outputs listed in I52-XuJing.md.
// No history-dependent fixtures are needed by the standard CI driver.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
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
  for(const path of ["standard/hero-pilot","engine/index","engine/kernel","engine/generated","engine/abilities/pilot-contract"])
    Object.assign(result,await import(pathToFileURL(resolve(root,path+".ts"))));
  return result;
}
const a=await api(".nsh/base52"),b=await api(".");
assert.equal(a.pilotKeys.length,52);
assert.deepEqual(b.pilotKeys.slice(0,52),a.pilotKeys);
assert.ok(b.pilotKeys.slice(52).includes("msgs-2584-classic"));
assert.deepEqual(b.pilotRoster.slice(0,52),a.pilotRoster);
assert.deepEqual(b.nativeSkills.slice(0,a.nativeSkills.length),a.nativeSkills);
for(const key of a.pilotKeys){
  const x=a.pilotIdentity(5,key),y=b.pilotIdentity(5,key);
  assert.deepEqual(x,y);
  let m=a.newMatch(x,1);
  while(m.state.draft)m=a.submit(m,a.legalActions(m.state)[0]);
  const old=a.encode(m),fresh=b.restore(y,old);
  assert.equal(b.encode(fresh),old);
  assert.deepEqual(b.project(fresh.state),a.project(m.state));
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
  if(version===52)assert.equal(sha(raw(file(".",path))),pin);
  check(input);
  receipts.push({version,path,steps:JSON.parse(text).moves.length,sha256:pin});
}
console.log(JSON.stringify({draftSaves:52,receipts}));
