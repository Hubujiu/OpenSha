import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const dir=".nsh/xc/";
const read=path=>JSON.parse(readFileSync(path,"utf8"));
const delivery=read("docs/tasks/hero-bundles/deliveries/msgs-2890.json");
const run=read(dir+"0.json"), trace=read(dir+"0.trace.ndjson");
assert.equal(run.versionKey,delivery.versionKey);
assert.equal(run.owner,2);
assert.equal(run.steps,198);
assert.equal(run.result,"主忠");
assert.equal(trace.moves.length,run.steps);
const keys=["versionKey","skillId","sourceId","branchId"];
const matching=e=>delivery.voice.filter(v=>v.address.kind==="skill" && keys.every(k=>e[k]===v.address[k]));
for(const event of run.events){
  const lines=matching(event);
  assert.equal(lines.length,1);
  assert.ok(lines[0].subtitle.trim());
  assert.equal(matching({...event,sourceId:"derived"}).length,0);
  assert.equal(matching({...event,versionKey:"other"}).length,0);
}
const at=n=>trace.moves[n-1];
function witness(n,id,branch,expected){
  assert.ok(run.events.some(e=>e.at===n && e.skillId==="sk-"+id && e.branchId===branch));
  assert.equal(at(n).next.people[2].general,delivery.versionKey);
  assert.deepEqual(at(n).next.transfers.slice(0,expected.length).map(m=>[m.id,m.src,m.dst]),expected);
}
// Exact physical cards and zones from the fixed seed. Private traces stay local.
witness(29,2903,"give",[[147,11,3],[91,11,3],[140,4,11]]);
witness(30,2903,"place",[[140,11,2],[140,2,4],[83,3,11]]);
witness(74,2902,"give",[[111,2,1],[161,4,11]]);
witness(81,2902,"debt",[[30,11,1]]);
witness(96,2902,"return",[[52,2,11]]);
witness(158,2902,"return",[[140,2,11],[140,11,2],[140,2,12]]);
for(const n of [29,74,81,158]){
  const moves=trace.moves.slice(0,n),entry=moves[n-1]=structuredClone(at(n));
  if(n===29)entry.action.actor=(entry.action.actor+1)%4;
  if(n===74)entry.action.stamp--;
  if(n===81)entry.action.choice=999;
  if(n===158)entry.next.transfers[0].id=139;
  const path=dir+"rejected.ndjson";
  writeFileSync(path,JSON.stringify({initial:trace.initial,moves})+"\n");
  const r=spawnSync(dir+"formal/.lake/build/bin/rules",["prefix",path],{encoding:"utf8"});
  assert.notEqual(r.status,0);
  assert.ok((r.stdout+r.stderr).includes("rejected after revision "+(n-1)+","),r.stdout+r.stderr);
}
console.log(run.events.length+" public events matched subtitles, six transfer witnesses, four Lean rejections");
