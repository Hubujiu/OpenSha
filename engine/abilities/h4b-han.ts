import type {Game,GameEvent,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {supplyTargets,supply,raid,raidCards,finishRaid} from "./msgs-2731.ts";
export type HanStep={kind:"han";actor:number}&(
  {stage:"supplyAsk";event:GameEvent}|{stage:"skipSupply";card:number}|
  {stage:"supply";event:GameEvent;card:number;target:number;seq:number}|
  {stage:"raid";card:number;seq:number}|{stage:"resolve";seq:number});

export function eventHan(g:Game,event:GameEvent){
  if(!g.scenario.identity || g.result!==null || g.draft)return;
  if(event.type==="discard" || event.type==="take" && !event.obtain){
    const actor=event.type==="take"?event.target:event.actor;
    if(supplyTargets(g,actor,event).length){
      g.turn.flags.push("supply/"+event.seq,"supplyB/"+actor+"/"+event.card);
      if(g.turn.phase!=="discard" || g.turn.seat!==actor)
        g.stack.push({kind:"han",stage:"supplyAsk",actor,event});
    }
  }
}
// Resolve queued own compulsory-discards only after the mandatory countdown.
export function endHan(g:Game){
  const actor=g.turn.seat;
  if(g.players[actor].general?.versionKey!=="msgs-2731-classic")return;
  for(const event of g.events.slice().reverse())if(event.type==="discard" && event.actor===actor &&
    g.turn.flags.includes("supplyB/"+actor+"/"+event.card) && g.turn.flags.includes("supply/"+event.seq))
    g.stack.push({kind:"han",stage:"supplyAsk",actor,event});
}
export function phaseHan(g:Game){
  for(const p of g.players){
    const actor=p.seat,cards=raidCards(g,actor);
    if(cards.length){
      const opts=cards.map((card):Option=>({label:label(g,card),card,
        steps:[{kind:"han",stage:"raid",actor,card,seq:g.sequence}]}));
      pick(g,actor,"勇略 · 弃置判定区一张牌",[...opts,omit]);
      return;
    }
  }
}
export function hanStep(g:Game,e:HanStep){
  const {actor}=e;
  switch(e.stage){
    case "supplyAsk":{
      const event=e.event;
      if((event.type!=="take" && event.type!=="discard") || event.card==null)return;
      const card=event.card;
      const opts=supplyTargets(g,actor,event).map(t=>targetOption(t,[
        {kind:"han",stage:"supply",actor,event,card,target:t.seat,seq:g.sequence}]));
      if(opts.length)pick(g,actor,"慎断 · 兵粮寸断",[...opts,{label:"放弃",steps:[{kind:"han",stage:"skipSupply",actor,card}]}]);
      else g.turn.flags=g.turn.flags.filter(f=>f!=="supplyB/"+actor+"/"+card);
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
      g.stack.push({kind:"han",actor,stage:"resolve",seq:e.seq});
      if(!raid(g,actor,e.card,e.seq))throw Error("Invalid 勇略");
      return;
    case "resolve":finishRaid(g,actor,e.seq);return;
  }
}
