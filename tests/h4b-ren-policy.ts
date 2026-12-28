import {chooseBotAction,perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {renHero} from "../engine/abilities/h4b-ren.ts";
export function renDecision(g:Game,accept=true) {
  const view=perspective(g,g.prompt!.actor);
  const index=view.candidates.findIndex(h=>h.versionKey===renHero.versionKey);
  if(g.draft&&index>=0)return view.actions.find(a=>a.type==="choose"&&a.index===index)!;
  if(g.prompt?.kind==="pick"&&g.prompt.title==="据守 · 摸三张并翻面")
    return view.actions.find(a=>a.type==="choose"&&a.index===(accept?0:1))!;
  return chooseBotAction(view);
}
