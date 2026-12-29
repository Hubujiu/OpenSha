import {phaseStep,phaseRequest,asking} from "../engine/atomic/phase-offer.ts";
import {createHash} from "node:crypto";
import {conversionFor,discountFor} from "../engine/skill-dsl/progress-book.ts";
import {paymentMatches} from "../engine/atomic/payment-check.ts";
import {returnMatches} from "../engine/atomic/gift-return.ts";
import {actionTicket,giftActionMatches} from "../engine/atomic/gift-action.ts";
import {archivedFields as fields,archivedPrompts as prompts,archivedPayments,archivedPhase} from "../content/legacy-evidence.ts";
import assert from "node:assert/strict";
import {catalog} from "../engine/generated.ts";
import {completeEvidence} from "../engine/replay-schema.ts";

// Inverse of formal/OpenSha/ReplayWire.lean, for the frozen producers only.
// Never insert a missing ledger, discard a paid card or change a command.
export function legacyFrame(frame){
  assert(!frame.phaseWindow.answer.length,"a phase reply requires its authenticated prefix");
  assert(!frame.pilot.paymentTracks.length,"a payment requires its authenticated prefix");
  assert(!frame.pilot.returns.length,"a return requires its authenticated prefix");
  return archivedFrame(frame);
}
function singlePayment(frame){
  const owners=frame.people.flatMap((p,owner)=>{
    const a=conversionFor(p.general);
    return a?[{a,owner}]:[];
  });
  const rows=frame.pilot.paymentTracks;
  assert(owners.length<=1&&rows.length<=1,"ambiguous historical payment source");
  const [r]=rows;
  if(r){
    assert(owners.length===1&&r.uses>0,"missing historical payment source");
    const [{a,owner}]=owners;
    assert(r.owner===owner&&r.program===a.id&&(!r.discount||r.discount===discountFor(a)?.id),
      "unbound historical payment");
  }
  return [[archivedPayments[0],r?.uses??0],[archivedPayments[1],!!r?.discount]];
}
function archivedFrame(frame){
  assert(completeEvidence(frame),"expected current replay evidence");
  assert(!frame.pilot.recovery&&!actionTicket(frame)&&frame.pilot.giftRefill===undefined,"an active gift requires its authenticated prefix");
  assert.equal(frame.evidenceVersion,1,"A reviewed game cannot use the archived codec");
  const {pilot}=frame;
  const entries=Object.entries(pilot).flatMap(([name,value])=>{
    if(name==="paymentTracks")return singlePayment(frame);
    if(name==="gatePaid"){
      assert(Array.isArray(value));
      if(value.length)assert.deepEqual(value,[value[0],catalog[value[0]][2]%2],"lossy legacy payment");
      value=value.length?value[0]+1:0;
    }
    return [[fields.get(name)??name,name==="tag"?(prompts.get(value)??value):value]];
  });
  assert.equal(new Set(entries.map(([k])=>k)).size,entries.length,"ambiguous legacy evidence");
  // Restore the same key position as well as the same values.
  if(asking(frame))assert.deepEqual(frame.phaseWindow.request,phaseRequest(frame),"unbound historical phase request");
  const copy=Object.fromEntries(Object.entries({...frame,pilot:Object.fromEntries(entries)})
    .map(([k,v])=>k==="phaseWindow"?[archivedPhase,asking(frame)]:[k,v]));
  delete copy.evidenceVersion;
  // Archived producers recorded choices solely in the interpreter journal.
  delete copy.ruleAnswer;
  return copy;
}

export function legacyTranscript(trace){
  const copy=structuredClone(trace);
  copy.initial=legacyFrame(copy.initial);
  let before=trace.initial;
  for(const [i,entry] of copy.moves.entries()){
    const {next,action}=trace.moves[i];
    assert(phaseStep(before,next,action),"cannot restore unbound phase history");
    assert(paymentMatches(before,next,action),"cannot restore unbound payment history");
    assert(giftActionMatches(before,next,action),"cannot restore an unbound active gift");
    assert(returnMatches(before,next,action),"cannot restore unbound discard or usage evidence");
    if(actionTicket(next))delete entry.next.pilot.giftChoice;
    delete entry.next.pilot.recovery;
    delete entry.next.pilot.giftRefill;
    entry.next=archivedFrame(entry.next);
    before=next;
  }
  return copy;
}


// Frozen by replaying the four original policies at db818818, before
// active menus were projected. Cover every command and its full physical
// effect without depending on unrelated future evidence channels.
export function archivedGift(trace,digest){
  const legacy=legacyTranscript(trace);
  const rows=legacy.moves.map(({action,next})=>[action,next.pilot.tag,next.flags,next.transfers,
    next.people.map(p=>[p.hp,p.hand,p.equipment])]);
  assert.equal(createHash("sha256").update(JSON.stringify(rows)+"\n").digest("hex"),digest);
  return legacy;
}
