import type {Game,Option} from "../model.ts";
import {pip} from "../cards.ts";
import {pick} from "../zones.ts";
import {junCards,junxing,yuceCards,yuce,replies3300,reply3300} from "./msgs-3300.ts";
import {canJingce,jingce,record2846} from "./msgs-2846.ts";
import {afterDodge,dodger1642,reduce1642,reduction1642,store1642} from "./msgs-1642.ts";

type Task={stage:"select";cards:number[]}|{stage:"charge";cards:number[];target:number}|
  {stage:"show"|"reply"|"reduce";card:number|null}|{stage:"draw";accept:boolean}|
  {stage:"store";dodger:number;seq:number;accept:boolean};
export type H4AStep={kind:"h4a";actor:number}&Task;
function option(actor:number,e:Task,label:string,priority=1,card?:number):Option{
  return {label,priority,...(card==null?{}:{card}),steps:[{kind:"h4a",actor,...e}]};
}
function label(g:Game,id:number){const c=g.scenario.cards[id];return pip(c)+" "+c.name}
export function canJun(g:Game,actor:number){return junCards(g,actor).length>0}
export function startJun(g:Game,actor:number){
  stepA(g,{kind:"h4a",actor,stage:"select",cards:[]});
}
function replyMenu(g:Game,target:number){
  const r=replies3300(g,target);
  if(!r)throw Error("Missing 满宠 response");
  const choices=r.cards.map(card=>option(target,{stage:"reply",card},label(g,card),2,card));
  choices.push(option(target,{stage:"reply",card:null},r.jun?"翻面并摸"+r.count+"张牌":"令满宠回复体力"));
  pick(g,target,(r.jun?"峻刑":"御策")+" · 选择后果",choices);
}
export function windowA(g:Game){
  const e=g.stack.at(-1);
  if(g.prompt)return;
  if(e?.kind==="afterDamage"){
    const actor=e.actor,ids=yuceCards(g,actor);
    if(ids.length)pick(g,actor,"御策 · 展示手牌",[
      ...ids.map(card=>option(actor,{stage:"show",card},label(g,card),1,card)),
      option(actor,{stage:"show",card:null},"放弃",0)]);
  }
  if(e?.kind==="phaseBody" && e.phase==="play"){
    const actor=reduction1642(g);
    if(actor!==undefined)pick(g,actor,"司敌 · 移去一张牌",[
      ...g.players[actor].fields!.map(card=>option(actor,{stage:"reduce",card},label(g,card),1,card)),
      option(actor,{stage:"reduce",card:null},"放弃",0)]);
  }
}
export function endA(g:Game){
  const actor=g.turn.seat;
  if(!g.prompt && canJingce(g,actor))pick(g,actor,"精策 · 摸两张牌",[
    option(actor,{stage:"draw",accept:true},"发动"),option(actor,{stage:"draw",accept:false},"放弃",0)]);
}
export function dodgeA(g:Game,dodger:number){
  const actor=afterDodge(g,dodger),seq=g.sequence;
  if(!g.prompt && actor!==undefined)pick(g,actor,"司敌 · 扣置牌堆顶一张牌",[
    option(actor,{stage:"store",dodger,seq,accept:true},"发动"),
    option(actor,{stage:"store",dodger,seq,accept:false},"放弃",0)]);
}
export function usedA(g:Game){
  record2846(g);
  const actor=dodger1642(g);
  if(actor!==undefined)dodgeA(g,actor);
}
export const replyA=usedA;
export function stepA(g:Game,e:H4AStep){
  const {actor}=e;
  switch(e.stage){
    case "select":{
      const choices:Option[]=g.players.filter(t=>t.life==="alive" && t.seat!==actor && e.cards.length)
        .map(t=>({...option(actor,{stage:"charge",cards:e.cards,target:t.seat},"指定 "+(t.seat+1)+" 号",2),target:t.seat}));
      for(const card of junCards(g,actor))if(!e.cards.includes(card))
        choices.push(option(actor,{stage:"select",cards:[...e.cards,card]},label(g,card),1,card));
      choices.push({label:"取消",steps:[]});
      pick(g,actor,"峻刑 · 已选"+e.cards.length+"张，选牌或指定目标",choices);
      break;
    }
    case "charge":
      if(junxing(g,actor,g.revision,e.target,e.cards))replyMenu(g,e.target);
      break;
    case "show":{
      const top=g.stack.at(-1);
      if(top?.kind==="afterDamage" && top.source!=null && yuce(g,actor,g.revision,e.card))replyMenu(g,top.source);
      break;
    }
    case "reply":reply3300(g,actor,g.revision,e.card);break;
    case "draw":jingce(g,actor,g.revision,e.accept);break;
    case "store":store1642(g,actor,e.seq,e.dodger,e.accept);break;
    case "reduce":reduce1642(g,actor,g.revision,e.card);break;
  }
}
