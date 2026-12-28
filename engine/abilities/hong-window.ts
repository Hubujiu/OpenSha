import type {Game,Player} from "../model.ts";
import {pick} from "../zones.ts";
import {zoneOptions} from "../use.ts";
import {label,drawN,healOne,targetOption,omit,flag} from "./jobs.ts";
import {yuan,again,availableMounts,payMount,grant,supplies,destinations,place,neighbors,treasure,eligible} from "./msgs-1983.ts";
import type {Mount} from "./msgs-1983.ts";

type Step={stage:"pay";slot:Mount}|{stage:"grant";slot:Mount;target:number}|
  {stage:"card";card:number}|{stage:"place";card:number;target:number}|
  {stage:"zone"|"bonus";target:number}|{stage:"split";target:number;basic:boolean};
export type HongStep={kind:"hong";actor:number}&Step;
const step=(actor:number,s:Step):HongStep=>({kind:"hong",actor,...s});

export function openHong(g:Game,p:Player,key:string){
  const a=p.seat;
  if(key===yuan){
    const opts=supplies(g,p).map(card=>({card,label:label(g,card),steps:[step(a,{stage:"card",card})]}));
    if(opts.length)pick(g,a,"援护 · 装备",[...opts,omit]);
  }else{
    const opts=availableMounts(g,p).map(slot=>({label:slot==="offensive"?"废除进攻坐骑栏":"废除防御坐骑栏",steps:[step(a,{stage:"pay",slot})]}));
    if(opts.length)pick(g,a,"决助 · 坐骑栏",[...opts,omit]);
  }
}

export function stepHong(g:Game,e:HongStep){
  const a=e.actor,p=g.players[a];
  switch(e.stage){
    case "pay":
      if(payMount(g,p,e.slot))pick(g,a,"决助 · 飞影",g.players.filter(t=>t.life==="alive")
        .map(t=>targetOption(t,[step(a,{stage:"grant",slot:e.slot,target:t.seat})])));
      break;
    case "grant":grant(g,p,e.slot,e.target);break;
    case "card":
      pick(g,a,"援护 · 目标",[...destinations(g,p,e.card).map(t=>targetOption(t,
        [step(a,{stage:"place",card:e.card,target:t.seat})])),omit]);
      break;
    case "place":{
      const {target,card}=e,t=g.players[target],effect=g.scenario.cards[card].effect;
      if(effect.kind!=="equipment" || !place(g,p,card,target))return;
      g.stack.push(step(a,{stage:"bonus",target}));
      if(effect.slot==="weapon"){
        pick(g,a,"援护 · 距离一",neighbors(g,a,target).map(n=>targetOption(n,[step(a,{stage:"zone",target:n.seat})])));
      }else if(effect.slot==="armor")g.stack.push(drawN(target,1));
      else if(effect.slot==="treasure")pick(g,a,"援护 · 宝物",[true,false].map(basic=>({
        label:basic?"自己获得基本牌，对方获得普通锦囊":"自己获得普通锦囊，对方获得基本牌",
        steps:[step(a,{stage:"split",target,basic})]})));
      else if(t.hp<t.maxHp)g.stack.push(healOne(target));
      break;
    }
    case "zone":pick(g,a,"援护 · 弃置",zoneOptions(g,a,e.target,false));break;
    case "split":treasure(g,p,g.players[e.target],e.basic);break;
    case "bonus":
      if(eligible(p,g.players[e.target]))pick(g,a,"援护 · 摸牌",[
        {label:"摸一张牌",steps:g.turn.phase==="play"?[flag(again),drawN(a,1)]:[drawN(a,1)]},omit]);
  }
}
