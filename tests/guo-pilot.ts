import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {bique,guo} from "../engine/abilities/guo-binding.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const guoMode=pilotIdentity(5,guo);
export function guoDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===guo);
  return (g.draft && index>=0?v.actions[index]:undefined) ??
    v.actions.find(a=>a.type==="activate" && a.name===bique) ??
    (v.prompt?.kind==="pick" && v.prompt.title.match(/^(裨阙|忠纯)/)?v.actions[0]:undefined) ??
    chooseBotAction(v);
}
export function guoAt(seed:number,n:number){
  let m=newMatch(guoMode,seed);
  while(m.state.revision<n)m=submit(m,guoDecision(m.state));
  return m;
}
