// SPDX-License-Identifier: GPL-3.0-only
// A narrowly authored, offline, explicit-owner boolean-result lowering.
// No native JS callback, dynamic source, arbitrary target, or physical card crosses this port.
import type { Program } from "../ruleset/language.ts";
import type { Action } from "../model.ts";
import type { Match } from "../match.ts";
import { trySubmit } from "../match.ts";
import { legalActions } from "../rules.ts";
import { askOwner } from "../ruleset/pack.ts";

export const BOOL_SOURCE = Object.freeze({
  commit:"8bacf20aa4be118c50b573678a53b12bf7e34280",
  player:"4351b4824b6c4b7128d1009d9c981271734c78fe",
  content:"b8bbd780a0085f8d6a9ae54787bf9583e8633bc0",
  event:"c5282df24855b47bd60eaf3774230a2ffbabc640",
});
export interface ExplicitBool {
  schema:"opensha.noname.explicit-bool/1";
  source:typeof BOOL_SOURCE;
  call:"owner.chooseBool(prompt).forResult()";
  result:"bool-strict";
  input:"local-human-explicit";
}
function fail():never { throw new Error("Unproved Noname boolean choice domain"); }
function keys(x:unknown,k:string):x is Record<string,unknown> {
  return !!x && typeof x==="object" && Object.getPrototypeOf(x)===Object.prototype &&
    Object.keys(x).sort().join(" ")===k;
}
export function lowerExplicitBool(domain:unknown, yes:Program, no:Program="skip"):Program {
  if(!keys(domain,"call input result schema source") ||
    domain.schema!=="opensha.noname.explicit-bool/1" ||
    domain.call!=="owner.chooseBool(prompt).forResult()" ||
    domain.result!=="bool-strict" || domain.input!=="local-human-explicit" ||
    !keys(domain.source,"commit content event player")) fail();
  const src=domain.source;
  if(Object.entries(BOOL_SOURCE).some(([k,v])=>src[k]!==v)) fail();
  // Program is still subject to the normal closed pack decoder and formal model.
  return askOwner(yes,no);
}
export type BoolAnswer = { actor:number; at:number; rule:number; bool:boolean };
/** Host-only command translator. No client-supplied rule/card/effect is executed.
 * The caller supplies the expected installed rule and authenticated actor;
 * only the matching current BusFrame pair may be answered. */
export function answerExplicitBool(match:Match, authenticatedActor:number, expectedRule:number, row:unknown) {
  const g=match.state,q=g.prompt;
  if(!keys(row,"actor at bool rule") || row.actor!==authenticatedActor ||
    row.rule!==expectedRule || row.at!==g.revision || typeof row.bool!=="boolean" ||
    !q || q.kind!=="pick" || q.actor!==authenticatedActor || q.options.length!==2) fail();
  const pair=q.options.map(o=>{
    if(o.card!==undefined || o.target!==undefined || o.cell!==undefined || o.steps.length!==1) fail();
    const s=o.steps[0];
    if(s.kind!=="bus" || s.frame.op!=="answer" || s.frame.key.owner!==authenticatedActor ||
      s.frame.key.id!==expectedRule) fail();
    return s.frame;
  });
  if(pair[0].yes!==true || pair[1].yes!==false ||
    JSON.stringify(pair[0].event)!==JSON.stringify(pair[1].event)) fail();
  const index=row.bool?0:1;
  const action:Action={type:"choose",actor:authenticatedActor,at:g.revision,index};
  if(!legalActions(g).some(a=>a.type==="choose"&&a.actor===action.actor&&a.at===action.at&&a.index===index)) fail();
  return trySubmit(match,action);
}
