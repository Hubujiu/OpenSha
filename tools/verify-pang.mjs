// Check real five-seat games and reject unqualified activation.
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pangMode,pangDecision} from "../tests/pang-pilot.ts";
import {pang} from "../engine/abilities/msgs-2200.ts";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));

const seen=new Set();
function match(seed){
  let m=newMatch(pangMode,seed);
  const trace={initial:project(m.state),moves:[]};
  while(m.state.prompt && trace.moves.length<5000){
    const a=pangDecision(m.state),seq=m.state.sequence;
    m=submit(m,a);
    checkState(m.state);
    for(const e of m.state.events){
      if(e.seq<=seq || e.type!=="skill" || !e.origin)continue;
      assert.equal(e.origin.versionKey,pang);
      seen.add(e.origin.branchId);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(pangMode,encode(m)).state,m.state);
  return trace;
}
function run(traces,negative=false){
  const path=".nsh/verify/pang.trace.ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/invalid sealed order or reply|rejected after revision/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
const traces=[0,1].map(match);
assert.deepEqual(seen,new Set(["slash","higher","duel"]));
const copy=structuredClone(traces[1]);
copy.moves[5].action.name="决死";
run([copy],true);
run(traces);
