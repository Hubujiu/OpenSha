import {archivedFields as fields,archivedPrompts as prompts} from "../content/legacy-evidence.ts";
import assert from "node:assert/strict";
import {catalog} from "../engine/generated.ts";
import {completeEvidence} from "../engine/replay-schema.ts";

// Inverse of formal/OpenSha/ReplayWire.lean, for the frozen producers only.
// Never insert a missing ledger, discard a paid card or change a command.
export function legacyFrame(frame){
  assert(completeEvidence(frame),"expected current replay evidence");
  const {pilot}=frame;
  const entries=Object.entries(pilot).map(([name,value])=>{
    if(name==="gatePaid"){
      assert(Array.isArray(value));
      if(value.length)assert.deepEqual(value,[value[0],catalog[value[0]][2]%2],"lossy legacy payment");
      value=value.length?value[0]+1:0;
    }
    return [fields.get(name)??name,name==="tag"?(prompts.get(value)??value):value];
  });
  assert.equal(new Set(entries.map(([k])=>k)).size,entries.length,"ambiguous legacy evidence");
  // Restore the same key position as well as the same values.
  const copy={...frame,pilot:Object.fromEntries(entries)};
  delete copy.evidenceVersion;
  return copy;
}

export function legacyTranscript(trace){
  const copy=structuredClone(trace);
  copy.initial=legacyFrame(copy.initial);
  for(const entry of copy.moves)entry.next=legacyFrame(entry.next);
  return copy;
}
