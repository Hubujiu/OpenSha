// Use the first verified gain prefix, not fabricated match state.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {certify} from "../../.nsh/h112/engine/kernel.ts";
const root=".nsh/h112/",file=root+"gains.ndjson";
const trace=JSON.parse(readFileSync(root+"msgs-2977-classic.trace.ndjson","utf8"));
const at=trace.moves.findIndex(m=>m.next.gains.length);
assert.ok(at>0);
trace.moves.length=at+1;
const prior=trace.moves[at-1].next;
for(const variant of ["valid","omitted","duplicate"]){
  const sample=structuredClone(trace),{action,next}=sample.moves.at(-1);
  if(variant==="omitted")next.gains.pop();
  if(variant==="duplicate")next.gains.push(next.gains[0]);
  if(variant==="valid")certify(prior,next,action);
  else assert.throws(()=>certify(prior,next,action),/rejected turn gains/);
  writeFileSync(file,JSON.stringify(sample)+"\n");
  const r=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",file],{encoding:"utf8"});
  unlinkSync(file);
  if(variant==="valid")assert.equal(r.status,0,r.stderr);
  else {
    assert.equal(r.status,1);
    assert.match(r.stderr+r.stdout,/invalid turn gains/);
  }
  console.log(variant,"TS and Lean",variant==="valid"?"accepted":"rejected");
}
