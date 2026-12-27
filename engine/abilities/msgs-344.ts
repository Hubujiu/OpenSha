import type { DamageEffect,Game } from "../model.ts";
import { isBlack } from "../cards.ts";
import { deck,processCard } from "../movement.ts";
import { draw,emit,takeTop } from "../zones.ts";
import { heal } from "../damage.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";

// 344@37605, 345@25851, 348@25852. Identity, no per-death discard cost.
export const yangHuiyu={name:"羊徽瑜",version:"经典",versionKey:"msgs-344-classic",
  skills:{"sk-345":"弘仪","sk-348":"劝封"}} as const;
const base={versionKey:yangHuiyu.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  mark:{...base,skillId:"sk-345",branchId:"mark"},
  red:{...base,skillId:"sk-345",branchId:"red"},
  black:{...base,skillId:"sk-345",branchId:"black"},
  inherit:{...base,skillId:"sk-348",branchId:"inherit"},
  rescue:{...base,skillId:"sk-348",branchId:"rescue"},
} as const;
type Skill={key:string;lord:boolean;seat:number};
export type YangState={
  owner:number;versionKey:string;marks:number[];
  phase?:{seq:number;turn:number;used:boolean};lastTurn?:number;
  lastHit?:number;pending?:{id:number;hit:DamageEffect;card:number};
  lastOffer?:number;spent?:boolean;inherited?:string[];
};
function enabled(g:Game,s:YangState,skill:"弘仪"|"劝封"){
  const p=g.players[s.owner];
  return s.versionKey===yangHuiyu.versionKey && p && g.turn.number>0 && !g.draft &&
    g.result===null && p.life!=="dead" && !p.concealed && !muted(p) && !p.pressure &&
    p.withheld!==skill && (skill!=="弘仪" || (!s.inherited && p.life==="alive"));
}
// Turn start, including an extra turn or skipped preparation.
export function yangTurn(g:Game,s:YangState){
  const e=g.events[g.events.length-1];
  if(s.versionKey!==yangHuiyu.versionKey || e?.type!=="turn" || e.actor!==s.owner ||
      e.turn!==g.turn.number || e.seq!==g.sequence || e.seq<=(s.lastTurn??-1))return;
  s.lastTurn=e.seq;
  s.marks=[];
  delete s.phase;
}
export function yangPhase(g:Game,s:YangState){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"弘仪") || e?.type!=="phase" || e.actor!==s.owner || e.phase!=="play" ||
      e.turn!==g.turn.number || e.seq!==g.sequence || e.seq<=(s.phase?.seq??-1) ||
      g.turn.seat!==s.owner || g.turn.phase!=="play" || g.turn.skipped.includes("play"))return;
  s.phase={seq:e.seq,turn:e.turn,used:false};
  return e.seq;
}
export function hongyi(g:Game,s:YangState,actor:number,revision:number,target:number|null){
  const phase=s.phase;
  if(target===null || target===actor || actor!==s.owner || revision!==g.revision ||
      !enabled(g,s,"弘仪") || g.players[target]?.life!=="alive" || !phase || phase.used ||
      phase.turn!==g.turn.number || g.turn.phase!=="play" || g.turn.seat!==actor || g.turn.skipped.includes("play"))return;
  phase.used=true;
  if(!s.marks.includes(target))s.marks.push(target);
  return cues.mark;
}
// Trusted pre-damage boundary. A single judgement per damage event, not
// per point. The host handles retrials and disposal of the final judgement.
export function hongyiReveal(g:Game,s:YangState,hitId:number,hit:DamageEffect){
  if(!enabled(g,s,"弘仪") || s.pending || !Number.isSafeInteger(hitId) || hitId<=(s.lastHit??-1) ||
      hit.source===null || !s.marks.includes(hit.source) || g.players[hit.source]?.life!=="alive" ||
      g.players[hit.target]?.life!=="alive" || hit.damage<=0)return;
  s.lastHit=hitId;
  const card=takeTop(g);
  if(card===null)return;
  processCard(g,card,deck);
  s.pending={id:hitId,hit:{...hit},card};
  return card;
}
export function hongyiJudge(g:Game,s:YangState,hitId:number,hit:DamageEffect,card:number){
  const q=s.pending;
  if(s.versionKey!==yangHuiyu.versionKey || !q || q.id!==hitId || !g.resolving.includes(card) ||
      (q.card!==card && g.resolving.includes(q.card)) || hit.source===null || q.hit.source!==hit.source ||
      q.hit.target!==hit.target || q.hit.damage!==hit.damage || g.result!==null)return;
  delete s.pending;
  emit(g,{type:"judge",actor:hit.source,name:"弘仪",card});
  if(isBlack(printed(g,g.players[hit.source],card)))
    return {address:cues.black,effect:hit.damage===1?null:{...q.hit,damage:hit.damage-1}};
  draw(g,g.players[hit.target],1);
  return {address:cues.red,effect:q.hit};
}

// Isolated simulation only. The main kernel has no promotion instruction
// authorizing 劝封; never submit this fork as a certified identity transition.
// Registry supplies the dead card's complete printed grant descriptors.
// Inherited keys are private bindings for the adapter, never caption grants.
export function quanfeng(g:Game,s:YangState,actor:number,revision:number,accept:boolean,skills?:readonly Skill[]){
  const e=g.events[g.events.length-1],p=g.players[actor];
  if(!enabled(g,s,"劝封") || s.spent || actor!==s.owner || revision!==g.revision ||
      (e?.type!=="death" && e?.type!=="dying") || e.turn!==g.turn.number ||
      e.seq!==g.sequence || e.seq<=(s.lastOffer??-1))return;
  const death=e.type==="death";
  if(death?(e.actor===actor || g.players[e.actor]?.life!=="dead" || !enabled(g,s,"弘仪")):
      (e.actor!==actor || p.life!=="dying" || p.hp>0))return;
  if(death && accept && (!skills || skills.some(k=>k.seat!==e.actor ||
      typeof k.lord!=="boolean" || !/^msgs-\d+-classic\/sk-\d+$/.test(k.key))))return;
  s.lastOffer=e.seq;
  if(!accept)return;
  s.spent=true;
  if(death){
    s.inherited=[...new Set(skills!.filter(k=>!k.lord).map(k=>k.key))];
    s.marks=[];
    delete s.phase;
  }
  const amount=death?1:2;
  p.maxHp+=amount;
  emit(g,{type:"gainMaxHp",actor,amount});
  heal(g,p,death?1:4);
  return death?cues.inherit:cues.rescue;
}
