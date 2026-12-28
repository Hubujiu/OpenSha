import {chooseBotAction,perspective,legalActions} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {hero} from "../engine/abilities/xj-binding.ts";

export function xjDecision(g:Game){
  const q=g.prompt!,v=perspective(g,q.actor);
  const index=v.candidates.findIndex(h=>h.versionKey===hero.versionKey);
  if(index>=0)return legalActions(g).find(a=>a.type==="choose"&&a.index===index)!;
  if(q.kind==="pick" && (g.xj?.bm || g.xj?.ejian))return v.actions[0];
  return chooseBotAction(v);
}
