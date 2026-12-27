import type {Game} from "../engine/model.ts";
import {chooseBotAction,perspective} from "../engine/index.ts";
import {zhenHero} from "../engine/abilities/h4b-zhen-binding.ts";
import {isBlack} from "../engine/cards.ts";
export function zhenDecision(g:Game,accept:boolean,style:"hold"|"use"="hold"){
 const q=g.prompt!,v=perspective(g,q.actor),p=g.players[q.actor];
 const i=v.candidates.findIndex(h=>h.versionKey===zhenHero.versionKey);
 if(g.draft&&i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
 if(q.kind==="pick"&&q.title==="洛神 · 选择起始角色"){
   const options=q.options.slice(0,-1);
   const best=options.findIndex(o=>o.target!==undefined&&g.players[o.target].hand.length===0);
   return v.actions.find(a=>a.type==="choose"&&a.index===(accept?(best<0?0:best):q.options.length-1))!;
 }
 if(q.kind==="pick"&&q.title==="洛神 · 展示一张手牌"){
   const black=g.sequence%2===0;
   const i=q.options.findIndex(o=>o.card!==undefined&&isBlack(g.scenario.cards[o.card])===black);
   return v.actions.find(a=>a.type==="choose"&&a.index===Math.max(0,i))!;
 }
 if(p.general?.versionKey===zhenHero.versionKey){
   if(q.kind==="play"&&g.turn.seat===p.seat&&p.zhenExempt?.length){
     if(style==="hold")return v.actions.find(a=>a.type==="end")!;
     const use=v.actions.find(a=>a.type==="play"&&p.zhenExempt!.includes(a.card));
     if(use)return use;
   }
   if(q.kind==="evade"||q.kind==="assist"&&q.request.kind==="evade"){
     const a=v.actions.find(a=>a.type==="respond"&&a.as==="闪");
     if(a&&accept)return a;
     if(a&&!accept)return chooseBotAction({...v,actions:v.actions.filter(x=>x.type!=="respond"||x.as!=="闪")});
   }
 }
 return chooseBotAction(v);
}
