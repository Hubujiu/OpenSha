import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {authorize,certify} from "../../.nsh/zy/engine/kernel.ts";

const root=".nsh/zy/";
const read=file=>JSON.parse(readFileSync(file,"utf8"));
const d=read("docs/tasks/hero-bundles/deliveries/msgs-3683.json");
const names=["versionKey","sourceId","skillId","branchId"];
const lines=e=>d.voice.filter(v=>v.address.kind==="skill" && names.every(k=>v.address[k]===e[k]));
const traces=new Map();
let total=0,count=0;
for(const seed of [0,1,"8-0","8-3"]){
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
    const step=t.moves[e.at-1];
    const transfers=step.next.transfers;
    assert.equal(step.next.people[r.owner].general,r.versionKey);
    const hand=3+4*r.owner,other=3+4*e.target;
    const hp=step.next.people[r.owner].changes;
    if(e.branchId==="give")assert.ok(transfers.some(m=>[other,other+1].includes(m.src) && m.dst===hand));
    if(e.branchId==="cancel")assert.ok(!transfers.some(m=>m.src===other && m.dst===hand));
    if(["give","cancel"].includes(e.branchId))assert.equal(step.action.actor,e.target);
    if(e.branchId==="compare"){
      assert.equal(step.action.actor,r.owner);
      const first=t.moves[e.at],second=t.moves[e.at+1];
      assert.equal(first.action.actor,r.owner);
      assert.deepEqual(first.next.transfers,[]);
      assert.equal(second.action.actor,e.target);
      assert.deepEqual(second.next.transfers.slice(0,2).map(m=>[m.src,m.dst]),[[hand,1],[other,1]]);
    }
    if(e.branchId==="loss")assert.deepEqual(hp[0],{kind:1,amount:1});
    if(["move","both"].includes(e.branchId))assert.ok(transfers.some(m=>[other+1,other+2].includes(m.src) && m.dst===m.src-other+hand));
    if(["heal","both"].includes(e.branchId))assert.deepEqual(hp[0],{kind:2,amount:1});
  }
  if(seed===1 || seed==="8-3")assert.deepEqual([...seen].sort(),["both","cancel","compare","heal","loss","move"]);
  else assert.ok(seen.has("give"));
  const saved=[d.trial,...d.additionalTrials].find(x=>x.seats===r.seats && x.seed===r.seed);
  assert.deepEqual(r,saved);
}
for(const [seed,n,corrupt] of [
  [0,12,e=>e.next.transfers[0].dst=3],
  [1,31,e=>e.action.choice=99],
  [1,33,e=>e.action.actor=0],
  [1,34,e=>e.action.stamp--],
  [1,35,e=>e.next.transfers[1].id=999],
  [1,36,e=>e.next.transfers[0].dst=3],
  [1,67,e=>e.next.people[3].changes=[]],
  [1,91,e=>e.next.people[3].changes=[]],
  [1,128,e=>e.next.transfers[0].src=3]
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
console.log(total+" moves, "+count+" public cues, nine corrupted prefixes rejected");
