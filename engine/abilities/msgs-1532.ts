import type {Game,Player} from "../model.ts";
import {statusChange} from "../status.ts";
import {legalActions} from "../rules.ts";
import {discard} from "../movement.ts";
import {detach,emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {drawN,healOne,loseOne} from "./jobs.ts";
import {canTake} from "../ruleset/permissions.ts";
const v="msgs-1532-classic";
export const pair1532={versionKey:v,name:"孙资刘放",faction:"魏",hp:3,gender:"男",revision:41621,
  skills:[v+"/sk-1549",v+"/sk-1550"]} as const;
function ready(g:Game,p:Player,i:0|1){
  const h=p?.general;
  return g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===v && !g.draft && !g.result && p?.life==="alive" && g.turn.seat===p.seat &&
    !!h && "versionKey" in h && h.versionKey===v && has(p,pair1532.skills[i]);
}
function cue(g:Game,actor:number,i:0|1,branchId:string){
  const origin={versionKey:v,skillId:i?"sk-1550":"sk-1549",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:i?"讥谀":"瑰藻",...{origin}});
}
export function mayGui(g:Game,p:Player){
  const cards=g.turn.scraps??[];
  return ready(g,p,0) && g.turn.phase==="end" && !g.turn.skipped.includes("discard") &&
    !g.turn.flags.includes(pair1532.skills[0]) && cards.length>=2 &&
    new Set(cards.map(i=>g.scenario.cards[i].suit)).size===cards.length;
}
export function guizao(g:Game,actor:number,seq:number,choice:"heal"|"draw"|null){
  const p=g.players[actor];
  if(!choice || seq!==g.sequence || !mayGui(g,p) || choice==="heal" && p.hp>=p.maxHp)return false;
  g.turn.flags.push(pair1532.skills[0]);
  cue(g,actor,0,choice);
  g.stack.push(choice==="heal"?healOne(actor):drawN(actor,1));
  return true;
}
const mark=(g:Game,actor:number,id:number)=>"jiyu/"+actor+"/"+["♠","♥","♣","♦"].indexOf(g.scenario.cards[id].suit);
export function blocked1532(g:Game,p:Player,id:number){
  return g.scenario.ranked?.versionKey===v && p.general?.versionKey===v && g.turn.flags.includes(mark(g,p.seat,id));
}
export function jiyuCards(g:Game,target:number){
  return g.players[target].hand.filter(i=>canTake(g,target,target,false,i));
}
export function jiyuTargets(g:Game,p:Player){
  if(!ready(g,p,1) || g.turn.phase!=="play" || g.turn.flags.includes("jiyu/stop"))return [];
  const extra=g.turn.flags.includes(pair1532.skills[1]);
  return g.players.filter(t=>t.life==="alive" && (!extra || !g.turn.flags.includes("jiyu/target/"+t.seat)) &&
    jiyuCards(g,t.seat).length);
}
export function jiyu(g:Game,actor:number,target:number,seq:number,id:number|null){
  const p=g.players[actor],t=g.players[target];
  if(seq!==g.sequence || id==null || !jiyuTargets(g,p).includes(t) || !jiyuCards(g,target).includes(id))return false;
  g.turn.flags.push(pair1532.skills[1],"jiyu/target/"+target,mark(g,actor,id));
  discard(g,id,detach(g,t,id));
  emit(g,{type:"discard",actor:target,card:id});
  const spade=g.scenario.cards[id].suit==="♠";
  cue(g,actor,1,spade?"spade":"lock");
  g.stack.push({kind:"sunLiu",actor,stage:"budget"});
  if(spade){
    statusChange(g,p,"sunLiuFlip",id);
    emit(g,{type:"flip",actor,active:p.faceDown});
    g.stack.push(loseOne(target));
  }
  return true;
}
// Resolve any loss/rescue first, then inspect actual remaining legal play.
export function finishJiyuBudget(g:Game,actor:number){
  const p=g.players[actor];
  if(!ready(g,p,1) || g.turn.phase!=="play" || g.prompt)return;
  // A remaining unblocked dodge, for example, is not a playable card.
  const plays=legalActions({...g,prompt:{kind:"play",actor}});
  if(!plays.some(a=>a.type==="play" && p.hand.includes(a.card) && !blocked1532(g,p,a.card)))
    g.turn.flags.push("jiyu/stop");
}
