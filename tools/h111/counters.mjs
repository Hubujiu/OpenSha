// Replay the real prefix, then mutate only its last move. A failed verifier
// invocation or a parser error is not proof of a ledger rejection.
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import {certify} from "../../.nsh/h111/engine/kernel.ts";
const root=".nsh/h111/",file=root+"counters.ndjson";
const trace=JSON.parse(readFileSync(root+"msgs-2590-classic.trace.ndjson","utf8"));
const at=trace.moves.findIndex(m=>m.next.transfers.some(t=>t.dst>=43));
assert.ok(at>0);
trace.moves.length=at+1;
const before=trace.moves[at-1].next;
for(const variant of ["valid","duplicate","wrong owner"]){
  const sample=structuredClone(trace),{action,next}=sample.moves.at(-1);
  const row=next.transfers.find(t=>t.dst>=43);
  if(variant==="duplicate")next.transfers.push({...row});
  if(variant==="wrong owner"){
    const old=row.dst-43;
    const seat=next.people.findIndex((p,i)=>i!==old && p.life===0 && i!==(row.src-3)/4);
    assert.ok(seat>=0);
    next.people[old].counters=next.people[old].counters.filter(id=>id!==row.id);
    next.people[seat].counters.push(row.id);
    row.dst=43+seat;
  }
  if(variant==="valid")certify(before,next,action);
  else assert.throws(()=>certify(before,next,action),/rejected move/);
  writeFileSync(file,JSON.stringify(sample)+"\n");
  const r=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",file],{encoding:"utf8"});
  unlinkSync(file);
  if(variant==="valid")assert.equal(r.status,0,r.stderr);
  else {
    assert.equal(r.status,1);
    assert.ok((r.stderr+r.stdout).includes("rejected after revision "+before.revision),r.stderr);
  }
  console.log(variant,"TS and Lean",variant==="valid"?"accepted":"rejected");
}
