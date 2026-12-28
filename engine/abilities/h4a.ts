import type {Game,Option} from "../model.ts";
import {pip} from "../cards.ts";
import {pick} from "../zones.ts";
import {observePublished} from "../atomic/history.ts";
import {afterDodge,dodger1642,reduce1642,reduction1642,store1642} from "./msgs-1642.ts";

type Task={stage:"reduce";card:number|null}|
  {stage:"store";dodger:number;seq:number;accept:boolean};
export type H4AStep={kind:"h4a";actor:number}&Task;
function option(actor:number,e:Task,label:string,priority=1,card?:number):Option{
  return {label,priority,...(card==null?{}:{card}),steps:[{kind:"h4a",actor,...e}]};
}
function label(g:Game,id:number){const c=g.scenario.cards[id];return pip(c)+" "+c.name}
export function windowA(g:Game){
  const e=g.stack.at(-1);
  if(g.prompt)return;
  if(e?.kind==="phaseBody" && e.phase==="play"){
    const actor=reduction1642(g);
    if(actor!==undefined)pick(g,actor,"司敌 · 移去一张牌",[
      ...g.players[actor].fields!.map(card=>option(actor,{stage:"reduce",card},label(g,card),1,card)),
      option(actor,{stage:"reduce",card:null},"放弃",0)]);
  }
}
export function dodgeA(g:Game,dodger:number){
  const actor=afterDodge(g,dodger),seq=g.sequence;
  if(!g.prompt && actor!==undefined)pick(g,actor,"司敌 · 扣置牌堆顶一张牌",[
    option(actor,{stage:"store",dodger,seq,accept:true},"发动"),
    option(actor,{stage:"store",dodger,seq,accept:false},"放弃",0)]);
}
export function usedA(g:Game){
  observePublished(g);
  const actor=dodger1642(g);
  if(actor!==undefined)dodgeA(g,actor);
}
export const replyA=usedA;
export function stepA(g:Game,e:H4AStep){
  const {actor}=e;
  switch(e.stage){
    case "store":store1642(g,actor,e.seq,e.dodger,e.accept);break;
    case "reduce":reduce1642(g,actor,g.revision,e.card);break;
  }
}
