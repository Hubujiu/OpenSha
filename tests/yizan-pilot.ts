import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const brothers="msgs-2468-classic";
export const brothersMode=pilotIdentity(5,brothers);
export function brothersDecision(g:Game){
  const v=perspective(g,g.prompt!.actor);
  if(g.draft){
    const index=v.candidates.findIndex(h=>h.versionKey===brothers);
    if(index>=0)return v.actions[index];
  }
  const xs=v.actions.filter(a=>(a.type==="play" || a.type==="respond") && a.via);
  return xs.find(a=>a.type==="play" && a.as==="酒")??xs[0]??chooseBotAction(v);
}
export function brothersAt(seed:number,revision:number){
  let m=newMatch(brothersMode,seed);
  while(m.state.revision<revision)m=submit(m,brothersDecision(m.state));
  return m;
}
