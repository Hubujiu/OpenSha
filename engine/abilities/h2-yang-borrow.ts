import type {Game,Effect} from "../model.ts";
import {has} from "./loadout.ts";
import {owned,targetOption} from "./jobs.ts";
import {allowed,canTake,permissions} from "../ruleset/permissions.ts";
import {def,detach,emit,pick,randomIndex} from "../zones.ts";
import {receive} from "../movement.ts";
import {yangHero,jiebingSkill} from "./h2-yang-binding.ts";
export type YangHit={seq:number;actor:number;source:number|null;amount:number};
export type YangBorrowStep={kind:"yangBorrow";actor:number;hit:YangHit;target:number|null};
function exact(g:Game,actor:number){
  const p=g.players[actor];
  return g.scenario.id==="identity-pilot-1-5-"+yangHero.versionKey&&!!g.scenario.identity&&g.scenario.rulePack===undefined&&
    p?.general?.versionKey===yangHero.versionKey&&p.life==="alive"&&has(p,jiebingSkill.key)&&p.withheld!=="借兵"&&g.result===null;
}
export function pool(g:Game,actor:number,target:number){
  const t=g.players[target];if(!t||t.life!=="alive")return [];
  return owned(t).filter(id=>canTake(g,actor,target,true,t.hand.includes(id)?null:id));
}
export function donors(g:Game,hit:YangHit){
  if(!exact(g,hit.actor)||hit.amount<=0||!Number.isSafeInteger(hit.seq)||(g.yangBorrowClosed??[]).includes(hit.seq))return [];
  const event=g.events.find(e=>e.seq===hit.seq);
  if(event?.type!=="damage"||event.actor!==hit.actor||event.source!==hit.source||event.amount!==hit.amount)return [];
  return g.players.filter(t=>t.seat!==hit.actor&&t.seat!==hit.source&&pool(g,hit.actor,t.seat).length>0).map(t=>t.seat);
}
export function offerYangBorrow(g:Game,e:Extract<Effect,{kind:"afterDamage"}>){
  if(e.yangSeq===undefined)return;
  const hit={seq:e.yangSeq,actor:e.actor,source:e.source,amount:e.amount};
  const targets=donors(g,hit);if(!targets.length)return;
  const step=(target:number|null):YangBorrowStep=>({kind:"yangBorrow",actor:e.actor,hit,target});
  pick(g,e.actor,"借兵 · 选择其他角色",[...targets.map(t=>targetOption(g.players[t],[step(t)])),{label:"放弃",steps:[step(null)]}]);
}
export function yangBorrow(g:Game,e:YangBorrowStep){
  const h=e.hit,targets=donors(g,h);
  if(e.actor!==h.actor||!targets.length||e.target!==null&&!targets.includes(e.target))throw Error("Invalid 借兵 continuation");
  g.yangBorrowClosed=[...g.yangBorrowClosed??[],h.seq];
  if(e.target===null)return;
  const cards=pool(g,e.actor,e.target),card=cards[randomIndex(g,cards.length)];
  const p=g.players[e.actor],t=g.players[e.target];
  receive(g,p,card,detach(g,t,card));
  emit(g,{type:"reveal",actor:e.actor,card});
  emit(g,{type:"skill",actor:e.actor,name:jiebingSkill.title,origin:{versionKey:yangHero.versionKey,skillId:jiebingSkill.id,sourceId:"printed",branchId:"take"}});
  const face=def(g,{card}),effect=face.effect;
  if(effect.kind==="equipment"&&!p.disabled?.includes(effect.slot)&&g.turn.lockedHand!==e.actor&&
     (p.equipment[effect.slot]==null||allowed(g,e.actor,"@canReplace",face))&&
     (permissions(g,e.actor)?.("use",face,{card})??true))
    g.stack.push({kind:"launch",use:{actor:e.actor,card,target:null}});
}
