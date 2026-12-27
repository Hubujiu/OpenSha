import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {peiXiu} from "../engine/abilities/atlas-binding.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

export const atlasMode=pilotIdentity(5,peiXiu.versionKey);
export function atlasDecision(g:Game){
  const v=perspective(g,g.prompt!.actor);
  const i=v.candidates.findIndex(h=>h.versionKey===peiXiu.versionKey);
  return g.draft && i>=0?v.actions[i]:chooseBotAction(v);
}
export function atlasStep(m:ReturnType<typeof newMatch>){
  return submit(m,atlasDecision(m.state));
}
export function atlasAt(seed:number,n:number){
  let m=newMatch(atlasMode,seed);
  while(m.state.revision<n)m=atlasStep(m);
  return m;
}
