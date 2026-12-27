import type {Game,Player} from "../model.ts";
import type {Slot} from "../cards.ts";
import {has} from "../rules.ts";
import {deck,receive} from "../movement.ts";
import {commit,zoneOptions} from "../use.ts";
import {emit,pick,randomIndex,remove} from "../zones.ts";
import {printed,spendOnce,spent} from "./filters.ts";
import {announce,owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";
import {wonClash} from "./seizure.ts";
import {slots} from "./slots.ts";
import {gainRank} from "./msgs-4367.ts";

export const yangHu={versionKey:"msgs-3670-classic",skillIds:["sk-3674","sk-3676"]} as const;
export type Command={
  versionKey:string;actor:number;
  shown?:{card:number;turn:number;due?:number;opened?:number};
  restricted?:number;
};
function ready(g:Game,s:Command){
  const p=g.players[s.actor];
  return s.versionKey===yangHu.versionKey && !g.result && p?.life==="alive" &&
    !p.concealed && g.turn.seat===s.actor;
}

export function declare(g:Game,s:Command,seq:number,card:number){
  if(!ready(g,s) || g.turn.phase!=="end" || seq!==g.sequence || s.shown ||
    !owned(g.players[s.actor]).includes(card))return false;
  s.shown={turn:g.turn.number,card};
  announce(g,s.actor,"明伐");
  emit(g,{type:"reveal",actor:s.actor,card});
  return true;
}

// Hook every departure from this owner's zones, even if the card returns later.
export function lost(s:Command,card:number,equipping=false){
  if(s.shown?.card===card && !equipping)delete s.shown;
}
export function ownerPhase(g:Game,s:Command,point:"start"|"play"|"finish"){
  if(g.turn.seat!==s.actor)return;
  const m=s.shown,turn=g.turn.number;
  if(point==="finish"){
    delete s.restricted;
    if(m?.due===turn)delete s.shown;
  }else if(m && m.turn<turn){
    if(point==="start")m.due=turn;
    if(point==="play" && m.due===turn && m.opened===undefined)m.opened=g.sequence;
  }
}
export function mayTarget(g:Game,s:Command,target:number){
  return s.restricted!==g.turn.number || target===s.actor;
}
export const boosted=(rank:number)=>Math.min(13,rank+2);

// The opponent submits its own private choice. Never send hand IDs to the initiator.
// Pass null for a decline at the first play phase, consuming only this opportunity.
export function compare(g:Game,s:Command,seq:number,answer:{target:number;other:number}|null){
  const m=s.shown,actor=s.actor,p=g.players[actor];
  if(!ready(g,s) || !m || m.due!==g.turn.number || m.opened!==seq ||
     g.sequence!==seq || g.turn.phase!=="play" || !owned(p).includes(m.card))return;
  if(!answer){delete s.shown;return "declined"}
  const {target,other}=answer,t=g.players[target],card=m.card;
  if(actor===target || t?.life!=="alive" || !t.hand.includes(other) || has(t,"谦节"))return;
  delete s.shown;
  announce(g,actor,"明伐");
  emit(g,{type:"reveal",actor,card});
  emit(g,{type:"reveal",actor:target,card:other});
  const a=boosted(printed(g,p,card).rank),b=printed(g,t,other).rank;
  payment(g,cost(actor,"明伐",[card]));
  payment(g,cost(target,"明伐",[other]));
  if(a<=b){
    if(a<b)wonClash(g,target,actor,[other,card]);
    s.restricted=g.turn.number;
    return "blocked";
  }
  wonClash(g,actor,target,[card,other]);
  const options=zoneOptions(g,actor,target,true,false);
  if(options.length)pick(g,actor,"明伐 · 获得牌",options);
  return {reward:a-1,actor,turn:g.turn.number};
}

// Trusted single-use continuation after the chosen take resolves (or no card).
export function reward(g:Game,ticket:{reward:number;actor:number;turn:number}){
  if(ticket.turn!==g.turn.number || ticket.reward<=0 || g.players[ticket.actor].life!=="alive")return;
  const rank=ticket.reward;
  ticket.reward=0;
  gainRank(g,ticket.actor,rank);
}

const vacant=(p:Player,k:Slot)=>!p.disabled?.includes(k) && p.equipment[k]==null;
export function muster(g:Game,s:Command,seq:number,target:number){
  const t=g.players[target],p=g.players[s.actor];
  if(!ready(g,s) || g.turn.phase!=="play" || g.prompt?.kind!=="play" || g.sequence!==seq ||
     spent(p,"戎备") || t?.life!=="alive")return;
  const pending=slots.filter(k=>vacant(t,k));
  if(!pending.length)return;
  spendOnce(p,"戎备");
  announce(g,s.actor,"戎备");
  return {target,pending,turn:g.turn.number};
}

// Resume once per equipment use after the preceding card's windows have closed.
export function arm(g:Game,q:{target:number;pending:Slot[];turn:number}){
  const t=g.players[q.target];
  if(g.result || q.turn!==g.turn.number || t.life!=="alive")return false;
  while(q.pending.length){
    const slot=q.pending.shift()!;
    if(!vacant(t,slot))continue;
    const pool=g.drawPile.filter(id=>{
      const e=g.scenario.cards[id].effect;
      return e.kind==="equipment" && e.slot===slot;
    });
    if(!pool.length)continue;
    const card=pool[randomIndex(g,pool.length)];
    remove(g.drawPile,card);
    receive(g,t,card,deck);
    commit(g,{actor:t.seat,card,target:t.seat},false);
    return true;
  }
  return false;
}
