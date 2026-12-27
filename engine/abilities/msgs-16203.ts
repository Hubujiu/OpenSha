import type { Effect, Game, Use } from "../model.ts";
import { deck, discard, processCard, receive, table } from "../movement.ts";
import { def, emit, remove, takeTop } from "../zones.ts";
import { dispatch } from "../triggers.ts";

// BWIKI 16203@41638. Fort only. No legacyName or identity alias.
export const yueying = {
  versionKey:"msgs-16203-classic", name:"工神月英", version:"经典",
  skills:{"sk-16204":"工神","sk-16206":"智囊","sk-16207":"精妙"},
} as const;
type Skill = keyof typeof yueying.skills;
const versionKey=yueying.versionKey;
function cue(skillId:Skill,branchId:string) {
  // The host publishes this address only after the action is committed.
  return {versionKey,skillId,kind:"skill",sourceId:"printed",branchId} as const;
}

// The trusted selection adapter owns this private, serializable state.
// No equipment, current shield count or displayed name can grant a skill.
export type FortOwner = {
  owner:number; versionKey:string;
  prepared?:number; ended?:number; lastCounter?:number;
  revealed?:number[];
};
function machine(g:Game,s:number){
  // Same two rotated machine seats as engine/contest/opening.ts.
  return s===g.first || s===(g.first+4)%8;
}
function active(g:Game,w:FortOwner,revision:number){
  const p=g.players[w.owner];
  return g.scenario.contest==="fort" && !!g.contest && !g.draft && g.result===null &&
    g.revision===revision && w.versionKey===versionKey && p?.life==="alive" &&
    !p.silenced && !p.concealed && !machine(g,w.owner);
}
function phase(g:Game,w:FortOwner,revision:number,name:"prepare"|"end"){
  return active(g,w,revision) && g.turn.number>0 && g.turn.seat===w.owner &&
    g.turn.phase===name && !g.turn.skipped.includes(name);
}

// End phase, one optional target. Return effects to the ordinary resolver:
// fire goes through armour/links/rescue, healing is capped by max HP.
export function gongshen(g:Game,w:FortOwner,revision:number,target:number|null){
  if(!phase(g,w,revision,"end") || w.ended===g.turn.number || w.revealed)return;
  if(target===null){w.ended=g.turn.number;return;}
  const q=g.players[target];
  if(!machine(g,target) || q?.life!=="alive")return;
  const repair=q.team===g.players[w.owner].team;
  if(repair && q.hp>=q.maxHp)return;
  w.ended=g.turn.number;
  const effect:Effect=repair?{kind:"heal",actor:target,amount:1}:
    {kind:"damage",source:w.owner,target,damage:1,nature:"fire",spread:false};
  return {address:cue("sk-16204",repair?"repair":"fire"),effect};
}

// Preparation has two distinct decisions. Never reveal a preview to the
// deciding client. The host suspends the phase until distribution finishes.
export function zhinang(g:Game,w:FortOwner,revision:number,accept:boolean){
  if(!phase(g,w,revision,"prepare") || w.prepared===g.turn.number || w.revealed)return;
  w.prepared=g.turn.number;
  if(!accept)return;
  const cards:number[]=[];
  for(let i=0;i<3;i++){
    const id=takeTop(g);
    if(id===null)break;
    processCard(g,id,deck);
    cards.push(id);
    emit(g,{type:"reveal",actor:w.owner,card:id});
  }
  if(!cards.length)return;
  w.revealed=cards;
  return cue("sk-16206","reveal");
}

export function distribute(g:Game,w:FortOwner,revision:number,to:number|null){
  const cards=w.revealed;
  if(!cards || !phase(g,w,revision,"prepare") || w.prepared!==g.turn.number ||
    cards.length>3 || !cards.length || new Set(cards).size!==cards.length ||
    cards.some(c=>!g.resolving.includes(c)))return;
  const nonBasic=cards.filter(c=>g.scenario.cards[c].family!=="基本");
  if(to!==null && (!nonBasic.length || g.players[to]?.life!=="alive" ||
      g.players[to].team!==g.players[w.owner].team))return;
  delete w.revealed;
  // Declining the gift leaves all revealed cards for normal processing
  // cleanup. The wiki has no separate ruling for this cancellation.
  for(const id of cards){
    remove(g.resolving,id);
    if(to!==null && nonBasic.includes(id))receive(g,g.players[to],id,table,false);
    else discard(g,id,table);
  }
  if(to!==null){
    dispatch(g,{point:"获得牌后",actor:to,amount:nonBasic.length});
    return cue("sk-16206","give");
  }
}

// Once at the end of a settled counter chain (followCounter, no seats
// remaining). seq is the host's monotonic resolution ordinal, not a card ID.
// Last counter resolves first. Every second one back was itself cancelled.
export function jingmiao(g:Game,w:FortOwner,revision:number,seq:number,chain:readonly Use[]){
  if(!active(g,w,revision) || !Number.isSafeInteger(seq) || seq<=(w.lastCounter??-1) ||
    !chain.length || chain.some(u=>!g.players[u.actor] || def(g,u).name!=="无懈可击"))return;
  w.lastCounter=seq;
  const hits:{address:ReturnType<typeof cue>;effect:Effect}[]=[];
  for(let i=chain.length-1;i>=0;i-=2){
    const actor=chain[i].actor,q=g.players[actor];
    if(q.team!==g.players[w.owner].team && q.life==="alive")
      hits.push({address:cue("sk-16207","base"),effect:{kind:"loseHp",target:actor,amount:1}});
  }
  return hits;
}
