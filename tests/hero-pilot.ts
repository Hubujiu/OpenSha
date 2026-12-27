import { chooseBotAction, perspective } from "../engine/index.ts";
import type { Game } from "../engine/model.ts";
import { fleetSkills,wangJun } from "../engine/abilities/fleet-binding.ts";

// Deterministic policy over the acting seat's own view. Prefer playing
// chains over recasting them so both abilities are exercised in one game.
export function pilotDecision(g:Game){
  const v=perspective(g,g.prompt!.actor);
  const pick=v.candidates.findIndex(h=>h.versionKey===wangJun.versionKey);
  return (g.draft && pick>=0?v.actions[pick]:undefined) ??
    v.actions.find(a=>a.type==="activate" && fleetSkills.some(x=>x.key===a.name)) ??
    v.actions.find(a=>a.type==="play" && v.scenario.cards[a.card].name==="铁索连环" &&
      a.target!=null && !v.players[a.target].linked) ?? chooseBotAction(v);
}
