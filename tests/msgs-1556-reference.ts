import { isBlack } from "../engine/cards.ts";
import type { Action,Game } from "../engine/model.ts";
import { discard } from "../engine/movement.ts";
import { distance } from "../engine/rules.ts";
import { canTake } from "../engine/ruleset/permissions.ts";
import { detach,draw,emit } from "../engine/zones.ts";
import { printed } from "../engine/abilities/filters.ts";
import { muted } from "../engine/abilities/loadout.ts";

// BWIKI 1556@35820, classic sections 4778@22031 and 4780@21148.
export const jieMadai={name:"界马岱",version:"经典",versionKey:"msgs-1556-classic",
  skills:{"sk-4778":"马术","sk-4780":"潜袭"}} as const;
const base={kind:"skill",sourceId:"printed",versionKey:jieMadai.versionKey} as const;
export const cues={
  ride:{...base,skillId:"sk-4778",branchId:"ride"},
  ambush:{...base,skillId:"sk-4780",branchId:"ambush"},
} as const;
export type DaiState={actor:number;versionKey:string;phase:number;
  pending?:{turn:number;black?:boolean};ban?:{turn:number;target:number;black:boolean}};
export function bindDai(versionKey:string,actor:number):DaiState{
  if(versionKey!==jieMadai.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 界马岱");
  return {versionKey,actor,phase:-1};
}
function ready(g:Game,s:DaiState){
  return s.versionKey===jieMadai.versionKey&&g.turn.phase==="prepare"&&g.turn.seat===s.actor&&
    !g.turn.skipped.includes("prepare")&&g.players[s.actor]?.life==="alive"&&g.result===null;
}
// Adapt the outward-only floor from 1541's distanceB. The integrated
// host already includes 马术 in distance(), so never stack this discount.
export function daiDistance(g:Game,s:DaiState,to:number,native=false){
  const d=distance(g,s.actor,to),p=g.players[s.actor];
  return !native&&s.versionKey===jieMadai.versionKey&&to!==s.actor&&p?.life==="alive"&&
    !p.concealed&&!muted(p)&&p.withheld!=="马术"?Math.max(1,d-1):d;
}
export function openQianxi(g:Game,s:DaiState,at:number,accept:boolean,phase=g.turn.number){
  const p=g.players[s.actor];
  if(!ready(g,s)||s.pending||p.concealed||p.pressure||muted(p)||p.withheld==="潜袭"||
    at!==g.revision||!Number.isSafeInteger(phase)||phase<=s.phase||typeof accept!=="boolean")return;
  s.phase=phase;
  if(!accept)return;
  draw(g,p,1);
  s.pending={turn:g.turn.number};
  if(!qianxiCosts(g,s,s.actor).length)delete s.pending;
  return cues.ambush;
}
export function qianxiCosts(g:Game,s:DaiState,viewer:number){
  if(!ready(g,s)||viewer!==s.actor||s.pending?.turn!==g.turn.number||s.pending.black!==undefined)return [];
  const p=g.players[viewer];
  return [...p.hand,...Object.values(p.equipment)].filter(id=>canTake(g,viewer,viewer,false,id));
}
export function payQianxi(g:Game,s:DaiState,at:number,actor:number,card:number){
  if(at!==g.revision||!s.pending||!qianxiCosts(g,s,actor).includes(card))return false;
  const p=g.players[actor];
  s.pending.black=isBlack(printed(g,p,card));
  discard(g,card,detach(g,p,card,true,"discard"));
  emit(g,{type:"discard",actor,card});
  return true;
}
// Recalculate after payment, since the discarded card could be a mount.
export function qianxiTargets(g:Game,s:DaiState,native=false){
  if(!ready(g,s)||s.pending?.turn!==g.turn.number||s.pending.black===undefined)return [];
  return g.players.filter(t=>t.life==="alive"&&t.seat!==s.actor&&daiDistance(g,s,t.seat,native)===1).map(t=>t.seat);
}
export function chooseQianxi(g:Game,s:DaiState,at:number,actor:number,target:number|null,native=false){
  const w=s.pending;
  if(!ready(g,s)||at!==g.revision||actor!==s.actor||w?.turn!==g.turn.number||w.black===undefined)return false;
  const seats=qianxiTargets(g,s,native);
  if(target===null?seats.length!==0:!seats.includes(target))return false;
  if(target!==null)s.ban={turn:w.turn,target,black:w.black};
  delete s.pending;
  return true;
}
// This is a card use/response gate, not a hand lock. Mixed materials are
// colorless. A response conversion uses its materials, not a template suit.
export function qianxiAllowed(g:Game,s:DaiState,a:Action){
  const b=s.ban;
  if(s.versionKey!==jieMadai.versionKey||!b||b.turn!==g.turn.number||b.target!==a.actor||
    (a.type!=="play"&&a.type!=="respond"))return true;
  const ids=a.materials??[a.card],p=g.players[a.actor];
  return !ids.length||!ids.every(id=>isBlack(printed(g,p,id))===b.black);
}
