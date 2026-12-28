import {chooseBotAction,perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {wang,qizhi} from "../engine/abilities/wangji-binding.ts";

export function wangDecision(g:Game,saveCharge=false){
  const v=perspective(g,g.prompt!.actor),a=v.actions,q=v.prompt;
  if(q?.kind==="draft"){
    const i=v.candidates.findIndex(c=>c.versionKey===wang);
    if(i>=0)return a[i];
  }
  const act=a.find(c=>c.type==="activate" && c.name===qizhi.key);
  if(act && (!saveCharge || v.players[v.viewer].h4charge?.peak===2))return act;
  if(q?.kind==="pick" && q.title==="奇制"){
    const i=q.options.findIndex(o=>o.target===q.actor);
    if(i>=0)return a[i];
    return a[0];
  }
  if(q?.kind==="pick" && q.title==="奇制 · 查看手牌")return a[0];
  return chooseBotAction(v);
}
