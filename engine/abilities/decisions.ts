import {trainingDecisions as source} from "../../content/training-ledgers.ts";
import {freezeData} from "../skill-dsl/data.ts";

type Decision=(typeof source.actions)[number];
export type EnduranceDecision=Decision["key"];
export type Tactic<C extends Decision["op"]>=Extract<Decision,{op:C}>;
export const trainingDecisions=freezeData(source);

// A choice packet names the bench program, not an action of the same
// name in the product book. Validate the operation on every lookup.
export function decisionFor(key:EnduranceDecision){
  const row=trainingDecisions.actions.find(r=>r.key===key);
  if(!row)throw Error("Unknown account decision");
  return row;
}
export function tactic<C extends Decision["op"]>(op:C):Tactic<C>{
  const row=trainingDecisions.actions.find((r):r is Tactic<C>=>r.op===op);
  if(!row)throw Error("Missing account operation");
  return row;
}
export const playName=(skill:string)=>trainingDecisions.grant+" · "+skill;
export const exchangeFlag=playName(tactic("exchange").key);
export const rescueKey=tactic("suppressRescue").key;

if(new Set(source.actions.map(a=>a.key)).size!==source.actions.length ||
    new Set(source.actions.map(a=>a.op)).size!==source.actions.length)
  throw Error("Repeated account decision");
