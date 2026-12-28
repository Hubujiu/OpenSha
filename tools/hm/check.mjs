import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {authorize,certify} from "../../.nsh/hm/engine/kernel.ts";

const root=".nsh/hm/";
const read=file=>JSON.parse(readFileSync(file,"utf8"));
const d=read("docs/tasks/hero-bundles/deliveries/msgs-1124.json");
const names=["versionKey","sourceId","skillId","branchId"];
const lines=e=>d.voice.filter(v=>v.address.kind==="skill" && names.every(k=>v.address[k]===e[k]));
const traces=new Map();
let total=0,count=0;
for(const seed of [1,5,"8-1","8-2"]){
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
    seen.add(e.skillId+"/"+e.branchId);
    const step=t.moves[e.at-1];
    const transfers=step.next.transfers;
    assert.equal(step.next.people[r.owner].general,r.versionKey);
    const hand=3+4*r.owner;
    if(e.skillId==="sk-1146"){
      const prev=t.moves[e.at-2].next,p=prev.people[r.owner];
      assert.ok(prev.flags.includes("hm1146"));
      assert.equal(step.action.actor,r.owner);
      assert.equal(e.target,prev.owner);
      const id=[...p.hand,...p.equipment][step.action.choice];
      if(e.branchId==="loss"){
        assert.equal(id,undefined);
        assert.ok(step.next.people[r.owner].changes.some(x=>x.kind===1 && x.amount===1));
      }else{
        assert.ok(transfers.some(m=>m.id===id && m.dst===1 && [hand,hand+1].includes(m.src)));
        assert.equal(step.next.modes.includes(0),e.branchId==="wine");
      }
    }
    if(e.skillId==="sk-1145")assert.ok(transfers.some(m=>m.src===0 && m.dst===hand));
    if(e.skillId==="sk-1143" && e.branchId==="draw"){
      for(const seat of [r.owner,e.target])assert.ok(transfers.some(m=>m.src===0 && m.dst===3+4*seat));
    }
  }
  if(seed!=="8-2")assert.equal(seen.size,8);
  assert.ok(r.denied>0);
  const saved=[d.trial,...d.additionalTrials].find(x=>x.seats===r.seats && x.seed===r.seed);
  assert.deepEqual(r,saved);
}
const step=(k,n)=>traces.get(k).moves[n-1].next;
assert.deepEqual(step(1,6).modes,[0,5]);
assert.ok(step(1,26).transfers.filter(x=>x.src===0 && x.dst===15).length===2);
assert.ok(step("8-1",9).flags.includes("hmChain"));
assert.ok(step("8-1",10).flags.includes("hmChain"));
assert.deepEqual(step("8-1",11).people[3].edits,[{kind:0,value:162}]);
assert.deepEqual(step(5,207).ticks.slice(0,2),[{kind:4,value:4},{kind:2,value:1}]);
for(const [seed,n,corrupt] of [
  [1,6,e=>e.action.actor=0],
  [1,6,e=>e.next.modes=[]],
  [1,18,e=>e.next.transfers[2].id=999],
  [1,21,e=>e.action.stamp--],
  [1,26,e=>e.next.transfers[0].dst=2],
  [1,39,e=>e.next.transfers[0].dst=3],
  [1,40,e=>e.next.people[3].changes=[]],
  ["8-1",9,e=>e.action.choice=99],
  ["8-1",10,e=>e.next.people[3].edits.push({kind:0,value:162})],
  ["8-1",11,e=>e.next.people[3].edits[0].value=163],
  [5,207,e=>e.next.ticks.splice(1,0,{kind:2,value:0})]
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
console.log(total+" moves, "+count+" public cues, eleven corrupted prefixes rejected");
