import {archivedGift,legacyTranscript} from "./legacy-replay.mjs";
import {checkGiftBallots} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// Check real five-seat games and reject unqualified activation.
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {guoMode,guoDecision} from "../tests/guo-pilot.ts";
import {guo} from "../tests/gift-fixtures.ts";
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
const offer=forged.moves.find(m=>m.next.pilot.tag==="restoreDiscard").next;
assert.ok(offer.pilot.returns.length>1);
offer.pilot.returns.reverse();
run([forged],/invalid pilot continuation/);
const wrongGift=structuredClone(traces[0]);
wrongGift.moves.find(m=>m.next.pilot.tag==="batchGift").next.flags=[];
run([wrongGift],/invalid pilot continuation/);
checkGiftBallots(traces,".nsh/verify",["view","gift","refill","restoreDiscard","followPhysical"]);
const old=archivedGift(traces[0],"fff5c2a0cd39f1c6711266e5d1f86ff37543879512c6f40a592b1c5b2ccb905e");
assert.deepEqual([5,6,11].map(i=>old.moves[i].next.pilot.tag),["guoView","guoGift","guoRefill"]);
assert.deepEqual(old.moves.slice(24,26).map(e=>e.next.pilot.tag),["guoReturn","guoUse"]);
assert(!old.moves.some(e=>e.next.pilot.giftChoice||"giftRefill" in e.next.pilot||"recovery" in e.next.pilot));
run([old]);
for(const [index,change,expected] of [
  [6,p=>p.tag="",/invalid pilot continuation, rejected after revision 6,/],
  [6,p=>p.giftChoice=traces[0].moves[6].next.pilot.giftChoice,/unexpected active menu/],
  [65,p=>p.giftRefill=true,/ambiguous replay evidence/],
  [25,p=>p.recovery=traces[0].moves[25].next.pilot.recovery,/ambiguous replay evidence/],
  [24,p=>p.returns.reverse(),/invalid pilot continuation, rejected after revision 24,/],
]){
  const mixed=structuredClone(old);
  change(mixed.moves[index].next.pilot);
  run([mixed],expected);
}
for(const [index,change] of [
  [5,p=>delete p.giftChoice],
  [6,p=>p.giftChoice.shown.pop()],
  [7,p=>p.giftChoice.other++],
  [8,p=>p.giftChoice.paid.reverse()],
  [8,p=>p.giftChoice.menu[1][0]++],
  [11,p=>p.giftChoice.paid.pop()],
  [12,p=>delete p.giftRefill],
  [65,p=>p.giftRefill=false],
]){
  const changed=structuredClone(traces[0]),{action,next}=changed.moves[index];
  const s=changed.moves[index-1].next;
  certify(s,next,action);
  change(next.pilot);
  assert.throws(()=>certify(s,next,action),/Gift action, price, recipient or refill/);
  assert.throws(()=>legacyTranscript(changed),/cannot restore an unbound active gift/);
  run([changed],new RegExp("invalid pilot continuation, rejected after revision "+index+","));
}
for(const [index,change] of [
  [19,p=>delete p.recovery],
  [20,p=>p.recovery.possible.reverse()],
  [22,p=>p.recovery.required.pop()],
  [24,p=>p.returns.reverse()],
  [25,p=>p.recovery.menu[0][0]++],
  [26,p=>p.recovery.played=[]],
  [59,p=>p.recovery.menu.reverse()],
  [60,p=>p.recovery.played[1]=3],
]){
  const changed=structuredClone(traces[0]),{action,next}=changed.moves[index];
  const s=changed.moves[index-1].next;
  certify(s,next,action);
  change(next.pilot);
  assert.throws(()=>certify(s,next,action),/discard return, physical use or target/);
  assert.throws(()=>legacyTranscript(changed),/cannot restore unbound discard or usage evidence/);
  run([changed],new RegExp("invalid pilot continuation, rejected after revision "+index+","));
}
run(traces);
reportPilot(guoMode,traces);
