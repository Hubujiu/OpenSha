import type {Command,Frame} from "../kernel.ts";
import {physicalChoice} from "./gift-return.ts";

// Plays, actual uses in response windows and accepted follow-up launches
// feed the use, rank and suit ledgers. A response to a duel or an ordinary
// dodge does not run commit/recordSuit. The usage contract separately
// validates the list of indices that consume forced-attack credit.
function direct(s:Frame,c:Command){
  return c.kind===2||c.kind===6&&(s.borrowUse||s.demand===3||s.demand===4);
}

export function committedUse(s:Frame,c:Command){
  // An equipment recipient can commit a real card by answering the
  // transfer prompt. The offer and the preceding gift are not uses.
  const w=s.pilot.transfer;
  // A returned physical card can be used immediately. Non-attacks also
  // count as uses, even though they never receive a forced-attack index.
  return direct(s,c)||c.kind===0&&(s.followUps.includes(c.choice)||physicalChoice(s,c)!==undefined||
    w?.stage==="equip"&&w.target===s.actor&&c.actor===s.actor&&c.choice===0);
}

// A choice command has no card IDs. Only actual hand → processing moves
// in the audited routing ledger can supply materials for that launch.
export function committedCosts(s:Frame,t:Frame,c:Command){
  if(!committedUse(s,c))return undefined;
  if(direct(s,c))return c.costs;
  return t.transfers.filter(x=>x.dst===2&&x.src===3+4*s.actor).map(x=>x.id);
}
