import type {Game,Player} from "../model.ts";
import {haoHero,haoSkill,haoDelta} from "./h4b-hao-binding.ts";
import {owner,publish,ballot} from "./pilot-contract.ts";
import {label,targetOption} from "./jobs.ts";
import {draw,detach,emit,pick} from "../zones.ts";
import {discard} from "../movement.ts";

export type HaoStep={kind:"hao";actor:number}&(
  {stage:"choose";target:number} | {stage:"close"} |
  {stage:"settle";target:number;orderTurn:number} |
  {stage:"pay";count:number;selected:readonly number[]});
const living=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive");
export function haoOffer(g:Game,p:Player){
  if(!owner(g,p,haoSkill))return;
  const targets=living(g,p);
  if(targets.length)ballot(g,haoSkill,p.seat,"选择其他角色",targets.map(t=>targetOption(t,
    [{kind:"hao",actor:p.seat,stage:"choose",target:t.seat}])),true);
}
function available(p:Player){
  // The order was already issued. Temporary suppression blocks new activations only.
  return p.general?.versionKey===haoHero.versionKey&&p.life==="alive";
}
export function haoStep(g:Game,e:HaoStep){
 const {actor}=e,p=g.players[actor];
 if(e.stage==="close"){
   const h=g.players.find(q=>q.general?.versionKey===haoHero.versionKey);
   if(!h)return;
   const due=(h.haoOrders??[]).filter(o=>!available(h)||g.players[o.target].life!=="alive"||
     !o.ownDone&&h.seat===actor&&o.turn===g.turn.number||o.ownDone&&o.target===actor&&o.turn<g.turn.number);
   g.stack.push(...due.slice().reverse().map(o=>({kind:"hao" as const,actor:h.seat,stage:"settle" as const,target:o.target,orderTurn:o.turn})));
   return;
 }
 if(e.stage==="choose"){
   if(!owner(g,p,haoSkill)||g.turn.phase!=="end"||!living(g,p).some(t=>t.seat===e.target)||
      p.haoOrders?.some(o=>o.turn===g.turn.number))throw Error("Invalid 镇骨 target");
   p.haoOrders=[...p.haoOrders??[],{target:e.target,turn:g.turn.number,ownDone:false}];
   publish(g,actor,haoSkill,"base");return;
 }
 if(e.stage==="pay"){
   if(p.life!=="alive"||e.count<1||e.count>p.hand.length||e.selected.length>e.count||
      new Set(e.selected).size!==e.selected.length||e.selected.some(id=>!p.hand.includes(id)))throw Error("Invalid 镇骨 payment");
   if(e.selected.length<e.count){
     pick(g,actor,"镇骨 · 弃置手牌 "+e.selected.length+"/"+e.count,p.hand.filter(id=>!e.selected.includes(id))
       .map(card=>({card,label:label(g,card),priority:1,steps:[{...e,selected:[...e.selected,card]}]})));
     return;
   }
   for(const card of e.selected){
      discard(g,card,detach(g,p,card,card===e.selected[0]));
      emit(g,{type:"discard",actor,card});
   }
   return;
 }
 const order=p.haoOrders?.find(o=>o.target===e.target&&o.turn===e.orderTurn),target=g.players[e.target];
 if(!order)throw Error("Missing 镇骨 order");
 const expired=!available(p)||target.life!=="alive";
 const finishingSelf=!order.ownDone&&g.turn.seat===actor&&order.turn===g.turn.number;
 const finishingTarget=order.ownDone&&g.turn.seat===e.target&&order.turn<g.turn.number;
 if(!expired&&!finishingSelf&&!finishingTarget)throw Error("Wrong 镇骨 boundary");
 p.haoOrders=p.haoOrders!.flatMap(o=>o!==order?[o]:expired||finishingTarget?[]:[{...o,ownDone:true}]);
 const delta=expired?0:haoDelta(p.hand.length,target.hand.length),start=g.transfers.length;
 if(delta>0)draw(g,target,delta);
 (g.haoReceipts??=[]).push({target:e.target,orderTurn:e.orderTurn,turn:g.turn.number,closing:g.turn.seat,
   start,stop:g.transfers.length,delta,expired});
 if(delta<0)g.stack.push({kind:"hao",actor:target.seat,stage:"pay",count:-delta,selected:[]});
}
