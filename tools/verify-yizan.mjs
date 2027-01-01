import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,trySubmit,restore,checkState} from "../engine/index.ts";
import {command,project,certify,checkFrame} from "../engine/kernel.ts";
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
function checkPaymentEvidence(trace,seed){
  if(seed!==1)return;
  for(const [edit,reason] of [
    [p=>delete p.paymentTracks,/missing replay evidence paymentTracks/],
    [p=>p.yizan=1,/unsupported replay fields/],
    [p=>p.longyuan=true,/unsupported replay fields/],
  ]){
    const changed=structuredClone(trace);
    const frame=changed.moves[6].next;
    edit(frame.pilot);
    assert.throws(()=>checkFrame(frame),/missing or unsupported replay evidence/);
    run(changed,reason);
  }
}
function forged(track,index,edit){
  const changed=structuredClone(track),s=changed.moves[index-1].next,{action,next}=changed.moves[index];
  certify(s,next,action);
  edit(next.pilot.paymentTracks);
  assert.throws(()=>certify(s,next,action),/Tagged payment progression/);
  run(changed,new RegExp("invalid pilot continuation, rejected after revision "+index+","));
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
  assert.deepEqual(m.state.paymentTracks,[{program:1400003,owner:0,uses:paid.length,
    discount:seed===1?1400004:0}]);
  checkPaymentEvidence(trace,seed);
  if(seed===9){
    const noDebt=trace.moves.filter(({next:s})=>{
      const actor=s.people[s.actor];
      return s.phaseWindow.request.length && actor.hand.length<=actor.hp;
    });
    assert.deepEqual(noDebt.map(({next})=>next.revision-1),[81,99,131,193,204,213]);
  }
  if(seed===1){
    assert.deepEqual(paid.map(x=>x[3]),[2,2,2,1]);
    forged(trace,6,rows=>rows[0].discount=1400004);
    forged(trace,6,rows=>rows[0].uses=1);
    forged(trace,6,rows=>rows[0].owner=1);
    forged(trace,6,rows=>rows[0].program++);
    forged(trace,6,rows=>rows.push({...rows[0]}));
    forged(trace,37,rows=>rows[0].discount=1400004);
    forged(trace,70,rows=>rows[0].discount=0);
    forged(trace,70,rows=>rows[0].discount++);
    forged(trace,70,rows=>rows.length=0);
  }else assert.ok(paid.some(x=>x[2]==="respond" && x[1]==="闪"));
  const wrong=structuredClone(trace);
  wrong.moves[paid[0][0]].action.choice=0;
  run(wrong,/rejected after revision/);
  run(trace);
  proofs.push(trace);
}
reportPilot(mode,proofs);
