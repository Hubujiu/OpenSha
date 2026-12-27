import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {deathKey,pang} from "../engine/abilities/msgs-2200.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const pangMode=pilotIdentity(5,pang);
export function pangDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===pang);
  return (g.draft && index>=0?v.actions[index]:undefined) ??
    v.actions.find(a=>a.type==="activate" && a.name===deathKey) ??
    (v.prompt?.kind==="pick" && v.prompt.title.startsWith("决死")?v.actions[0]:undefined) ??
    chooseBotAction(v);
}
export function pangAt(seed:number,n:number){
  let m=newMatch(pangMode,seed);
  while(m.state.revision<n)m=submit(m,pangDecision(m.state));
  return m;
}
