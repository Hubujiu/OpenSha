import {chooseBotAction,perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const sun="msgs-3004-classic",sunMode=pilotIdentity(5,sun);
export function sunDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),i=v.candidates.findIndex(h=>h.versionKey===sun);
  if(g.draft && i>=0)return v.actions[i];
  if(v.prompt?.kind==="pick" && ["良助","枭姬"].includes(v.prompt.title))return v.actions[0];
  return chooseBotAction(v);
}
