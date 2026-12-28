import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,trySubmit,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {brothersMode as mode,brothersDecision as decide} from "../tests/yizan-pilot.ts";

mkdirSync(".nsh/verify",{recursive:true});
function run(trace,reject){
  const path=".nsh/verify/yizan-"+(reject?"negative":"game")+".ndjson";
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  if(reject)assert.match(r.stderr,reject);
  console.log((r.stderr+r.stdout).trim());
}
const proofs=[];
for(const seed of [1,9]){
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]},observe=trackPilot(trace,mode,seed);
  const paid=[];
  while(m.state.prompt && m.state.revision<3000){
    const g=m.state,a=decide(g);
    if(a.via){
      const saved=encode(m);
      assert.equal(trySubmit(m,{...a,at:a.at-1}).accepted,false);
      assert.equal(encode(m),saved);
      paid.push([a.at,a.as,a.type,a.materials.length]);
    }
    m=submit(m,a);
    checkState(m.state);
    observe(m,g.sequence);
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  assert.equal(m.state.conversion.uses,paid.length);
  assert.equal(m.state.conversion.awake,seed===1);
  if(seed===1){
    assert.deepEqual(paid.map(x=>x[3]),[2,2,2,1]);
    const early=structuredClone(trace);
    early.moves[6].next.pilot.longyuan=true;
    run(early,/invalid pilot continuation/);
    const erased=structuredClone(trace);
    erased.moves[6].next.pilot.yizan=1;
    run(erased,/invalid pilot continuation/);
  }else assert.ok(paid.some(x=>x[2]==="respond" && x[1]==="闪"));
  const wrong=structuredClone(trace);
  wrong.moves[paid[0][0]].action.choice=0;
  run(wrong,/rejected after revision/);
  run(trace);
  proofs.push(trace);
}
reportPilot(mode,proofs);
