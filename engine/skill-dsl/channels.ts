import {invalid} from "./data.ts";

// The wire format has one shared history per entry here. Programs that
// keep owner-indexed records (e.g. conversion counters) are unrestricted.
// A single shared history cannot represent two simultaneous subscribers.
export const singleLedgers=Object.freeze([
  "events.actualRecovery", // rewards
  "card.discardRefund",    // refundLedger, discardBatch
  "history.bookmarkCard",  // bookmark survives the turn boundary
  "zones.postAll",         // reserveStock survives the turn boundary
] as const);

export function requireCapacity(batches:Iterable<readonly string[]>){
  const used=new Set<string>();
  for(const grants of batches)for(const ledger of singleLedgers)if(grants.includes(ledger)){
    if(used.has(ledger))invalid("overlapping shared ledger "+ledger);
    used.add(ledger);
  }
}

// Roster linking also accepts programs compiled in separate batches. Check
// their joint layout before making a binding available to a scenario.
export function checkProgramLayout<T extends object>(programs:readonly T[]){
  requireCapacity(programs.map(p=>{
    if("watch" in p&&p.watch==="healed")return ["events.actualRecovery"];
    if("refundRule" in p&&p.refundRule==="afterDiscard")return ["card.discardRefund"];
    if("flow" in p&&p.flow==="deferred")return ["history.bookmarkCard"];
    if("trigger" in p&&p.trigger==="playStart"&&"put" in p)return ["zones.postAll"];
    return [];
  }));
  return programs;
}
