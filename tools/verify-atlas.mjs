import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// Project only real identity commands. Verify rank, payment and a legal
// alternative choice that would give a different settlement.
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,legalActions} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {atlasMode,atlasDecision} from "../tests/atlas-pilot.ts";
import {peiXiu,grantKey} from "../tests/set-trials.ts";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));

function match(seed,cancel=false){
  let m=newMatch(atlasMode,seed);
  const trace={initial:project(m.state),moves:[]};
  const record=trackPilot(trace,atlasMode,seed);
  const seen=new Set();
  while(m.state.prompt && trace.moves.length<5000){
    const stop=cancel && m.state.revision===19;
    const a=stop?legalActions(m.state).at(-1):atlasDecision(m.state),seq=m.state.sequence;
    m=submit(m,a);
    record(m,seq);
    checkState(m.state);
    for(const e of m.state.events){
      if(e.seq<=seq || e.type!=="skill" || !e.origin)continue;
      assert.equal(e.origin.versionKey,peiXiu.versionKey);
      seen.add(e.origin.skillId+"/"+e.origin.branchId);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
    if(stop)return trace;
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(atlasMode,encode(m)).state,m.state);
  if(seed===2)assert.deepEqual(seen,new Set(["sk-4368/base","sk-4369/both","sk-4369/divisor","sk-4369/multiple"]));
  return trace;
}
const path=".nsh/verify/atlas.trace.ndjson";
function run(traces,negative=false,verb="verify"){
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[verb,path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/invalid ordered selection, rank history or repayment|rejected after revision/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
run([match(1,true)],false,"prefix");
const traces=[2,1,116,0,18].map(seed=>match(seed));
const trace=traces[0];
const pay=trace.moves.findIndex(e=>e.action.name===grantKey);
assert.ok(pay>0);
for(const alter of [
  t=>t.moves[pay-1].next.atlasRank=7,
  t=>t.moves[pay+1].action.choice=2,
  t=>t.moves[pay].action.name=grantKey+"-wrong",
  t=>t.moves[pay+3].next.atlasWine=1,
]){
  const copy=structuredClone(trace);
  alter(copy);
  run([copy],true);
}
run(traces);
reportPilot(atlasMode,traces);
