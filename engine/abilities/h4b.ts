import type {Game,GameEvent,Player,DamageEffect,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {chenOwner,ding,dingCards,dingTargets,faen,faKey,rememberChen} from "./msgs-3338.ts";
import {supplyTargets,supply,raid,raidCards,finishRaid} from "./msgs-2731.ts";
import {assault,weaponBill,horse} from "./msgs-3170.ts";
export {resultB} from "./msgs-3338.ts";

export type H4BStep={kind:"h4b";actor:number}&(
  {stage:"pay";card:number}|{stage:"ding";card:number;target:number;seq:number}|
  {stage:"aid"|"supplyAsk";event:GameEvent}|{stage:"draw";event:GameEvent;accept:boolean}|
  {stage:"skipSupply";card:number}|{stage:"supply";event:GameEvent;card:number;target:number;seq:number}|
  {stage:"raid";card:number;seq:number}|{stage:"resolve";seq:number}|
  {stage:"collect";cards:number[];hit:DamageEffect;seq:number}|
  {stage:"bill";cards:number[]|null;hit:DamageEffect;seq:number});

export function canB(g:Game,p:Player){return !!dingCards(g,p).length && !!dingTargets(g).length}
export function activateB(g:Game,p:Player){
  const actor=p.seat,opts=dingCards(g,p).map((card):Option=>({label:label(g,card),card,
    steps:[{kind:"h4b",stage:"pay",actor,card}]}));
  pick(g,actor,"定品 · 弃置一张手牌",[...opts,omit]);
}

export function eventB(g:Game,event:GameEvent){
  if(!g.scenario.identity || g.result!==null || g.draft)return;
  rememberChen(g,event);
  if(event.type==="flip" || event.type==="link" && event.active){
    const p=g.players.find(t=>chenOwner(g,t,faKey));
    if(p)g.stack.push({kind:"h4b",stage:"aid",actor:p.seat,event});
  }
  if(event.type==="discard" || event.type==="take" && !event.obtain){
    const actor=event.type==="take"?event.target:event.actor;
    if(supplyTargets(g,actor,event).length){
      g.turn.flags.push("supply/"+event.seq,"supplyB/"+actor+"/"+event.card);
      if(g.turn.phase!=="discard" || g.turn.seat!==actor)
        g.stack.push({kind:"h4b",stage:"supplyAsk",actor,event});
    }
  }
  if(event.type==="damage" || event.type==="loseHp")horse(g,event.actor);
}
// Keep the mandatory discard countdown atomic. At the very next phase
// boundary, resolve its pending offers in discard order, before end skills.
export function endB(g:Game){
  const actor=g.turn.seat;
  if(g.players[actor].general?.versionKey!=="msgs-2731-classic")return;
  for(const event of g.events.slice().reverse())if(event.type==="discard" && event.actor===actor &&
    g.turn.flags.includes("supplyB/"+actor+"/"+event.card) && g.turn.flags.includes("supply/"+event.seq))
    g.stack.push({kind:"h4b",stage:"supplyAsk",actor,event});
}
export function phaseB(g:Game){
  for(const p of g.players){
    const actor=p.seat,cards=raidCards(g,actor);
    if(cards.length){
      const opts=cards.map((card):Option=>({label:label(g,card),card,
        steps:[{kind:"h4b",stage:"raid",actor,card,seq:g.sequence}]}));
      pick(g,actor,"勇略 · 弃置判定区一张牌",[...opts,omit]);
      return;
    }
  }
}
export function beforeB(g:Game,hit:DamageEffect){
  const bill=weaponBill(g,hit);
  if(!bill)return false;
  const actor=bill.actor;
  pick(g,actor,"倾袭 · 令目标选择",[
    {label:"发动",priority:2,steps:[{kind:"h4b",stage:"collect",actor,hit,seq:g.sequence,cards:[]}]},
    {label:"放弃",steps:[{kind:"applyDamage",hit,accepted:true}]}]);
  return true;
}
export function stepB(g:Game,e:H4BStep){
  const {actor}=e;
  switch(e.stage){
    case "pay":
      pick(g,actor,"定品 · 令一名伤者判定",[...dingTargets(g).map(t=>targetOption(t,[
        {...e,stage:"ding",target:t.seat,seq:g.sequence}])),omit]);
      return;
    case "ding":
      if(!ding(g,actor,e.seq,e.card,e.target))throw Error("Invalid 定品");
      return;
    case "aid":
      if("actor" in e.event && g.players[e.event.actor].life==="alive" && chenOwner(g,g.players[actor],faKey))
        pick(g,actor,"法恩 · 令该角色摸牌",[
          {label:"发动",priority:1,steps:[{...e,stage:"draw",accept:true}]},
          {label:"放弃",steps:[{...e,stage:"draw",accept:false}]}]);
      return;
    case "draw":faen(g,actor,e.event,e.accept);return;
    case "supplyAsk":{
      const event=e.event;
      if((event.type!=="take" && event.type!=="discard") || event.card==null)return;
      const card=event.card;
      const opts=supplyTargets(g,actor,event).map(t=>targetOption(t,[
        {kind:"h4b",stage:"supply",actor,event,card,target:t.seat,seq:g.sequence}]));
      if(opts.length){

        pick(g,actor,"慎断 · 兵粮寸断",[...opts,{label:"放弃",steps:[{kind:"h4b",stage:"skipSupply",actor,card}]}]);
      }
      return;
    }
    case "skipSupply":
      g.turn.flags=g.turn.flags.filter(f=>f!=="supplyB/"+actor+"/"+e.card);
      return;
    case "supply":
      g.turn.flags=g.turn.flags.filter(f=>f!=="supplyB/"+actor+"/"+e.card);
      if(!supply(g,actor,e.event,e.target,e.seq))throw Error("Invalid 慎断");
      return;
    case "raid":
      g.stack.push({kind:"h4b",actor,stage:"resolve",seq:e.seq});
      if(!raid(g,actor,e.card,e.seq))throw Error("Invalid 勇略");
      return;
    case "resolve":finishRaid(g,actor,e.seq);return;
    case "collect":{
      const bill=weaponBill(g,e.hit);
      if(!bill)throw Error("Expired 倾袭");
      const opts:Option[]=[];
      if(e.cards.length===bill.count)
        opts.push({label:"确认弃牌",priority:2,steps:[{...e,stage:"bill"}]});
      else if(bill.hand.length>=bill.count)
        for(const card of bill.hand)if(!e.cards.includes(card))
          opts.push({label:label(g,card),card,steps:[{...e,cards:[...e.cards,card]}]});
      opts.push({label:"伤害加一",steps:[{...e,stage:"bill",cards:null}]});
      pick(g,e.hit.target,"倾袭 · 弃置手牌 "+e.cards.length+"/"+bill.count,opts);
      return;
    }
    case "bill":
      if(!assault(g,e.hit,e.seq,e.cards))throw Error("Invalid 倾袭");
  }
}
