import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// Check real five-seat games and reject unqualified activation.
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {guoMode,guoDecision} from "../tests/guo-pilot.ts";
import {guo} from "../engine/abilities/guo-binding.ts";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));

mkdirSync(".nsh/verify",{recursive:true});
const seen=new Set();
function match(seed){
  let m=newMatch(guoMode,seed);
  const trace={initial:project(m.state),moves:[]};
  const record=trackPilot(trace,guoMode,seed);
  while(m.state.prompt && trace.moves.length<5000){
    const a=guoDecision(m.state),seq=m.state.sequence;
    m=submit(m,a);
    record(m,seq);
    checkState(m.state);
    for(const e of m.state.events){
      if(e.seq<=seq || e.type!=="skill" || !e.origin)continue;
      assert.equal(e.origin.versionKey,guo);
      seen.add(e.origin.branchId);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(guoMode,encode(m)).state,m.state);
  console.log(seed,m.state.result,trace.moves.length,seen);return trace;
}
function run(traces,negative=null){
  const path=".nsh/verify/guo.trace.ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,negative);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
const traces=[1].map(match);
assert.deepEqual(seen,new Set(["view","return"]));
const copy=structuredClone(traces[0]);
copy.moves.find(m=>m.action.name.includes("17496")).action.name="裨阙";
run([copy],/rejected after revision 5, actor 0, action 1/);
const forged=structuredClone(traces[0]);
const offer=forged.moves.find(m=>m.next.pilot.tag==="guoReturn").next;
assert.ok(offer.pilot.returns.length>1);
offer.pilot.returns.reverse();
run([forged],/invalid pilot continuation/);
const wrongGift=structuredClone(traces[0]);
wrongGift.moves.find(m=>m.next.pilot.tag==="guoGift").next.flags=[];
run([wrongGift],/invalid pilot continuation/);
run(traces);
reportPilot(guoMode,traces);
