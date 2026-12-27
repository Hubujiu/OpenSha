import type { Suit } from "../cards.ts";
import type { DamageEffect,Game,Use } from "../model.ts";
import { receive } from "../movement.ts";
import { canTake } from "../ruleset/permissions.ts";
import { dispatch } from "../triggers.ts";
import { def,detach,emit,randomIndex } from "../zones.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";

// Current BWIKI 13224@37545, 13226@25070, 13228@25072.
export const guonvwang={name:"郭女王",versionKey:"msgs-13224-classic",version:"经典",
  skills:{"sk-13226":"易宠","sk-13228":"诬诽"}} as const;
const printedSkill={kind:"skill",versionKey:guonvwang.versionKey,sourceId:"printed"} as const;
export const cues={
  mark:{...printedSkill,skillId:"sk-13226",branchId:"mark"},
  redirect:{...printedSkill,skillId:"sk-13226",branchId:"redirect"},
  blame:{...printedSkill,skillId:"sk-13228",branchId:"blame"},
  punish:{...printedSkill,skillId:"sk-13228",branchId:"punish"},
} as const;
export type QueenState={actor:number;versionKey:string;phase:number;hit:number;
  bird?:{target:number;suit:Suit;turn:number;spent:boolean}};
export function bindQueen(versionKey:string,actor:number):QueenState{
  if(versionKey!==guonvwang.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 郭女王");
  return {actor,versionKey,phase:-1,hit:-1};
}
function enabled(g:Game,s:QueenState,name:string){
  const p=g.players[s.actor];
  return s.versionKey===guonvwang.versionKey&&p?.life==="alive"&&g.result===null&&
    !p.concealed&&!p.pressure&&!muted(p)&&p.withheld!==name;
}
export function expireBird(g:Game,s:QueenState){
  const b=s.bird;
  if(b&&(g.players[b.target]?.life==="dead"||g.players[s.actor].life==="dead"||
    g.turn.seat===s.actor&&g.turn.number>b.turn))delete s.bird;
}
// Randomize only among matching hidden hand cards; the command never
// accepts a chosen private ID. Move all matching gear in the same batch.
export function yichong(g:Game,s:QueenState,at:number,target:number|null,suit:Suit,phase=g.turn.number){
  expireBird(g,s);
  if(!enabled(g,s,"易宠")||at!==g.revision||g.turn.seat!==s.actor||g.turn.phase!=="prepare"||
    g.turn.skipped.includes("prepare")||!Number.isSafeInteger(phase)||phase<=s.phase||
    !["♠","♣","♥","♦"].includes(suit)||target!==null&&(target===s.actor||g.players[target]?.life!=="alive"))return;
  s.phase=phase;
  if(target===null)return;
  const actor=s.actor,p=g.players[actor],t=g.players[target];
  const matching=(id:number)=>printed(g,t,id).suit===suit;
  const ids=Object.values(t.equipment).filter(id=>matching(id)&&canTake(g,actor,target,true,id));
  const hand=canTake(g,actor,target,true,null)?t.hand.filter(matching):[];
  if(hand.length)ids.push(hand[randomIndex(g,hand.length)]);
  for(const id of ids){
    const card=t.hand.includes(id)?null:id;
    receive(g,p,id,detach(g,t,id,id===ids[0]),false);
    emit(g,{type:"take",actor,target,obtain:true,card});
  }
  s.bird={turn:g.turn.number,target,suit,spent:false};
  if(ids.length)dispatch(g,{point:"获得牌后",actor,amount:ids.length});
  return cues.mark;
}
// Replacement hook before a recipient's gain. The mark remains live for
// 诬诽 after the single gain replacement is spent.
export function intercept(g:Game,s:QueenState,target:number,card:number){
  expireBird(g,s);
  const b=s.bird;
  if(!b||b.spent||target!==b.target||!enabled(g,s,"易宠")||g.scenario.cards[card]?.suit!==b.suit)return;
  b.spent=true;
  return cues.redirect;
}
// The host supplies the original designated seats, not the eventual
// damaged subset. Only a confirmed damage packet from this use qualifies.
export function blame(g:Game,s:QueenState,u:Use,targets:readonly number[],e:DamageEffect){
  expireBird(g,s);
  const b=s.bird;
  if(!b||!enabled(g,s,"诬诽")||u.actor!==s.actor||e.source!==u.actor||
    e.card!==u.card||e.damage<=0||!targets.length||targets.some(t=>!g.players[t])||
    new Set(targets).size!==targets.length)return;
  const effect=def(g,u).effect,slash=effect.kind==="attack"&&effect.aim==="other";
  if(targets.length===1?targets[0]===b.target:slash)return;
  return {address:cues.blame,effect:{...e,source:b.target}};
}
export function punish(g:Game,s:QueenState,seq:number,target:number,amount:number,accept:boolean){
  expireBird(g,s);
  const b=s.bird;
  if(!b||!enabled(g,s,"诬诽")||target!==s.actor||!Number.isSafeInteger(seq)||seq<=s.hit||
    !Number.isSafeInteger(amount)||amount<1||g.players[b.target].hp<=3)return;
  s.hit=seq;
  if(!accept)return;
  g.stack.push({kind:"damage",source:null,target:b.target,damage:1,nature:"normal",spread:false});
  return cues.punish;
}
