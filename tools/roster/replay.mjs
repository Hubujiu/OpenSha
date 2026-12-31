// The complete match must already have passed both kernels. Change only
// one part of a well-formed prefix. A bad decoder or a different failing
// revision cannot count as a successful control.
import assert from "node:assert/strict";
import {poolKeys, ruleIdentity} from "../../content/identity-pool.ts";
import {installedCatalog} from "../../engine/skill-dsl/catalog.ts";
import {checkFrame} from "../../engine/kernel.ts";
import {outsideDeck} from "../../engine/deck.ts";

export function releaseControls(history, rejectPrefix) {
  const first = history.moves[0].next;
  const banned = installedCatalog.heroes.find(h=>!poolKeys.includes(h.versionKey));
  const [outside] = outsideDeck(true);
  assert.equal(first.reviewed,true);
  assert.equal(first.revision,1);
  assert(first.pool[first.actor].length>first.count);
  const original = history.moves[1].next;
  checkFrame(first);
  checkFrame(original);
  const at = /rejected after revision 1,/;
  const rejectFrame=(name,mutate,reason)=>{
    const invalid=structuredClone(original);
    mutate(invalid);
    assert.throws(()=>checkFrame(invalid),reason);
    rejectPrefix(history,1,"published-"+name,row=>{row.next=invalid;},at);
  };
  if (banned) {
    const held=ruleIdentity(banned.profile);
    rejectFrame("held-offer",s=>s.pool[s.actor][0]=held,/unreviewed general/);
    rejectFrame("held-assignment",s=>s.people[first.actor].general=held,/unreviewed general/);
  }
  rejectFrame("inflated-offer",s=>s.count++,/draft/);
  rejectFrame("repeated-candidate",s=>s.pool[s.actor][0]=s.people[first.actor].general,/draft/);
  rejectFrame("changed-seat",s=>s.actor=first.actor,/draft/);
  rejectFrame("sp-card",s=>s.draw[0]=outside,/physical card/);
  // Both permutations describe the right set. Only one follows the prior
  // state. The transition check has to reject even an admissible frame.
  const reordered=structuredClone(original);
  reordered.pool[reordered.actor].reverse();
  checkFrame(reordered);
  rejectPrefix(history,1,"published-reordered",row=>{row.next=reordered;},at,/draft order/);
  rejectPrefix(history,1,"published-hidden-choice",row=>{row.action.choice=first.count;},at,null,/command/);
  rejectPrefix(history,1,"published-profile",row=>{delete row.next.reviewed;},at,/deck profile/);
  const deal = history.moves[4].next;
  assert.equal(deal.pool.length,0);
  assert(!deal.draw.includes(outside));
  const fake=structuredClone(deal);
  fake.people[0].hand[0]=outside;
  assert.throws(()=>checkFrame(fake),/physical card/);
  rejectPrefix(history,4,"published-sp-hand",row=>{row.next=fake;},/rejected after revision 4,/);
}
