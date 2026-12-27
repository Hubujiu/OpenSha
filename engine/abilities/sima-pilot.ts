import type {Game,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {jun,junOwner,junbing,medicines,patients,qu,quji} from "./msgs-3602.ts";

type Stage={kind:"sima";actor:number;seq:number};
export type SimaChoice=Stage & ({stage:"accept"}|
  {stage:"select"|"confirm";cards:number[];targets:number[]});

export function offerJun(g:Game){
  const actor=g.turn.seat;
  if(junOwner(g))pick(g,actor,"郡兵 · 摸一张牌",[
    {label:"发动",priority:1,steps:[{kind:"sima",actor,seq:g.sequence,stage:"accept"}]},omit]);
}
export function offerQu(g:Game,actor:number){
  simaStep(g,{kind:"sima",actor,seq:g.sequence,stage:"select",cards:[],targets:[]});
}
export function simaStep(g:Game,e:SimaChoice){
  const {actor,seq}=e;
  if(e.stage==="accept"){
    if(!junbing(g,actor,jun.key,seq,true))throw Error("Expired 郡兵");
    return;
  }
  const p=g.players[actor],x=p.maxHp-p.hp,pool=medicines(g,p);
  if(e.stage==="confirm"){
    if(!quji(g,{...e,key:qu.key}))throw Error("Invalid 去疾");
    return;
  }
  if(!pool.length || g.sequence!==seq)throw Error("Expired 去疾");
  const {cards,targets}=e;
  if(cards.length<x){
    const opts:Option[]=pool.filter(id=>!cards.includes(id)).map(id=>({
      card:id,label:label(g,id),steps:[{...e,cards:[...cards,id]}]}));
    return pick(g,actor,"去疾 · 弃牌 "+cards.length+"/"+x,[...opts,omit]);
  }
  const choices:Option[]=targets.length===x?[]:patients(g).filter(t=>!targets.includes(t))
    .map(t=>targetOption(g.players[t],[{...e,targets:[...targets,t]}]));
  if(targets.length)choices.push({label:"确认",priority:2,steps:[{...e,stage:"confirm"}]});
  pick(g,actor,"去疾 · 选择伤者 "+targets.length+"/"+x,[...choices,omit]);
}
