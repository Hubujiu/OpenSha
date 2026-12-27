import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {authorize} from "../../.nsh/h110/engine/kernel.ts";
import {statusMatches} from "../../.nsh/h110/engine/status.ts";
import {catalog} from "../../.nsh/h110/engine/generated.ts";

export function checkFuhun(trace,events,root){
  const at=n=>trace.moves[n-1].next;
  const seat=2;
  assert.equal(at(28).people[seat].general,"msgs-3256-classic");
  assert.deepEqual(at(28).transfers.slice(-4).map(m=>m.id),[30,11,30,11]);
  assert.notEqual(catalog[30][2]%2,catalog[11][2]%2);
  assert.ok(events.some(e=>e.at===28 && e.skillId==="sk-3257" && e.sourceId==="printed"));
  for(const [id,steps] of [["sk-3258",[35,36]],["sk-3259",[31,33,35,36]]]){
    assert.deepEqual(events.filter(e=>e.skillId===id && e.sourceId==="derived" && e.branchId==="base").map(e=>e.at),steps);
  }
  assert.equal(at(36).usage.attacks,5);
  assert.equal(at(40).people[seat].fuhun,false);
  for(const n of [31,35]){
    const s=structuredClone(at(n-1)),cmd=trace.moves[n-1].action;
    authorize(s,cmd);
    s.people[seat].fuhun=false;
    assert.throws(()=>authorize(s,cmd));
  }
  for(const n of [27,28,29,40]){
    const moves=trace.moves.slice(0,n);
    const last=moves[n-1]=structuredClone(moves[n-1]);
    if(n===29){
      assert.equal(catalog[91][2]%2,0);
      assert.ok(at(28).people[seat].hand.includes(91));
      last.action={...last.action,costs:[91],name:"杀"};
      assert.throws(()=>authorize(at(28),last.action),/card or skill/);
    }else{
      const p=last.next.people[seat];
      p.fuhun=!p.fuhun;
      assert.equal(statusMatches(at(n-1),last.next,at(n-1).receipts),false);
    }
    const file=root+"fuhun-negative.ndjson";
    writeFileSync(file,JSON.stringify({initial:trace.initial,moves})+"\n");
    const r=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",file],{encoding:"utf8"});
    assert.notEqual(r.status,0);
    assert.ok((r.stdout+r.stderr).includes("rejected after revision "+(n-1)+","),r.stdout+r.stderr);
  }
  console.log("Fuhun: four corrupted prefixes rejected by TS and Lean");
}
