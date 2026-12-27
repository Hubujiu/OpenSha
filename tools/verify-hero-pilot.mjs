// Run after tools/verify.mjs. Real shuffled draft, full deck, no state edits.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {encode,newMatch,restore,submit,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotDecision} from "../tests/hero-pilot.ts";
import {fleetSkills,wangJun} from "../engine/abilities/fleet-binding.ts";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const mode=pilotIdentity();
let m=newMatch(mode,0);
const trace={initial:project(m.state),moves:[]},seen=new Set();
while(m.state.prompt && trace.moves.length<5000){
  const before=m.state,a=pilotDecision(before);
  m=submit(m,a);
  checkState(m.state);
  for(const e of m.state.events){
    if(e.seq<=before.sequence || e.type!=="skill" || !e.origin)continue;
    assert.equal(e.origin.versionKey,wangJun.versionKey);
    assert.equal(m.state.players[e.actor].general.versionKey,e.origin.versionKey);
    seen.add(e.origin.skillId);
    assert.deepEqual(restore(mode,encode(m)).state,m.state);
  }
  trace.moves.push({action:command(a),next:project(m.state)});
}
assert.ok(m.state.result);
assert.deepEqual(seen,new Set(wangJun.skillIds));
assert.deepEqual(restore(mode,encode(m)).state,m.state);
const path=".nsh/verify/pilot.trace.ndjson";
function verify(){
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.signal,null);
  return r;
}
for(const skill of fleetSkills){
  const action=trace.moves.find(m=>m.action.name===skill.key).action;
  action.name=skill.key+"-wrong";
  const rejected=verify();
  assert.equal(rejected.status,1,rejected.stderr);
  console.log("Rejected",action.name,rejected.stderr.trim());
  action.name=skill.key;
}
const valid=verify();
assert.equal(valid.status,0,valid.stderr);
console.log(valid.stdout.trim(),[...seen]);
