// SPDX-License-Identifier: GPL-3.0-only
// The credit ledger is produced only by the native damage reducer. It binds
// per-turn history to the positive health/shield debits in each committed move.
// Source attribution originates in the trusted reducer; this is not a claim
// that arbitrary external frame proposals prove the source of a hit.
import type { DamageCredit } from "../model.ts";
export type DamageHistory={sources:readonly number[];credits:readonly DamageCredit[]};
type FrameLike={turn:number;damageHistory?:DamageHistory|null;people:readonly {
  changes:readonly {kind:number;amount:number}[];edits:readonly {kind:number;value:number}[]
}[]};
const nat=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const exact=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
export function validDamageHistory(f:FrameLike):boolean {
  const h=f.damageHistory;
  if(h==null)return true; // old observation: unknown, never a negative guard witness
  const inRange=(s:number)=>nat(s)&&s<f.people.length;
  if(!Array.isArray(h.sources)||!Array.isArray(h.credits)||!h.sources.every(inRange)||
    !h.sources.every((s,i)=>i===0||h.sources[i-1]<s)||
    !h.credits.every(c=>nat(c.turn)&&c.turn>0&&c.turn<=f.turn&&inRange(c.target)&&
      (c.source===null||inRange(c.source))&&nat(c.hp)&&nat(c.shield)&&c.hp+c.shield>0))return false;
  if(f.turn===0&&(h.sources.length||h.credits.length))return false;
  return f.people.every((p,i)=>exact(p.changes.filter(c=>c.kind===0).map(c=>c.amount),
    h.credits.filter(c=>c.target===i&&c.hp>0).map(c=>c.hp))&&
    exact(p.edits.filter(c=>c.kind===3).map(c=>c.value),
    h.credits.filter(c=>c.target===i&&c.shield>0).map(c=>c.shield)));
}
export function damageHistoryMatches(s:FrameLike,t:FrameLike):boolean {
  const before=s.damageHistory,after=t.damageHistory;
  if(!validDamageHistory(t))return false;
  if(!after)return !before;
  if(!before&&s.turn===t.turn)return false;
  if(after.credits.some(c=>c.turn<s.turn))return false;
  const expected=[...new Set([...(s.turn===t.turn?before?.sources??[]:[]),
    ...after.credits.filter(c=>c.turn===t.turn&&c.source!==null).map(c=>c.source!)])].sort((a,b)=>a-b);
  return exact(after.sources,expected);
}
