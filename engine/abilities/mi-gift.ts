// #45 e029a52 h109b openingB/aidB. Use the live action cursor and native
// turn flags. Offer only prefixes that can still be completed to exactly 13.
import type {Game,Effect,Player} from "../model.ts";
import {receive} from "../movement.ts";
import {detach,draw,pick,emit} from "../zones.ts";
import {heal} from "../damage.ts";
import {owned,label,targetOption,omit} from "./jobs.ts";
import {has} from "./loadout.ts";
import {canGift} from "../ruleset/permissions.ts";
import {pilotMode} from "../contest/pilot.ts";

const mi="msgs-2762-classic";
export const aidKey=mi+"/sk-2772";
function announce(g:Game,p:Player,opening:boolean){
  emit(g,{type:"skill",actor:p.seat,name:opening?"巨贾":"资援",origin:{
    versionKey:mi,skillId:opening?"sk-2773":"sk-2772",sourceId:"printed",branchId:"base"}});
}
export function miDeal(g:Game){
  const p=g.players.find(t=>t.general?.versionKey===mi);
  if(p && pilotMode(g,mi) && has(p,mi+"/sk-2773")){
    announce(g,p,true);
    draw(g,p,p.maxHp);
  }
}
function sum(g:Game,cards:number[]){
  return cards.reduce((n,id)=>n+g.scenario.cards[id].rank,0);
}
function possible(g:Game,ids:number[],left:number){
  return left>=0 && !!(ids.reduce((mask,id)=>mask|(mask<<g.scenario.cards[id].rank),1)&(1<<left));
}
function materials(g:Game,p:Player){
  return owned(p).filter(id=>canGift(g,p.seat,id));
}
export function canAid(g:Game,p:Player){
  return p.general?.versionKey===mi && pilotMode(g,mi) && has(p,aidKey) &&
    g.turn.seat===p.seat && g.turn.phase==="play" && !g.turn.flags.includes(aidKey) &&
    g.players.some(t=>t!==p && t.life==="alive") && possible(g,materials(g,p),13);
}
export function aidMenu(g:Game,e:Extract<Effect,{kind:"selectSkill"}>){
  const {actor,cards}=e,p=g.players[actor],pool=materials(g,p);
  const left=13-sum(g,cards);
  if(!canAid(g,p) || new Set(cards).size!==cards.length || !cards.every(i=>pool.includes(i)) || left<0)
    throw Error("Invalid aid payment");
  const ids=pool.filter(i=>!cards.includes(i));
  if(left)return pick(g,actor,"资援 · 还需 "+left,[...ids.filter(i=>
    possible(g,ids.filter(j=>j!==i),left-g.scenario.cards[i].rank)).map(card=>({
      label:label(g,card),card,steps:[{...e,cards:[...cards,card]}]})),omit]);
  const seats=g.players.filter(t=>t!==p && t.life==="alive");
  if(!e.targets.length)return pick(g,actor,"资援 · 交给",[...seats.map(t=>
    targetOption(t,[{...e,targets:[t.seat]}])),omit]);
  const t=g.players[e.targets[0]];
  if(!seats.includes(t))throw Error("Illegal aid recipient");
  g.turn.flags.push(aidKey);
  announce(g,p,false);
  for(const [i,id] of cards.entries())receive(g,t,id,detach(g,p,id,i===0));
  heal(g,t,1);
}
