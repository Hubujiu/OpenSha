import {pilotIdentity} from "../standard/hero-pilot.ts";
import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {cai3807} from "../engine/abilities/cai-binding.ts";
import type {Game} from "../engine/model.ts";
import {rankedPilot} from "../standard/contest.ts";
export const ranked=rankedPilot();
export function caiDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===cai3807.versionKey);
  return (g.draft && index>=0?v.actions[index]:undefined) ??
    (v.prompt?.kind==="pick" && /^(陈情|默识)/.test(v.prompt.title)?v.actions[0]:undefined) ??
    chooseBotAction(v);
}
export function caiAt(seed:number,n:number,scenario=ranked){
  let m=newMatch(scenario,seed);
  while(m.state.revision<n)m=submit(m,caiDecision(m.state));
  return m;
}
export const caiMode=pilotIdentity(5,cai3807.versionKey);
