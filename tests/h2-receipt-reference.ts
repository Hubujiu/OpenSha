import type { Game,Use } from "../engine/model.ts";
import { receive,trash,table } from "../engine/movement.ts";
import { def,remove } from "../engine/zones.ts";
import {phaseActive as active} from "../engine/atomic/staged.ts";
import type { PhaseWindow as Window } from "../engine/atomic/staged.ts";

const key="msgs-2973-classic";
export type Loyalty = Window & {last?:number; quota?:number; boost?:boolean};
export type Ban = {turn:number;actor:number;cards:number[]};
// Engine-owned receipt. Keep the target response even for a virtual dodge
// with no remaining materials. Never accept an arbitrary list from a client.
export type Receipt = {revision:number;seq:number;slash:Use;targets:number[];
  responses:{actor:number;dodge:Use}[]};
export type Choice = {kind:"keep"} | {kind:"take";giveTo?:number} | {kind:"pass";to:number};
export function zhongyong(g:Game,w:Loyalty,ban:Ban,r:Receipt,choice?:Choice){
  const {slash,targets,seq}=r;
  if(!active(g,w,key)||ban.turn!==w.turn||ban.actor!==w.actor||r.revision!==g.revision||
    seq<=(w.last??-1)||slash.actor!==w.actor||def(g,slash).effect.kind!=="attack")return;
  if(!choice){w.last=seq;return;}
  const responses=r.responses.filter(d=>targets.includes(d.actor)&&d.actor===d.dodge.actor&&
    def(g,d.dodge).name==="闪");
  if((responses.length===0)!==(choice.kind==="keep"))return;
  const to=choice.kind==="pass"?choice.to:choice.kind==="take"?choice.giveTo:undefined;
  if(to!==undefined&&(to===w.actor||targets.includes(to)||g.players[to]?.life!=="alive"))return;
  const available=(u:Use)=>(u.materials??[u.card]).filter(c=>g.resolving.includes(c)||g.discardPile.includes(c));
  const dodge=responses.flatMap(d=>available(d.dodge));
  const attack=available(slash);
  const cards=choice.kind==="keep"?attack:dodge;
  const gift=choice.kind==="take"&&to!==undefined?attack:[];
  const all=[...cards,...gift];
  if(!cards.length||new Set(all).size!==all.length||choice.kind==="take"&&to!==undefined&&!gift.length)return;
  function give(c:number,seat:number){
    const onTable=g.resolving.includes(c);
    remove(onTable?g.resolving:g.discardPile,c);
    receive(g,g.players[seat],c,onTable?table:trash);
    if(seat===w.actor)ban.cards.push(c);
  }
  w.last=seq;
  for(const c of cards)give(c,choice.kind==="pass"?choice.to:w.actor);
  if(choice.kind==="pass"){
    w.quota=(w.quota??0)+1;
    w.boost=true;
  }else if(to!==undefined)for(const c of gift)give(c,to);
  return gift.length?"gift":choice.kind;
}
export function permitsUse(g:Game,b:Ban,u:Use){
  return b.actor!==u.actor||b.turn!==g.turn.number||!(u.materials??[u.card]).some(c=>b.cards.includes(c));
}
export function slashLimitBonus(g:Game,w:Loyalty){
  return active(g,w,key)?w.quota??0:0;
}
export function nextSlash(g:Game,w:Loyalty,u:Use){
  if(!active(g,w,key)||!w.boost||w.actor!==u.actor||def(g,u).effect.kind!=="attack")return;
  u.bonus=(u.bonus??0)+1;
  w.boost=false;
}
