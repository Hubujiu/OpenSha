import type { Effect, Game } from "../model.ts";
import { processCard, receive } from "../movement.ts";
import { allowed, canTake, permissions } from "../ruleset/permissions.ts";
import { def, detach, emit, randomIndex, settle } from "../zones.ts";
import { printed } from "./filters.ts";
import { owned, wounds } from "./jobs.ts";
import { has, muted } from "./loadout.ts";
import { wonClash } from "./seizure.ts";

// Identity 3664@38216, 3667@31298, 3668@31302.
export const versionKey="msgs-3664-classic";
export const yang={jiebing:versionKey+"/sk-3667",hannan:versionKey+"/sk-3668"};
const printedSkill={kind:"skill",versionKey,sourceId:"printed"} as const;
export const cues={
  take:{...printedSkill,skillId:"sk-3667",branchId:"take"},
  challenge:{...printedSkill,skillId:"sk-3668",branchId:"challenge"},
} as const;

// Shared two-seat comparison for 扞难 and 势吓. Only persist the sealed
// first choice inside the host's private continuation. Comparison cards go
// through processing, not through the owner's discard action.
export type CompareState={owner:number;turn?:number;phase?:number;pending?:{target:number;first?:number}};
export function compareTargets(g:Game,s:CompareState){
  const p=g.players[s.owner];
  if(g.result!==null || p?.life!=="alive" || !p.hand.length || p.pressure || muted(p) ||
    p.concealed || s.pending || g.turn.seat!==s.owner || g.turn.phase!=="play" ||
    g.turn.skipped.includes("play"))return [];
  return g.players.filter(t=>t!==p && t.life==="alive" && t.hand.length && !has(t,"谦节")).map(t=>t.seat);
}
export function beginCompare(g:Game,s:CompareState,at:number,target:number|null,phase:number){
  if(target==null || at!==g.revision || s.turn===g.turn.number && s.phase===phase ||
    !compareTargets(g,s).includes(target))return false;
  s.turn=g.turn.number;
  s.phase=phase;
  s.pending={target};
  return true;
}
export function compareMenu(g:Game,s:CompareState,viewer:number){
  const q=s.pending;
  if(!q || viewer!==(q.first==null?s.owner:q.target))return [];
  return g.players[viewer].hand.slice();
}
export function seal(g:Game,s:CompareState,at:number,viewer:number,card:number){
  const q=s.pending;
  if(!q || at!==g.revision || !compareMenu(g,s,viewer).includes(card))return;
  if(q.first==null){q.first=card;return {kind:"sealed"} as const}
  const p=g.players[s.owner],t=g.players[q.target],first=q.first;
  if(!p.hand.includes(first) || p.life!=="alive" || t.life!=="alive" || g.result!==null)return;
  const a=printed(g,p,first).rank,b=printed(g,t,card).rank;
  delete s.pending;
  processCard(g,first,detach(g,p,first));
  processCard(g,card,detach(g,t,card));
  emit(g,{type:"reveal",actor:p.seat,card:first});
  emit(g,{type:"reveal",actor:t.seat,card});
  const winner=a===b?null:a>b?p.seat:t.seat;
  const loser=a===b?null:a>b?t.seat:p.seat;
  if(winner!=null && loser!=null && g.scenario.training)
    wonClash(g,winner,loser,a>b?[first,card]:[card,first]);
  settle(g,first);
  settle(g,card);
  return {kind:"compared",winner,loser,target:t.seat} as const;
}

type State=CompareState & {lastHit:number};
export function startYang(owner:number):State{return {owner,lastHit:-1}}
export function hannan(g:Game,s:State,key:string,at:number,target:number|null,phase=g.turn.number){
  if(key===yang.hannan && g.players[s.owner]?.withheld!=="扞难" && beginCompare(g,s,at,target,phase))
    return cues.challenge;
}
export function answer(g:Game,s:State,at:number,viewer:number,card:number){
  const r=seal(g,s,at,viewer,card);
  if(r?.kind!=="compared")return;
  return r.winner==null || r.loser==null?[]:[wounds(r.winner,r.loser)];
}

type Hit={seq:number;target:number;source:number|null;amount:number};
// Trusted post-damage notification, once per wound, not per damage point.
export function donors(g:Game,s:State,key:string,hit:Hit){
  const p=g.players[s.owner];
  if(key!==yang.jiebing || hit.target!==s.owner || hit.amount<=0 || !Number.isSafeInteger(hit.seq) ||
    hit.seq<=s.lastHit || g.result!==null || p?.life!=="alive" || p.concealed || muted(p) ||
    p.withheld==="借兵")return [];
  return g.players.filter(t=>t!==p && t.seat!==hit.source && t.life==="alive" &&
    (t.hand.length && canTake(g,s.owner,t.seat,true,null) ||
     Object.values(t.equipment).some(id=>canTake(g,s.owner,t.seat,true,id)))).map(t=>t.seat);
}
export function jiebing(g:Game,s:State,key:string,hit:Hit,target:number){
  if(!donors(g,s,key,hit).includes(target))return;
  const actor=s.owner,p=g.players[actor],t=g.players[target];
  const pool=owned(t).filter(id=>canTake(g,actor,target,true,t.hand.includes(id)?null:id));
  if(!pool.length)return;
  s.lastHit=hit.seq;
  const card=pool[randomIndex(g,pool.length)];
  receive(g,p,card,detach(g,t,card));
  emit(g,{type:"reveal",actor,card});
  const face=def(g,{card}),e=face.effect,steps:Effect[]=[];
  if(e.kind==="equipment" && !p.disabled?.includes(e.slot) && g.turn.lockedHand!==actor &&
    (p.equipment[e.slot]==null || allowed(g,actor,"@canReplace",face)) &&
    (permissions(g,actor)?.("use",face,{card})??true))
    steps.push({kind:"launch",use:{actor,card,target:null}});
  return {address:cues.take,card,steps};
}
