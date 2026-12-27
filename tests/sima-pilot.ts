import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {qu,sima} from "../engine/abilities/msgs-3602.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const simaMode=pilotIdentity(5,sima);
export function simaDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===sima);
  return (g.draft && index>=0?v.actions[index]:undefined) ??
    v.actions.find(a=>a.type==="activate" && a.name===qu.key) ??
    (v.prompt?.kind==="pick" && /^(郡兵|去疾)/.test(v.prompt.title)?v.actions[0]:undefined) ??
    chooseBotAction(v);
}
export function simaAt(seed:number,n:number){
  let m=newMatch(simaMode,seed);
  while(m.state.revision<n)m=submit(m,simaDecision(m.state));
  return m;
}
