import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {statusMatches} from "../../.nsh/h110/engine/status.ts";

// Seed 0, four-seat identity. Both sides must reject a corrupted prefix
// at the edited transition, not at an earlier unrelated command.
export function checkFuli(trace,events,root){
  const seat=2,at=n=>trace.moves[n-1].next.people[seat];
  assert.equal(trace.moves.length,329);
  assert.deepEqual(events.filter(e=>e.skillId==="sk-2753").map(e=>[e.at,e.sourceId]),[[297,"printed"]]);
  assert.equal(at(296).fuliSpent,false);
  assert.equal(at(296).hp,1);
  assert.equal(at(297).hp,2);
  assert.equal(trace.moves[296].next.people[3].hp,3);
  assert.equal(at(297).status.faceDown,true);
  assert.equal(at(298).status.faceDown,false);
  assert.equal(at(328).life,1);
  assert.equal(at(329).life,2);
  for(let n=297;n<=329;n++)assert.equal(at(n).fuliSpent,true);
  for(const [n,mutate] of [
    [297,p=>p.edits=[]],
    [297,p=>p.edits[0].value=4777],
    [297,p=>p.status.faceDown=false],
    [297,p=>p.fuliSpent=false],
    [297,p=>{p.hp=3;p.changes[1].amount=3}],
    [298,p=>p.fuliSpent=false],
    [328,p=>{p.hp=2;p.life=0;p.changes.push({kind:2,amount:2});
      p.status.faceDown=true;p.edits=[{kind:5,value:2753}]}]
  ]){
    const moves=trace.moves.slice(0,n);
    const before=moves[n-2].next;
    moves[n-1]=structuredClone(moves[n-1]);
    const next=moves[n-1].next;
    mutate(next.people[seat]);
    assert.equal(statusMatches(before,next,before.receipts),false);
    const file=root+"fuli-negative.ndjson";
    writeFileSync(file,JSON.stringify({initial:trace.initial,moves})+"\n");
    const r=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",file],{encoding:"utf8"});
    assert.notEqual(r.status,0);
    assert.ok((r.stdout+r.stderr).includes("rejected after revision "+(n-1)+","),r.stdout+r.stderr);
  }
  console.log("Fuli: 7 corrupt prefixes rejected by TS and Lean");
}
