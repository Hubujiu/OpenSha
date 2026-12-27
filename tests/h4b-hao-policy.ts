import type {Game} from "../engine/model.ts";
import {chooseBotAction,perspective} from "../engine/index.ts";
import {haoHero,haoDelta} from "../engine/abilities/h4b-hao-binding.ts";
export function haoDecision(g:Game,policy:"draw"|"discard"|"zero"|"decline"){
  const q=g.prompt!,v=perspective(g,q.actor),p=g.players[q.actor];
  const i=v.candidates.findIndex(h=>h.versionKey===haoHero.versionKey);
  if(g.draft&&i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
  if(q.kind==="pick"&&q.title==="镇骨 · 选择其他角色"){
    const opts=q.options.slice(0,-1).map((o,i)=>({i,delta:haoDelta(p.hand.length,g.players[o.target!].hand.length)}));
    const chosen=policy==="decline"?q.options.length-1:
      (opts.find(o=>policy==="draw"?o.delta>0:policy==="discard"?o.delta<0:o.delta===0)??opts[0]).i;
    return v.actions.find(a=>a.type==="choose"&&a.index===chosen)!;
  }
  if(q.kind==="pick"&&q.title.startsWith("镇骨 · 弃置手牌"))return v.actions.find(a=>a.type==="choose"&&a.index===0)!;
  return chooseBotAction(v);
}

export function haoHighDecision(g:Game){
  const q=g.prompt!,v=perspective(g,q.actor),p=g.players[q.actor],h=g.players.find(p=>p.general?.versionKey===haoHero.versionKey);
  if(q.kind==="draft"){
    const wanted=[haoHero.versionKey,"吕蒙","刘备"];
    for(const name of wanted){
      const i=v.candidates.findIndex(x=>x.versionKey===name||x.name===name);
      if(i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
    }
  }
  if(q.kind==="pick"&&q.title==="镇骨 · 选择其他角色"){
    const i=q.options.findIndex(o=>o.target!==undefined&&g.players[o.target].general?.name==="吕蒙");
    if(i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
  }
  if(q.kind==="play"&&h?.life==="alive"){
    if(p===h||p.general?.name==="吕蒙")return v.actions.find(a=>a.type==="end")!;
    if(h.haoOrders?.some(o=>o.ownDone)&&h.hand.length<9){
      const aid=v.actions.find(a=>a.type==="activate"&&a.name==="仁德");
      if(aid)return aid;
      const harvest=v.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card].name==="五谷丰登");
      if(harvest)return harvest;
    }
  }
  if(q.kind==="pick"&&h&&q.title.startsWith("仁德")){
    const confirm=q.options.findIndex(o=>o.label==="发动仁德");
    const seat=q.options.findIndex(o=>o.target===h.seat);
    const card=q.options.findIndex(o=>o.card!==undefined);
    const i=confirm>=0?confirm:seat>=0?seat:card;
    if(i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
  }
  if(q.kind==="pick"&&q.title==="克己")return v.actions.find(a=>a.type==="choose"&&a.index===0)!;
  return haoDecision(g,"zero");
}
