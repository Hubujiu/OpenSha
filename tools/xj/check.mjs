// Run after run.mjs seeds 0..6 (four seats) and seed 1 (eight seats).
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {authorize,certify} from "../../.nsh/xj/engine/kernel.ts";
import {catalog} from "../../.nsh/xj/engine/generated.ts";
const root=".nsh/xj/";
const read=file=>JSON.parse(readFileSync(file,"utf8"));
const d=read("docs/tasks/hero-bundles/deliveries/msgs-2584.json");
const names=["versionKey","sourceId","skillId","branchId"];
const lines=e=>d.voice.filter(v=>v.address.kind==="skill" && names.every(k=>v.address[k]===e[k]));
const traces=new Map();
let total=0,count=0;
for(const seed of [0,1,2,3,4,5,6,"8-1"]){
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
    if(e.branchId==="grant"){
      const [rng,...targets]=before.ejian;
      const pool=[...before.draw,...before.discard].filter(i=>catalog[i][2]===0);
      const roll=Number((1664525n*BigInt(rng)+1013904223n)%4294967296n);
      assert.equal(transfers[0].id,pool[Math.floor(roll*pool.length/4294967296)]);
      assert.equal(transfers[0].dst,3+4*targets[step.action.choice]);
    }
    if(e.branchId==="use"){
      assert.equal(transfers[0].id,before.boming[step.action.choice]);
      assert.equal(transfers[0].src,3+4*r.owner);
      assert.equal(transfers[0].dst,2);
    }
  }
  if(seed===1 || seed==="8-1")assert.deepEqual([...seen].sort(),["draw","grant","loss","reveal","use"]);
}
const step=(s,n)=>traces.get(s).moves[n-1].next;
assert.equal(step(6,109).transfers[0].src,1);
assert.equal(step(1,36).transfers[0].src,0);
assert.equal(step(1,38).transfers[0].id,step(1,36).transfers[0].id);
assert.deepEqual(step(1,38).people[2].changes,[{kind:1,amount:1}]);
assert.ok(step(1,38).transfers.some(m=>m.src===0 && m.dst===3));
assert.equal(step(6,63).transfers.filter(m=>m.src===0).length,2);
assert.deepEqual(step(6,51).modes,[0,5]);
for(const [seed,n,corrupt] of [
  [1,11,e=>e.action.actor=1],
  [1,18,e=>e.action.stamp--],
  [1,19,e=>e.next.transfers[0].id=999],
  [1,36,e=>e.next.transfers[0].dst=3],
  [1,38,e=>e.next.people[2].changes=[]],
  [6,51,e=>e.next.modes=[]],
  [6,109,e=>e.next.transfers[0].src=0]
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
