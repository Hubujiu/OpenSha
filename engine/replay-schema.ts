import {archivedFields,archivedPrompts} from "../content/legacy-evidence.ts";
import type {Frame} from "./kernel.ts";

// These fields are mandatory even in matches with no installed subscribers.
// paidEquipment is sparse and only appears while a payment is suspended.
export const evidenceVersion=1;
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
  "compareResults","lockedAttack","tag",
] as const);
const obsoleteFields=[...archivedFields.values()],obsoleteTags=new Set(archivedPrompts.values());
export function completeEvidence(s:Frame){
  return s.evidenceVersion===evidenceVersion&&!!s.pilot&&typeof s.pilot.tag==="string"&&!obsoleteTags.has(s.pilot.tag)&&
    (!Object.hasOwn(s.pilot,"giftRefill")||typeof s.pilot.giftRefill==="boolean")&&
    (!Object.hasOwn(s.pilot,"giftChoice")||!!s.pilot.giftChoice)&&
    !obsoleteFields.some(key=>Object.hasOwn(s.pilot,key))&&
    requiredEvidence.every(key=>Object.hasOwn(s.pilot,key)&&s.pilot[key]!==undefined);
}
