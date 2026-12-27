import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {windowDecision,commandMode,loyaltyMode,raidMode} from "../tests/window-pilot.ts";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
function match(mode,seed,policy){
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]};
  while(m.state.prompt && trace.moves.length<5000){
    const a=windowDecision(m.state,policy);
    m=submit(m,a);
    checkState(m.state);
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  return trace;
}
function run(traces,negative=false){
  const path=".nsh/verify/windows.trace.ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/invalid pilot continuation|rejected after revision/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
function verify(mode,seeds,changes){
  const traces=seeds.map(([seed,p])=>match(mode,seed,p));
  for(const [i,alter] of changes){
    const copy=structuredClone(traces[i]);
    alter(copy.moves);
    run([copy],true);
  }
  run(traces);
}
verify(commandMode,[[1,0],[1,1],[0,0],[6,1]],[
  [0,m=>m[6].action.choice=1],
  [0,m=>m[20].action.choice=0],
  [0,m=>m[49].action.choice=1],
  [1,m=>m[50].next.pilot.blocked=false],
  [0,m=>m[6].next.pilot.spent=false],
]);
verify(loyaltyMode,[[1,0],[1,2],[6,1],[2,0]],[
  [0,m=>m[8].action.choice=1],
  [0,m=>m[7].next.pilot.dodges=[62]],
  [1,m=>m[8].action.choice=3],
  [2,m=>m[18].next.pilot.extra=4],
  [2,m=>m[19].next.pilot.boost=true],
  [3,m=>m[8].next.pilot.banned=[]],
]);
verify(raidMode,[[1,0],[1,1],[0,2],[10,3]],[
  [0,m=>m[5].action.choice=1],
  [0,m=>m[6].next.pilot.range=3],
  [0,m=>m[8].next.pilot.candidates=[0]],
  [1,m=>m[9].action.choice=1],
  [1,m=>m[11].next.pilot.hit=3],
  [1,m=>m[12].next.pilot.settled=false],
  [2,m=>m[46].next.pilot.hit=1],
  [3,m=>m[57].next.pilot.candidates=[67]],
]);
