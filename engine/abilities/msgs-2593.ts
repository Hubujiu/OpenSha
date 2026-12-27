import type {Action,Game,Player,Prompt,Use} from "../model.ts";
import {isBlack} from "../cards.ts";
import {deck,move,table} from "../movement.ts";
import {draw,emit,remove} from "../zones.ts";
import {has} from "./loadout.ts";
const v="msgs-2593-classic";
export const zhongYao={versionKey:v,name:"钟繇",faction:"魏",hp:3,gender:"男",
  skills:[v+"/sk-2658",v+"/sk-2659"]} as const;
function ready(g:Game,p:Player,i:0|1){
  const h=p?.general;
  return !!(g.scenario.identity || g.scenario.contest==="pairs") && !g.draft && !g.result &&
    !!h && "versionKey" in h && h.versionKey===v && has(p,zhongYao.skills[i]) && p.life==="alive";
}
function cue(g:Game,actor:number,i:0|1,branchId:string){
  const origin={versionKey:v,skillId:i?"sk-2659":"sk-2658",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:i?"佐定":"活墨",...{origin}});
}
const ink:Record<string,string>={"杀":"slash","雷杀":"thunder","火杀":"fire","桃":"peach","酒":"wine","闪":"evade"};
const marker=(actor:number,name:string)=>"huomo/"+actor+"/"+(name.endsWith("杀")?"杀":name);
function material(g:Game,id:number){
  const c=g.scenario.cards[id];
  return !!c && c.family!=="基本" && isBlack(c);
}
export function forms2593(g:Game,p:Player,id:number,q:Prompt){
  if(!ready(g,p,0) || q.actor!==p.seat || !material(g,id) ||
    !(p.hand.includes(id) || Object.values(p.equipment).includes(id)))return [];
  const slash=["杀","火杀","雷杀"];
  const names=q.kind==="play"?[...slash,"桃","酒"]:q.kind==="borrow"?slash:
    q.kind==="rescue"?(q.target===p.seat?["桃","酒"]:["桃"]):q.kind==="evade"?["闪"]:[];
  return names.filter(name=>!g.turn.flags.includes(marker(p.seat,name)));
}
// The standard commit/answer owns the first leg, payment to the table.
// Take that exact payment off the table before any card effect resolves.
export function paid2593(g:Game,a:Action){
  if((a.type!=="play" && a.type!=="respond") || !a.as || !Object.hasOwn(ink,a.as) ||
    a.materials || !ready(g,g.players[a.actor],0) || !material(g,a.card) ||
    g.turn.flags.includes(marker(a.actor,a.as)) || !g.resolving.includes(a.card) ||
    !g.transfers.some(m=>m.id===a.card && m.dst===table && (m.src===3+a.actor*4 || m.src===4+a.actor*4)))return false;
  g.turn.flags.push(marker(a.actor,a.as));
  remove(g.resolving,a.card);
  move(g,a.card,table,deck);
  g.drawPile.push(a.card);
  cue(g,a.actor,0,ink[a.as]);
  return true;
}
export function assist2593(g:Game,actor:number,u:Use,targets:number[]){
  if(!ready(g,g.players[actor],1) || u.actor!==g.turn.seat || actor===u.actor ||
    g.turn.phase!=="play" || u.materials && u.materials.length!==1 ||
    g.scenario.cards[u.card]?.suit!=="♠" || u.judging)return [];
  const safe=(i:number)=>!g.turn.flags.includes("zuoding/hurt/"+i);
  return targets.filter(i=>g.players[i]?.life==="alive" && (safe(actor) || safe(i)));
}
export function zuoding(g:Game,actor:number,u:Use,targets:number[],seq:number,target:number|null){
  if(seq!==g.sequence || target==null || !assist2593(g,actor,u,targets).includes(target))return false;
  cue(g,actor,1,"draw");draw(g,g.players[target],1);
  return true;
}
