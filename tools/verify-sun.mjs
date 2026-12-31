import {checkRewardChoices,checkRewardRecord} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {sunMode,sunDecision} from "../tests/sun-pilot.ts";
import {load} from "../standard/archive-session.ts";
mkdirSync(".nsh/verify",{recursive:true});
let m=newMatch(sunMode,1);
const trace={initial:project(m.state),moves:[]};
const observe=trackPilot(trace,sunMode,1);
while(m.state.prompt && m.state.revision<5000){
  const a=sunDecision(m.state),seq=m.state.sequence;
  m=submit(m,a);
  checkState(m.state);
  observe(m,seq);
  trace.moves.push({action:command(a),next:project(m.state)});
}
assert.ok(m.state.result);
assert.deepEqual(restore(sunMode,encode(m)).state,m.state);
assert.equal(encode(load(encode(m))),encode(m));
const forged=structuredClone(trace);
const at=forged.moves.findIndex(row=>row.next.people[0].returned);
assert.ok(at>0);
forged.moves[at].next.people[0].returned=false;
for(const t of [forged,trace]){
  const path=".nsh/verify/sun."+(t===forged?"negative":"identity")+".trace.ndjson";
  writeFileSync(path,JSON.stringify(t)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,t===forged?1:0,r.stderr);
  if(t===forged)assert.ok(r.stderr.includes("rejected after revision "+at+","),r.stderr);
  console.log((r.stderr+r.stdout).trim());
}
checkRewardChoices(trace,"progress",[[21,"aid"],[140,"loss"]]);
checkRewardRecord(trace,"menu",20,p=>p.reward.menu.reverse());
checkRewardRecord(trace,"printed",21,p=>p.reward.cue="");
checkRewardRecord(trace,"growth",71,p=>delete p.reward.start);
checkRewardRecord(trace,"exits",139,p=>p.reward.exits=[]);
checkRewardRecord(trace,"pending",139,p=>p.reward.pending++);
checkRewardRecord(trace,"derived",140,p=>p.reward.cue="");
reportPilot(sunMode,[trace]);
