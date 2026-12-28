import type {Game,GameEvent} from "../model.ts";
import {isBlack} from "../cards.ts";
import {commit} from "../use.ts";
import {def,detach,emit,remove} from "../zones.ts";
import {discard,hand,move,trash} from "../movement.ts";
import {attackRange,canDuel,distance} from "../rules.ts";
import {allowed,canTake} from "../ruleset/permissions.ts";
import {forbidden} from "./filters.ts";
import {has} from "./loadout.ts";
import {drawN} from "./jobs.ts";

const versionKey="msgs-2731-classic";
function owner(g:Game,actor:number,id:string){
  const p=g.players[actor];
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" && !!p.general &&
    "versionKey" in p.general && p.general.versionKey===versionKey && has(p,versionKey+"/"+id);
}
function publish(g:Game,actor:number,skillId:string,branchId:string){
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:skillId==="sk-2746"?"慎断":"勇略",...{origin}});
}
export function supplyTargets(g:Game,actor:number,event:GameEvent){
  if(event.type!=="discard" && !(event.type==="take" && !event.obtain))return [];
  const id=event.card,p=g.players[actor],as="兵粮寸断";
  if(id==null || event.turn!==g.turn.number || (event.type==="take"?event.target:event.actor)!==actor ||
    !owner(g,actor,"sk-2746") || !g.discardPile.includes(id) || g.scenario.cards[id].family!=="基本" ||
    !isBlack(g.scenario.cards[id]) || !(g.turn.flags.includes("supply/"+event.seq) || g.transfers.some(m=>m.id===id && m.src===hand(actor) && m.dst===trash)))return [];
  const face=g.scenario.cards.find(c=>c.name===as);
  if(!face || !allowed(g,actor,"@canUse",face))return [];
  return g.players.filter(t=>t!==p && t.life==="alive" && !t.delays.some(d=>def(g,d).name===as) &&
    !forbidden(g,p,t,face,[id]));
}
export function supply(g:Game,actor:number,event:GameEvent,target:number,seq:number){
  if(g.sequence!==seq || !supplyTargets(g,actor,event).includes(g.players[target]) ||
    !(event.type==="discard" || event.type==="take") || event.card===null)return false;
  const card=event.card;
  publish(g,actor,"sk-2746","base");
  // Carry the exact selected target through any suspended card resolution.
  g.hanSupplies=[...g.hanSupplies??[],{card,target}];
  // A synchronous payment hop, not a gain or a second use of the card.
  remove(g.discardPile,card);
  move(g,card,trash,hand(actor));
  g.players[actor].hand.push(card);
  commit(g,{actor,target,card,as:"兵粮寸断"},false);
  return true;
}
export function raidCards(g:Game,actor:number){
  const target=g.turn.seat,p=g.players[actor],t=g.players[target];
  if(!owner(g,actor,"sk-2747") || actor===target || g.turn.phase!=="judge" ||
    g.turn.skipped.includes("judge") || t.life!=="alive" || distance(g,actor,target)>attackRange(g,p) ||
    g.turn.flags.includes("raid/"+actor))return [];
  return t.delays.filter(d=>canTake(g,actor,target,false,d.card)).map(d=>d.card);
}
export function raid(g:Game,actor:number,card:number,seq:number){
  if(g.sequence!==seq || !raidCards(g,actor).includes(card))return false;
  const target=g.turn.seat,t=g.players[target],slash=g.scenario.cards.findIndex(c=>c.name==="杀");
  g.turn.flags.push("raid/"+actor);
  publish(g,actor,"sk-2747","slash");
  discard(g,card,detach(g,t,card));
  emit(g,{type:"take",actor,target,card,obtain:false});
  if(slash>=0 && canDuel(t) && allowed(g,actor,"@canUse",g.scenario.cards[slash]) &&
    !forbidden(g,g.players[actor],t,g.scenario.cards[slash],[]))
    g.stack.push({kind:"launch",use:{actor,target,card:slash,as:"杀",materials:[]}});
  return true;
}
export function finishRaid(g:Game,actor:number,seq:number){
  const mark="raidDone/"+actor;
  if(!owner(g,actor,"sk-2747") || !g.turn.flags.includes("raid/"+actor) ||
    g.turn.flags.includes(mark) || g.sequence<=seq)return false;
  g.turn.flags.push(mark);
  if(!g.events.some(e=>e.type==="damage" && e.source===actor && e.seq>seq)){
    publish(g,actor,"sk-2747","miss");
    g.stack.push(drawN(actor,1));
  }
  return true;
}
