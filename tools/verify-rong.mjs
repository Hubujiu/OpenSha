import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// Both ballots are private until the answer. Replay their actor switches,
// branch and blind exchange through the independent transcript checker.
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {rongMode,rongDecision} from "../tests/rong-pilot.ts";
import {zhangNi} from "../engine/abilities/rong-binding.ts";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));

const seen=new Set();
function match(seed,order){
  let m=newMatch(rongMode,seed);
  const trace={initial:project(m.state),moves:[]};
  const record=trackPilot(trace,rongMode,seed,order);
  while(m.state.prompt && trace.moves.length<5000){
    const a=rongDecision(m.state,order),seq=m.state.sequence;
    m=submit(m,a);
    record(m,seq);
    checkState(m.state);
    for(const e of m.state.events){
      if(e.seq<=seq || e.type!=="skill" || !e.origin)continue;
      assert.equal(e.origin.versionKey,zhangNi);
      seen.add(e.origin.skillId==="sk-13241"?a.type:e.origin.branchId);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(rongMode,encode(m)).state,m.state);
  return trace;
}
function run(traces,negative=false){
  const path=".nsh/verify/rong.trace.ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/invalid sealed order or reply|rejected after revision/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
const traces=[[1,0],[1,2],[1,3],[0,3],[2,1],[40,0]].map(pair=>match(...pair));
assert.deepEqual(seen,new Set(["strike","exchange","tribute","skip","wound","play","respond"]));
for(const [index,alter] of [
  [0,t=>t.moves[7].action.choice=1],
  [0,t=>t.moves[8].action.choice=1],
  [1,t=>t.moves[9].next.rongTarget=0],
  [4,t=>t.moves[99].action.name=""],
  [5,t=>t.moves[137].action.name=""],
]){
  const copy=structuredClone(traces[index]);
  alter(copy);
  run([copy],true);
}
run(traces);
reportPilot(rongMode,traces);
