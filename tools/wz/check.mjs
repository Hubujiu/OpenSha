import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {authorize,certify} from "../../.nsh/wz/engine/kernel.ts";

const root=".nsh/wz/";
const read=file=>JSON.parse(readFileSync(file,"utf8"));
const d=read("docs/tasks/hero-bundles/deliveries/msgs-570.json");
const names=["versionKey","sourceId","skillId","branchId"];
const lines=e=>d.voice.filter(v=>v.address.kind==="skill" && names.every(k=>v.address[k]===e[k]));
const traces=new Map();
let total=0,count=0;
for(const seed of [0,1,2,3,"8-0","8-1","8-2"]){
  const file=root+seed+".trace.ndjson";
  const r=read(root+seed+".json"),t=read(file);
  traces.set(seed,t);
  assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex"),r.traceSha256);
  assert.equal(r.steps,t.moves.length);
  assert.ok(t.moves.at(-1).next.result);
  total+=r.steps;
  count+=r.events.length;
  const seen=new Set();
  for(const e of r.events){
    assert.equal(lines(e).length,1);
    assert.ok(lines(e)[0].subtitle.trim());
    assert.equal(lines({...e,sourceId:"borrowed"}).length,0);
    assert.equal(lines({...e,versionKey:"other"}).length,0);
    seen.add(e.branchId);
    const step=t.moves[e.at-1],before=t.moves[e.at-2].next;
    const transfers=step.next.transfers;
    assert.equal(step.next.people[r.owner].general,r.versionKey);
    const hand=3+4*e.target;
    if(e.branchId==="discard"){
      assert.equal(step.action.actor,e.target);
      assert.ok(transfers.some(m=>[hand,hand+1].includes(m.src) && m.dst===1));
    }else if(e.branchId==="draw"){
      const n=r.events.filter(x=>x.at===e.at && x.target===e.target && x.branchId==="draw").length;
      assert.ok(transfers.filter(m=>m.src===0 && m.dst===hand).length>=n);
    }else{
      assert.notEqual(r.owner,e.target);
      assert.equal(step.action.actor,r.owner);
      assert.equal(before.people[e.target].general,step.next.people[e.target].general);
    }
  }
  if([0,1,2,"8-0","8-2"].includes(seed))assert.deepEqual([...seen].sort(),["discard","draw","mark","replace"]);
  const saved=[d.trial,...d.additionalTrials].find(x=>x.seats===r.seats && x.seed===r.seed);
  assert.deepEqual(r,saved);
}
const step=(s,n)=>traces.get(s).moves[n-1].next;
assert.deepEqual(step(0,43).people[1].changes,[{kind:0,amount:3}]);
assert.equal(step(0,43).transfers.filter(m=>m.src===0 && m.dst===11).length,3);
for(const n of [176,177])assert.equal(step("8-1",n).transfers[0].src,7);
for(const [seed,n,corrupt] of [
  [0,5,e=>e.action.actor=1],
  [0,5,e=>e.action.choice=3],
  [0,38,e=>e.next.transfers[0].dst=3],
  [0,43,e=>e.next.transfers[1].id=999],
  [0,101,e=>e.action.choice=99],
  ["8-1",176,e=>e.action.stamp--],
  ["8-1",177,e=>e.next.transfers[0].src=3]
]){
  const {initial,moves}=traces.get(seed);
  const prefix=moves.slice(0,n),bad=prefix[n-1]=structuredClone(prefix[n-1]);
  corrupt(bad);
  assert.throws(()=>{authorize(prefix[n-2].next,bad.action);certify(prefix[n-2].next,bad.next,bad.action)},/Identity kernel rejected/);
  const path=root+"rejected.ndjson";
  writeFileSync(path,JSON.stringify({initial,moves:prefix})+"\n");
  const r=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",path],{encoding:"utf8"});
  assert.notEqual(r.status,0);
  assert.ok((r.stdout+r.stderr).includes("rejected after revision "+(n-1)+","),r.stdout+r.stderr);
}
console.log(total+" moves, "+count+" public cues, seven corrupted prefixes rejected");
