import type {Game} from "../model.ts";
import {def,draw,emit,pick} from "../zones.ts";
import {has} from "./loadout.ts";

export const versionKey="msgs-2846-classic",skillId="sk-2847",key=versionKey+"/"+skillId;
export const guo2846={name:"郭淮",versionKey,revision:33756,hp:4,gender:"男",faction:"魏",skills:[key]} as const;
function owner(g:Game,actor:number){
  const p=g.players[actor],h=p?.general;
  return g.result===null && !g.draft && g.scenario.ranked?.versionKey===versionKey && g.scenario.contest==="pairs" && g.turn.seat===actor && g.turn.phase==="play" &&
    p?.life==="alive" && h?.name===guo2846.name && "versionKey" in h && h.versionKey===versionKey;
}
// Use the public sequence, never a private card ID. The phase dispatcher
// removes version-prefixed flags at each new play phase.
export function record2846(g:Game){
  const e=g.events.at(-1);
  if(!e || (e.type!=="play" && e.type!=="respond") || e.turn!==g.turn.number ||
    !owner(g,e.actor) || g.turn.flags.includes(key))return;
  if(e.type==="respond" && !["counter","evade"].includes(def(g,e).effect.kind))return;
  const mark=key+"/"+e.seq;
  if(!g.turn.flags.includes(mark))g.turn.flags.push(mark);
}
export function canJingce(g:Game,actor:number){
  return owner(g,actor) && has(g.players[actor],key) && !g.turn.flags.includes(key) &&
    g.turn.flags.filter(f=>f.startsWith(key+"/")).length>=g.players[actor].hp;
}
// The caller supplies the actual end-of-play boundary.
export function jingce(g:Game,actor:number,revision:number,accept:boolean){
  if(g.prompt || g.revision!==revision || !canJingce(g,actor))return false;
  g.turn.flags.push(key);
  if(!accept)return false;
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId:"draw"};
  emit(g,{type:"skill",actor,name:"精策",...{origin}});
  draw(g,g.players[actor],2);
  return true;
}

// Only the ordinary end-of-play action may open the optional paid window.
export type JingceStep={kind:"jingce";actor:number;revision:number;accept:boolean};
export function offerJingce(g:Game,actor:number){
  if(g.prompt || !canJingce(g,actor))return;
  const revision=g.revision+1;
  pick(g,actor,"精策 · 摸两张牌",[
    {label:"摸两张牌",priority:2,steps:[{kind:"jingce",actor,revision,accept:true}]},
    {label:"放弃",priority:0,steps:[{kind:"jingce",actor,revision,accept:false}]}
  ]);
}
