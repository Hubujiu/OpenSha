import {chooseBotAction,perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {kuai,shenshi} from "../engine/abilities/kuai-binding.ts";
export function kuaiDecision(g:Game,seed:number){
  const v=perspective(g,g.prompt!.actor),a=v.actions,q=v.prompt;
  if(q?.kind==="draft"){
    const i=v.candidates.findIndex(c=>c.versionKey===kuai);
    if(i>=0)return a[i];
  }
  const act=a.find(c=>c.type==="activate" && c.name===shenshi.key);
  if(act)return act;
  if(q?.kind==="pick" && /^(荐降|审时)/.test(q.title)){
    if(q.title.startsWith("审时 · 阴") && seed%2===1){
      const i=q.options.findIndex(o=>o.card!=null && v.scenario.cards[o.card].family==="装备");
      if(i>=0)return a[i];
    }
    return a[0];
  }
  return chooseBotAction(v);
}
