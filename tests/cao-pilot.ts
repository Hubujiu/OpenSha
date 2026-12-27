import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {cao,feint} from "../engine/abilities/cao-binding.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const caoMode=pilotIdentity(5,cao);
export function caoDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===cao);
  return (g.draft && index>=0?v.actions[index]:undefined) ??
    v.actions.find(a=>a.type==="activate" && a.name===feint.key && v.players[a.actor].hp>1) ??
    (v.prompt?.kind==="pick" && /^(伪溃|励战)/.test(v.prompt.title)?v.actions[0]:undefined) ??
    chooseBotAction(v);
}
export function caoAt(seed:number,n:number){
  let m=newMatch(caoMode,seed);
  while(m.state.revision<n)m=submit(m,caoDecision(m.state));
  return m;
}
