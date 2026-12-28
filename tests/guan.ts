import {chooseBotAction,perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {guan,qingce} from "../engine/abilities/guan-binding.ts";

// #60 seed 0, using only the answering seat's view. Exchange exactly one pair.
export function guanDecision(g:Game){
  const v=perspective(g,g.prompt!.actor),a=v.actions,q=v.prompt;
  if(q?.kind==="draft"){
    const i=v.candidates.findIndex(c=>c.versionKey===guan);
    if(i>=0)return a[i];
  }
  const act=a.find(c=>c.type==="activate" && c.name===qingce.key);
  if(act)return act;
  if(q?.kind==="pick"){
    if(q.title==="鸿举 · 等量替换"){
      const done=q.options.findIndex(o=>o.label==="完成");
      if(done>=0 && done<v.hand.length)return a[done];
      return a[0];
    }
    if(q.title==="征荣"||q.title==="清侧")return a[0];
  }
  return chooseBotAction(v);
}
