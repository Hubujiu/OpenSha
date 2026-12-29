import {legacyTranscript} from "./legacy-replay.mjs";
import {createHash} from "node:crypto";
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
// These two policies were replayed at db818818. Pin command order,
// historical prices, card routes, hands and equipment independently of
// newer evidence columns.
function histories(trace,seed){
  const old=legacyTranscript(trace);
  const rows=old.moves.map(({action,next})=>[action,next.pilot.yizan,next.pilot.longyuan,
    next.transfers,next.people.map(p=>[p.hp,p.hand,p.equipment])]);
  assert.equal(createHash("sha256").update(JSON.stringify(rows)+"\n").digest("hex"),
    seed===1?"13d2a87623f11b1719b9eb534649820021ee9d5216ae7594e732ee9eae5652e9":
      "9dbed7c145974a751d925bdf946b86cfcd2d72ae35cf2b17c2304e584287cbbb");
  const prior=structuredClone(trace),frames=x=>[x.initial,...x.moves.map(e=>e.next)];
  const published=frames(old);
  for(const [i,f] of frames(prior).entries()){
    const p=published[i].pilot;
    assert.equal("paymentTracks" in p,false);
    assert.equal(f.evidenceVersion,1);
    delete f.phaseWindow;
    f.keji=published[i].keji;
    delete f.pilot.paymentTracks;
    Object.assign(f.pilot,{yizan:p.yizan,longyuan:p.longyuan});
  }
  run(old);run(prior);
  if(seed!==1)return;
  for(const copy of [old,prior]){
    const mixed=structuredClone(copy);
    delete mixed.moves[6].next.pilot.longyuan;
    run(mixed,/missing or mixed historical payment fields/);
    const altered=structuredClone(copy);
    altered.moves[6].next.pilot.yizan=1;
    run(altered,/invalid pilot continuation, rejected after revision 6,/);
    const duplicated=structuredClone(copy);
    duplicated.moves[6].next.pilot.paymentTracks=[];
    run(duplicated,/mixed historical payment fields|ambiguous replay evidence/);
  }
  const changed=structuredClone(trace);
  delete changed.moves[6].next.pilot.paymentTracks;
  assert.throws(()=>checkFrame(changed.moves[6].next),/missing or unsupported replay evidence/);
  run(changed,/missing replay evidence paymentTracks/);
  changed.moves[6].next=prior.moves[6].next;
  assert.throws(()=>checkFrame(changed.moves[6].next),/missing or unsupported replay evidence/);
  run(changed,/mixed payment fields in a versioned frame/);
  const interrupted=structuredClone(prior);
  interrupted.moves[6].next=trace.moves[6].next;
  run(interrupted,/missing or mixed historical payment fields/);
}
function forged(track,index,edit){
  const changed=structuredClone(track),s=changed.moves[index-1].next,{action,next}=changed.moves[index];
  certify(s,next,action);
  edit(next.pilot.paymentTracks);
  assert.throws(()=>certify(s,next,action),/Tagged payment progression/);
  assert.throws(()=>legacyTranscript(changed),/cannot restore unbound payment history/);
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
  histories(trace,seed);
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
