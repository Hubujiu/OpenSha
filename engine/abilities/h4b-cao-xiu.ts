import type {Game,DamageEffect,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label} from "./jobs.ts";
import {assault,weaponBill} from "./msgs-3170.ts";

export type CaoXiuStep={kind:"caoXiu";actor:number;hit:DamageEffect;seq:number}&(
  {stage:"collect";cards:number[]}|{stage:"bill";cards:number[]|null});

export function beforeCaoXiu(g:Game,hit:DamageEffect){
  const bill=weaponBill(g,hit);
  if(!bill)return false;
  const actor=bill.actor;
  pick(g,actor,"倾袭 · 令目标选择",[
    {label:"发动",priority:2,steps:[{kind:"caoXiu",stage:"collect",actor,hit,seq:g.sequence,cards:[]}]},
    {label:"放弃",steps:[{kind:"applyDamage",hit,after:"enhance"}]}]);
  return true;
}
export function caoXiuStep(g:Game,e:CaoXiuStep){
  switch(e.stage){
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
