import type { Game, GameEvent } from "../model.ts";
import { decide } from "../ruleset/permissions.ts";
import { listens, snapshot } from "../ruleset/core.ts";
import { randomIndex } from "../zones.ts";
import { discardOne, owned } from "./jobs.ts";
import { muted } from "./loadout.ts";
import { beginCompare, seal } from "./msgs-3664.ts";
import type { CompareState } from "./msgs-3664.ts";

// BWIKI 12848@31846, 12853@27886, 12854@24438. The identity print
// prevents damage to the owner only. No faction or hidden role lookup.
export const versionKey="msgs-12848-classic";
export const qian={shixia:versionKey+"/sk-12853",zhenfu:versionKey+"/sk-12854"};
const skill={kind:"skill",sourceId:"printed",versionKey} as const;
export const cues={
  compare:{...skill,skillId:"sk-12853",branchId:"compare"},
  prevent:{...skill,skillId:"sk-12853",branchId:"prevent"},
  shield:{...skill,skillId:"sk-12854",branchId:"shield"},
} as const;
type State=CompareState & {wards:{source:number;opened:number}[];lost?:number;asked?:number};
export function startQian(owner:number):State{return {owner,wards:[]}}
export function shixia(g:Game,s:State,key:string,at:number,target:number|null,phase=g.turn.number){
  if(key===qian.shixia && g.players[s.owner]?.withheld!=="势吓" &&
    beginCompare(g,s,at,target,phase))return cues.compare;
}
export function answer(g:Game,s:State,at:number,viewer:number,card:number){
  const r=seal(g,s,at,viewer,card);
  if(r?.kind!=="compared")return;
  if(r.winner===s.owner){
    s.wards=s.wards.filter(w=>w.source!==r.target);
    s.wards.push({source:r.target,opened:g.turn.number});
    return [];
  }
  // Ties are non-wins. Pick from remaining hand and equipment only.
  const p=g.players[s.owner],book=g.rules.rules,ids=owned(p);
  const v=listens(book,"@discardable")?snapshot(g):null;
  const pool=ids.filter(id=>!v || decide(book,v,"@discardable",s.owner,null,g.scenario.cards[id],1,0,1));
  if(!pool.length)return [];
  return [discardOne(s.owner,pool[randomIndex(g,pool.length)])];
}
export function prevents(s:State,source:number|null,target:number,amount:number){
  return target===s.owner && amount>0 && s.wards.some(w=>w.source===source);
}
export function turnClosed(g:Game,s:State){
  s.wards=s.wards.filter(w=>w.source!==g.turn.seat || w.opened>=g.turn.number);
}

// Only actual discard loss counts. Feed the owner whose card was lost,
// including a card discarded by someone else. A comparison is not a discard.
export function recordLoss(g:Game,s:State,e:GameEvent){
  if(g.turn.seat!==s.owner || e.turn!==g.turn.number)return;
  if(e.type==="discard" && e.actor===s.owner || e.type==="take" && !e.obtain && e.target===s.owner)
    s.lost=g.turn.number;
}
export function zhenfu(g:Game,s:State,key:string,at:number,target:number|null,phase=g.turn.number){
  const p=g.players[s.owner];
  if(key!==qian.zhenfu || g.result!==null || at!==g.revision || p?.life!=="alive" ||
    p.concealed || p.pressure || muted(p) || p.withheld==="镇抚" || g.turn.seat!==s.owner ||
    g.turn.phase!=="end" || g.turn.skipped.includes("end") || s.lost!==g.turn.number ||
    s.asked===phase || target!==null && (target===s.owner || g.players[target]?.life!=="alive"))return;
  s.asked=phase;
  if(target==null)return;
  // The host verifies a +1 status credit before committing this change.
  return {target,amount:1,address:cues.shield} as const;
}
