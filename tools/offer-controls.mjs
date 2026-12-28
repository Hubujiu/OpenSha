import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {certify} from "../engine/kernel.ts";

// Keep the entire authenticated prefix and the original ledger. Substitute
// another legal local index, so checking only bounds cannot reject the trace.
export function checkOfferChoices(trace,label,probes){
  for(const [revision,stage] of probes){
    const altered=structuredClone({initial:trace.initial,moves:trace.moves.slice(0,revision+1)});
    const before=altered.moves[revision-1].next;
    const {action,next}=altered.moves[revision];
    assert.equal(before.pilot.offer.stage,stage);
    assert(before.count>1);assert.equal(action.kind,0);
    assert.doesNotThrow(()=>certify(before,next,action));
    action.choice=(action.choice+1)%before.count;
    assert.throws(()=>certify(before,next,action),/Paid selection, response and settlement authority/);
    const path=".nsh/verify/offer-"+label+"-"+revision+".ndjson";
    writeFileSync(path,JSON.stringify(altered)+"\n");
    const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["prefix",path],{encoding:"utf8"});
    if(r.error)throw r.error;
    assert.equal(r.status,1,r.stderr);
    assert.match(r.stderr,/invalid paid selection, response or settlement/);
  }
  console.log("Rejected "+probes.length+" in-range "+label+" substitutions in TS and Lean.");
}
