import {chooseBotAction,perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";

// Only read information available to the current seat. Prefer exercising
// the offered skills and playing chains over recasting them.
export function rankedDecision(g:Game){
  const v=perspective(g,g.prompt!.actor);
  const i=v.candidates.findIndex(h=>h.versionKey===v.scenario.ranked?.versionKey);
  if(i>=0)return v.actions[i];
  return v.actions.find(a=>a.type==="activate" && a.name.startsWith("msgs-") && !v.declined?.includes(a.name))
    ?? v.actions.find(a=>a.type==="play" && v.scenario.cards[a.card].name==="铁索连环" &&
       a.target!=null && !v.players[a.target].linked)
    ?? chooseBotAction(v);
}
