// Reuse the first real recovery prefix. Malformed logs or invocations
// failing for another reason cannot satisfy the negative assertions.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {certify} from "../../.nsh/h109-jieyu/engine/kernel.ts";
import {catalog} from "../../.nsh/h109-jieyu/engine/generated.ts";
const dir=".nsh/h109-jieyu/",stem=dir+"msgs-13582-classic",tmp=dir+"prefix.ndjson";
const data=readFileSync(stem+".trace.ndjson");
const trace=JSON.parse(data),record=JSON.parse(readFileSync(stem+".json","utf8"));
assert.equal(createHash("sha256").update(data).digest("hex"),record.traceSha256);
const groups=trace.moves.filter(m=>m.next.jieyu.length);
assert.deepEqual(groups.map(({next})=>[next.revision,next.jieyu[2],
  next.transfers.filter(m=>m.src===1 && m.dst===3+4*record.owner).length]),
  [[32,0,3],[50,0,3],[72,2,1],[97,2,1],[115,1,2]]);
assert.deepEqual(record.events.filter(e=>e.skillId==="sk-13618").map(e=>e.at),
  groups.map(m=>m.next.revision));
trace.moves.length=groups[0].next.revision;
const prior=trace.moves.at(-2).next;
function alternate(t,name){
  const id=prior.discard.find(i=>catalog[i][0]===name && !t.transfers.some(m=>m.id===i));
  assert.notEqual(id,undefined);
  t.transfers[t.jieyu[1]+1].id=id;
}
const cases={
  control:null,
  missing:t=>{t.jieyu=[]},
  seat:t=>{t.jieyu[0]=0},
  phase:t=>{t.jieyu[3]--},
  count:t=>{t.jieyu[2]=1},
  duplicate:t=>{t.transfers[1].id=t.transfers[0].id},
  sameName:t=>alternate(t,"闪"),
  trick:t=>alternate(t,"铁索连环")
};
for(const [label,tamper] of Object.entries(cases)){
  const sample=structuredClone(trace),{action,next}=sample.moves.at(-1);
  if(tamper){
    tamper(next);
    assert.throws(()=>certify(prior,next,action),/rejected (missing recovery|recovery)/);
  }else certify(prior,next,action);
  writeFileSync(tmp,JSON.stringify(sample)+"\n");
  const r=spawnSync(dir+"formal/.lake/build/bin/rules",["prefix",tmp],{encoding:"utf8"});
  unlinkSync(tmp);
  assert.equal(r.status,tamper?1:0,r.stderr);
  if(tamper)assert.ok((r.stdout+r.stderr).includes("rejected after revision "+prior.revision),r.stderr);
  console.log(label,tamper?"TS + Lean rejected":"TS + Lean accepted");
}
const delivery=JSON.parse(readFileSync("docs/tasks/hero-bundles/deliveries/msgs-13582.json","utf8"));
assert.deepEqual(delivery.supplementalTrial,record);
for(const skill of delivery.skills){
  assert.ok(skill.supplementalIdentityEvent);
  const fired=record.events.filter(e=>e.skillId===skill.skillId);
  assert.ok(fired.length);
  for(const {versionKey,skillId,sourceId,branchId} of fired)
    assert.deepEqual(delivery.voice.find(v=>v.address.skillId===skillId).address,
      {versionKey,skillId,sourceId,branchId,kind:"skill"});
}
