import type {Game,Player,Reply} from "../model.ts";
import {zhenHero,luoSkill,qingguoSkill} from "./h4b-zhen-binding.ts";
import {ballot,owner,publish} from "./pilot-contract.ts";
import {has} from "./loadout.ts";
import {label,targetOption} from "./jobs.ts";
import {detach,emit} from "../zones.ts";
import {discard,receive} from "../movement.ts";
import {isBlack} from "../cards.ts";

export type ZhenStep={kind:"zhen";actor:number}&(
  {stage:"choose";start:number} | {stage:"next";remaining:readonly number[]} |
  {stage:"show";remaining:readonly number[];card:number});
export function zhenOffer(g:Game,p:Player){
  if(!owner(g,p,luoSkill))return;
  const ts=g.players.filter(t=>t.life==="alive");
  if(ts.length>1)ballot(g,luoSkill,p.seat,"选择起始角色",ts.map(t=>targetOption(t,
    [{kind:"zhen",actor:p.seat,stage:"choose",start:t.seat}])),true);
}
export function zhenExempt(g:Game,p:Player){
  return g.turn.seat===p.seat&&p.general?.versionKey===zhenHero.versionKey?p.zhenExempt??[]:[];
}
export function zhenDodge(g:Game,p:Player,id:number){
  return !!g.scenario.identity&&!g.draft&&p.general?.versionKey===zhenHero.versionKey&&has(p,qingguoSkill.key)&&p.hand.includes(id)&&isBlack(g.scenario.cards[id]);
}
export function zhenRespond(g:Game,p:Player,r:Reply){
  if(r.as==="闪"&&zhenDodge(g,p,r.card)&&(!r.materials||r.materials.length===1&&r.materials[0]===r.card))
    emit(g,{type:"skill",actor:p.seat,name:qingguoSkill.title,
      origin:{versionKey:zhenHero.versionKey,skillId:qingguoSkill.id,sourceId:"printed",branchId:"base"}});
}
export function zhenStep(g:Game,e:ZhenStep){
 const p=g.players[e.actor];
 if(!owner(g,p,luoSkill)||g.turn.phase!=="prepare")throw Error("Expired 谋洛神");
 if(e.stage==="choose"){
   const live=g.players.filter(t=>t.life==="alive"),i=live.findIndex(t=>t.seat===e.start);
   if(i<0)throw Error("Invalid 洛神 start");
   const remaining=[...live.slice(i),...live.slice(0,i)].filter(t=>t!==p).slice(0,Math.ceil(live.length/2)).map(t=>t.seat);
   if(!remaining.length)throw Error("Empty 洛神");
   publish(g,p.seat,luoSkill,"base");g.stack.push({kind:"zhen",actor:p.seat,stage:"next",remaining});return;
 }
 const [target,...rest]=e.remaining,t=g.players[target];
 if(target===undefined)return;
 if(e.stage==="next"){
   if(t.life!=="alive"||!t.hand.length){g.stack.push({...e,remaining:rest});return;}
   ballot(g,luoSkill,target,"展示一张手牌",t.hand.map(card=>({card,label:label(g,card),priority:1,
     steps:[{kind:"zhen",actor:p.seat,stage:"show",remaining:e.remaining,card}]})));return;
 }
 if(t===p||t.life!=="alive"||!t.hand.includes(e.card))throw Error("Invalid 洛神 reveal");
 const card=e.card,black=isBlack(g.scenario.cards[card]);
 emit(g,{type:"reveal",actor:target,card});
 g.stack.push({kind:"zhen",actor:p.seat,stage:"next",remaining:rest});
 const src=detach(g,t,card);
 if(black){
   receive(g,p,card,src);
   p.zhenExempt=[...new Set([...p.zhenExempt??[],card])];
 }else{
   discard(g,card,src);
   emit(g,{type:"discard",actor:target,card});
 }
}
