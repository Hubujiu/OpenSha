import type { Nature } from "../cards.ts";
import type { Effect, Game, Phase } from "../model.ts";
import { loseOne } from "./jobs.ts";
import { muted } from "./loadout.ts";

// Identity 5366@37596, 5369@37595, 5370@34557. 金 5368@21495
// https://wiki.biligame.com/msgs/%E9%87%91 (current six, not the old five).
export const versionKey="msgs-5366-classic";
export const song={yijin:versionKey+"/sk-5369",guanzong:versionKey+"/sk-5370"};
const skill={kind:"skill",versionKey,sourceId:"printed"} as const;
export const cues={
  treasury:{...skill,skillId:"sk-5369",branchId:"treasury"},
  grant:{...skill,skillId:"sk-5369",branchId:"grant"},
  ruin:{...skill,skillId:"sk-5369",branchId:"ruin"},
  provoke:{...skill,skillId:"sk-5370",branchId:"provoke"},
} as const;
export const gold=["膴仕","厚任","通神","金迷","贾凶","拥蔽"] as const;
type Gold=typeof gold[number];
type Held={seat:number;gold:Gold;given:number;penalty?:number;playSkipped?:boolean;
  discardSkipped?:boolean;drawPending?:boolean;drawSkipped?:boolean};
type State={owner:number;reserve:Gold[];started:boolean;held:Held[];
  gave?:number;used?:number;doomed?:boolean};
export function startSong(owner:number):State{
  return {owner,reserve:[],held:[],started:false};
}
function active(g:Game,s:State,key:string){
  const p=g.players[s.owner],locked=key===song.yijin;
  return g.result===null && p?.life==="alive" && !p.concealed && !muted(p) &&
    (locked || !p.pressure) && p.withheld!==(locked?"亿金":"惯纵");
}
export function treasury(g:Game,s:State,key:string){
  if(key!==song.yijin || s.started || g.turn.number!==0 || !active(g,s,key))return;
  s.started=true;
  s.reserve=gold.slice();
  return cues.treasury;
}
export function turnStart(g:Game,s:State,key:string){
  if(key!==song.yijin || !s.started || !active(g,s,key) || g.turn.seat!==s.owner ||
    s.reserve.length || s.doomed || g.turn.phase!=="prepare" || g.turn.number<=(s.gave??0))return;
  s.doomed=true;
  // Requires a direct-death certificate, not damage, HP loss or rescue.
  return {kind:"death",target:s.owner,source:null,address:cues.ruin} as const;
}
export function heldBy(s:State,seat:number){
  return s.held.find(m=>m.seat===seat);
}
function play(g:Game,s:State,key:string){
  return active(g,s,key) && !s.doomed && g.turn.seat===s.owner &&
    g.turn.phase==="play" && !g.turn.skipped.includes("play");
}
export function grant(g:Game,s:State,key:string,at:number,target:number,item:Gold,phase=g.turn.number){
  if(key!==song.yijin || !play(g,s,key) || at!==g.revision || s.gave===phase ||
    target===s.owner || g.players[target]?.life!=="alive" || heldBy(s,target) ||
    !s.reserve.includes(item))return;
  s.gave=phase;
  s.reserve.splice(s.reserve.indexOf(item),1);
  s.held.push({seat:target,gold:item,given:g.turn.number});
  return cues.grant;
}

// All recipient modifiers are independent of the donor after transfer.
export function modifiers(g:Game,s:State,seat:number){
  const m=heldBy(s,seat),own=g.turn.seat===seat;
  return {extraDraw:own && m?.gold==="膴仕" && g.turn.phase==="draw"?4:0,
    extraSlash:own && m?.gold==="膴仕" && g.turn.phase==="play"?1:0,
    handDelta:own && m?.gold==="贾凶" && m.penalty===g.turn.number?-3:0};
}
export function prevents(s:State,target:number,nature:Nature){
  return nature!=="thunder" && heldBy(s,target)?.gold==="通神";
}

// Before entering a phase. 拥蔽 is armed only by a real preparation.
export function skipNext(g:Game,s:State,phase:Phase){
  const m=heldBy(s,g.turn.seat);
  if(!m)return false;
  if(m.gold==="金迷"){
    if(phase==="play" && !m.playSkipped)return m.playSkipped=true;
    if(phase==="discard" && !m.discardSkipped)return m.discardSkipped=true;
  }
  if(m.gold==="拥蔽" && m.drawPending && !m.drawSkipped && phase==="draw")return m.drawSkipped=true;
  return false;
}
export function phaseStart(g:Game,s:State){
  const {seat,phase,skipped,number}=g.turn,m=heldBy(s,seat);
  if(!m || skipped.includes(phase))return;
  if(m.gold==="拥蔽" && phase==="prepare")m.drawPending=true;
  if(m.gold==="贾凶" && phase==="play" && m.penalty!==number){
    m.penalty=number;
    return loseOne(seat);
  }
}
export function closeTurn(g:Game,s:State):Effect|undefined{
  const m=heldBy(s,g.turn.seat);
  if(!m || g.turn.number<=m.given)return;
  s.held=s.held.filter(x=>x!==m);
  if(m.gold==="厚任" && g.players[m.seat].life==="alive")
    return {kind:"heal",actor:m.seat,amount:3};
}
export function guanzong(g:Game,s:State,key:string,at:number,pair:[number,number]|null,phase=g.turn.number){
  if(!pair || key!==song.guanzong || !play(g,s,key) || at!==g.revision || phase===s.used)return;
  const [source,actor]=pair;
  if(source===actor || pair.some(t=>t===s.owner || g.players[t]?.life!=="alive"))return;
  s.used=phase;
  // Virtual damage goes directly to the post-damage window. No HP,
  // armor, chained damage or dying checks are consumed here.
  const step:Effect={kind:"afterDamage",source,actor,amount:1};
  return {address:cues.provoke,step};
}
