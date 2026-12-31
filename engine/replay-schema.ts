import {archivedFields,archivedPrompts,archivedPayments,archivedPhase} from "../content/legacy-evidence.ts";
import type {Frame} from "./kernel.ts";
import {ruleAnswerKey} from "./ruleset/answers.ts";

// These fields are mandatory even in matches with no installed subscribers.
// paidEquipment is sparse and only appears while a payment is suspended.
// A v1 transcript has the original semantics and no edition field.
// A v2 transcript always carries the edition selected by its scenario.
export function replayHeader(edition:0|1,pointOffer:number[]=[]):{evidenceVersion:1|2;ruleEdition?:1;pointOffer?:number[]}{
  return edition===1?{evidenceVersion:2,ruleEdition:edition,pointOffer:[...pointOffer]}:{evidenceVersion:1};
}
export const requiredEvidence=Object.freeze([
  "damageEvidence","closedDamage","acquisitions","pendingDamage",
  "equipmentTickets","damageChoices","damageRequest","damageSeed",
  "lossChoices","lossPromptTurn","lossDoneTurn","shieldGrants",
  "comparison2Targets","comparison2Cards","comparison2Pending","comparison2Results",
  "sourceWards","prevented","expiredWards","discardLosses",
  "sampledDiscards","comparisonSeed","gateTurn","gatePaid",
  "materialBan","gateMenu","offerCosts","offerOutcomes",
  "paymentChoices","handOrders","handSettlements","handCost",
  "handPicked","compareTargets","compareCards","comparePending",
  "compareResults","lockedAttack","tag","returns","paymentTracks",
] as const);
const obsoleteFields=[...archivedFields.values(),...archivedPayments],obsoleteTags=new Set(archivedPrompts.values());
export function completeEvidence(s:Frame){
  if(Object.hasOwn(s,"reviewed")&&(s.reviewed!==true||s.evidenceVersion!==2))return false;
  if(Object.hasOwn(s,"ruleAnswer")&&(!s.ruleAnswer||!ruleAnswerKey(s.ruleAnswer,s.people.length)))return false;
  const valid=s.evidenceVersion===1?!Object.hasOwn(s,"ruleEdition")&&!Object.hasOwn(s,"pointOffer"):
    s.evidenceVersion===2&&Object.hasOwn(s,"ruleEdition")&&s.ruleEdition===1&&s.people.length===5&&
    Object.hasOwn(s,"pointOffer")&&Array.isArray(s.pointOffer)&&s.pointOffer.every(Number.isSafeInteger);
  const phase=s.phaseWindow;
  return valid&&!Object.hasOwn(s,archivedPhase)&&Object.hasOwn(s,"phaseWindow")&&!!phase&&
    Object.keys(phase).length===2&&[phase.request,phase.answer].every(xs=>Array.isArray(xs)&&
      xs.every(n=>Number.isSafeInteger(n)&&n>=0))&&!!s.pilot&&typeof s.pilot.tag==="string"&&!obsoleteTags.has(s.pilot.tag)&&
    Array.isArray(s.pilot.paymentTracks)&&s.pilot.paymentTracks.every(w=>!!w&&Object.keys(w).length===4&&
      [w.owner,w.program,w.uses,w.discount].every(n=>Number.isSafeInteger(n)&&n>=0))&&
    Array.isArray(s.pilot.returns)&&(!Object.hasOwn(s.pilot,"recovery")||!!s.pilot.recovery&&
      Object.keys(s.pilot.recovery).length===4&&Array.isArray(s.pilot.recovery.possible)&&
      Array.isArray(s.pilot.recovery.required)&&Array.isArray(s.pilot.recovery.played)&&
      Array.isArray(s.pilot.recovery.menu)&&s.pilot.recovery.menu.every(Array.isArray))&&
    (!Object.hasOwn(s.pilot,"giftRefill")||typeof s.pilot.giftRefill==="boolean")&&
    (!Object.hasOwn(s.pilot,"giftChoice")||!!s.pilot.giftChoice)&&
    !obsoleteFields.some(key=>Object.hasOwn(s.pilot,key))&&
    requiredEvidence.every(key=>Object.hasOwn(s.pilot,key)&&s.pilot[key]!==undefined);
}
