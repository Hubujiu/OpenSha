import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat } from "../cards.ts";
import type { Game,Effect,Player,Use } from "../model.ts";
import { has } from "./loadout.ts";
import { deck,move,table } from "../movement.ts";
import { def,pick,remove } from "../zones.ts";
import { cost } from "./payment.ts";
import { announce,drawN,label,omit,show } from "./jobs.ts";
import { printed } from "./filters.ts";

export type Study={kind:"study";actor:Seat} & (
  {name:"成略"} |
  {name:"定色";count:number;cards:number[]} |
  {name:"恃才";cards:number[]} |
  {name:"置顶";remaining:number[];chosen:number[]}
);

/** The registration time is use, not resolution. A nested card of the
 * same type cannot steal the opportunity. A delayed trick counts as a trick. */
export function recordFamily(g:Game,p:Player,u:Use){
  if(!has(p,"恃才"))return false;
  const face=def(g,u),family=face.family==="延时"?"锦囊":face.family;
  const key="恃才-"+p.seat+"-"+family;
  if(g.turn.flags.includes(key))return false;
  applyFlag(g,atom.flag(key));
  return true;
}
export function afterUse(g:Game,u:Use) {
  if(u.study)g.stack.push({kind:"study",actor:u.actor,name:"恃才",cards:u.materials??[u.card]});
}
function stackOrder(g:Game,actor:Seat,cards:number[]) {
  if(cards.some(id=>!g.resolving.includes(id)))return;
  for(const card of cards.slice().reverse()){
    remove(g.resolving,card);
    move(g,card,table,deck);
    g.drawPile.push(card);
  }
  g.stack.push(drawN(actor,1));
}
function top(actor:Seat,cards:number[]):Effect[]{
  return [show(actor,"恃才"),{kind:"study",actor,name:"置顶",remaining:cards,chosen:[]}];
}
export function beforeEquip(g:Game,u:Use) {
  if(!u.study || !g.resolving.includes(u.card) || !has(g.players[u.actor],"恃才"))return false;
  pick(g,u.actor,"恃才 · 装备",[
    {label:"置于牌堆顶并摸一张",priority:-1,steps:top(u.actor,[u.card])},
    {label:"装备",steps:[{kind:"target",use:{...u,study:false}}]},
  ]);
  return true;
}

export function study(g:Game,e:Study){
  const actor=e.actor,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "成略":{
      const n=p.yin?2:1;
      p.yin=!p.yin;
      applyFlag(g,atom.flag(e.name));
      announce(g,actor,e.name);
      g.stack.push({kind:"study",actor,name:"定色",count:3-n,cards:[]},drawN(actor,n));
      break;
    }
    case "定色":{
      const options=p.hand.filter(id=>!e.cards.includes(id));
      if(options.length && e.cards.length<e.count){
        pick(g,actor,"成略 · 弃置 "+e.cards.length+"/"+e.count,options.map(card=>({
          label:label(g,card),card,priority:g.scenario.cards[card].name==="桃"?-1:1,
          steps:[{...e,cards:[...e.cards,card]}],
        })));
        break;
      }
      if(e.cards.length===e.count)g.turn.suits=e.cards.map(id=>printed(g,p,id).suit);
      g.stack.push(cost(actor,"成略",e.cards));
      break;
    }
    case "恃才":{
      if(!has(p,e.name))return;
      const cards=e.cards.filter(id=>g.resolving.includes(id));
      if(cards.length)pick(g,actor,e.name,[{label:"置于牌堆顶并摸一张",priority:1,steps:top(actor,cards)},omit]);
      break;
    }
    case "置顶":
      if(e.remaining.length<2)stackOrder(g,actor,[...e.chosen,...e.remaining]);
      else pick(g,actor,"恃才 · 先选最上方的牌",e.remaining.map(card=>({
        label:label(g,card),card,steps:[{...e,remaining:e.remaining.filter(id=>id!==card),chosen:[...e.chosen,card]}],
      })));
      break;
  }
}
