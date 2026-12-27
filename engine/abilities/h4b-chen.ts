import type {Game,GameEvent,Player,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {chenOwner,ding,dingCards,dingTargets,faen,faKey,rememberChen} from "./msgs-3338.ts";
export type ChenStep={kind:"chen";actor:number}&(
  {stage:"pay";card:number}|{stage:"ding";card:number;target:number;seq:number}|
  {stage:"aid";event:GameEvent}|{stage:"draw";event:GameEvent;accept:boolean});

export function canChen(g:Game,p:Player){return !!dingCards(g,p).length && !!dingTargets(g).length}
export function activateChen(g:Game,p:Player){
  const actor=p.seat,opts=dingCards(g,p).map((card):Option=>({label:label(g,card),card,
    steps:[{kind:"chen",stage:"pay",actor,card}]}));
  pick(g,actor,"定品 · 弃置一张手牌",[...opts,omit]);
}
export function eventChen(g:Game,event:GameEvent){
  if(g.scenario.ranked?.versionKey!=="msgs-3338-classic" || g.scenario.contest!=="pairs" || g.result!==null || g.draft)return;
  rememberChen(g,event);
  if(event.type==="flip" || event.type==="link" && event.active){
    const p=g.players.find(t=>chenOwner(g,t,faKey));
    if(p)g.stack.push({kind:"chen",stage:"aid",actor:p.seat,event});
  }
}
export function chenStep(g:Game,e:ChenStep){
  const {actor}=e;
  switch(e.stage){
    case "pay":
      pick(g,actor,"定品 · 令一名伤者判定",[...dingTargets(g).map(t=>targetOption(t,[
        {...e,stage:"ding",target:t.seat,seq:g.sequence}])),omit]);return;
    case "ding":
      if(!ding(g,actor,e.seq,e.card,e.target))throw Error("Invalid 定品");return;
    case "aid":
      if("actor" in e.event && g.players[e.event.actor].life==="alive" && chenOwner(g,g.players[actor],faKey))
        pick(g,actor,"法恩 · 令该角色摸牌",[
          {label:"发动",priority:1,steps:[{...e,stage:"draw",accept:true}]},
          {label:"放弃",steps:[{...e,stage:"draw",accept:false}]}]);
      return;
    case "draw":faen(g,actor,e.event,e.accept);return;
  }
}
