import type { Game } from "../model.ts";
import { distance } from "../rules.ts";
import { heal } from "../damage.ts";
import { muted } from "./loadout.ts";

// BWIKI 1893@34841 / 1894@20548. No legacyName: the old training
// character offers draw/skip choices and also has an unrelated active skill.
export const weiYan = {
  versionKey:"msgs-1893-classic",name:"魏延",version:"经典",
  skills:{"sk-1894":"狂骨"},
} as const;
export const kuangguAddress = {
  versionKey:weiYan.versionKey,kind:"skill",sourceId:"printed",skillId:"sk-1894",branchId:"base",
} as const;

type Snapshot = {
  revision:number; turn:number; sequence:number; target:number; hp:number; gap:number;
};
type Hit = {seq:number; amount:number; done:number};
// One private state per bound seat, copied and restored atomically with Game.
// The host owns all inputs, including the event cursor and per-point ordinal.
// Never add this state to perspective or derive a binding from a display name.
export type KuangguState = {
  versionKey:string; owner:number; pending?:Snapshot; lastSeq?:number; hits:Hit[];
};
function enabled(g:Game,s:KuangguState){
  const p=g.players[s.owner];
  return s.versionKey===weiYan.versionKey && !g.draft && g.result===null &&
    p?.life==="alive" && !p.concealed && !muted(p) && p.withheld!=="狂骨";
}

// Call in damage.ts after shields and armour, immediately before updateVitals.
// Every propagation or redirection uses the actual final victim. No range
// check after damage: dying, equipment loss and distance guards can change it.
export function beforeKuanggu(g:Game,s:KuangguState,source:number|null,target:number){
  if(!enabled(g,s) || source!==s.owner || s.pending || g.players[target]?.life!=="alive")return false;
  s.pending={revision:g.revision,turn:g.turn.number,sequence:g.sequence,target,
    hp:g.players[target].hp,gap:distance(g,s.owner,target)};
  return true;
}

// Immediately after emit(damage), seal one snapshot against the actual log.
// Prevention or cancellation never opens a choice or emits a skill cue.
export function recordKuanggu(g:Game,s:KuangguState){
  const snap=s.pending;
  if(!snap)return false;
  delete s.pending;
  const event=g.events[g.events.length-1];
  if(s.versionKey!==weiYan.versionKey || g.revision!==snap.revision || g.turn.number!==snap.turn ||
    snap.gap>1 || event?.type!=="damage" || event.seq!==snap.sequence+1 || event.seq!==g.sequence ||
    event.seq<=(s.lastSeq??-1) || event.source!==s.owner || event.actor!==snap.target ||
    !Number.isSafeInteger(event.amount) || event.amount<=0 ||
    snap.hp-g.players[snap.target].hp!==event.amount)return false;
  s.lastSeq=event.seq;
  s.hits.push({seq:event.seq,amount:event.amount,done:0});
  return true;
}

// Schedule once per point after damage, allowing normal healing triggers to
// resolve between points. Nested hits settle first. A full HP point is spent
// without drawing cards or producing a false recovery announcement.
export function kuangguPoint(g:Game,s:KuangguState,seq:number,point:number){
  const hit=s.hits[s.hits.length-1];
  if(s.versionKey!==weiYan.versionKey || !hit || hit.seq!==seq || hit.done+1!==point ||
      point>hit.amount || seq>g.sequence)return;
  hit.done=point;
  if(point===hit.amount)s.hits.pop();
  if(!enabled(g,s))return;
  const p=g.players[s.owner],hp=p.hp;
  heal(g,p,1);
  if(p.hp>hp)return kuangguAddress;
}
