import type { Game, Use } from "../../model.ts";
import { distance } from "../../rules.ts";
import { def, draw } from "../../zones.ts";
import { cost, payment } from "../payment.ts";
import { owned } from "../jobs.ts";

// Trusted adapter creates one private window per phase, including extra phases.
// Persist alongside the match, never in the public projection.
export type Window = {
  versionKey:string; actor:number; turn:number; openingRevision:number;
  closed?:boolean; reduction?:number; useSeq?:number; settled?:boolean;
};
export function active(g:Game,w:Window,key:string){
  return w.versionKey===key && g.turn.number===w.turn && g.turn.phase==="play" &&
    g.turn.seat===w.actor && g.players[w.actor]?.life==="alive";
}
const key="msgs-12409-classic";
export function benxi(g:Game,w:Window,cards:number[]){
  if(!active(g,w,key)||w.closed||g.revision!==w.openingRevision)return false;
  const pool=owned(g.players[w.actor]);
  if(new Set(cards).size!==cards.length||cards.some(id=>!pool.includes(id)))return false;
  w.closed=true;
  if(!cards.length)return false;
  payment(g,cost(w.actor,"奔袭",cards));
  w.reduction=cards.length;
  return true;
}
export function gap(g:Game,w:Window,to:number){
  const base=distance(g,w.actor,to);
  if(g.raid===w)return base;
  return w.actor!==to && active(g,w,key)?Math.max(1,base-(w.reduction??0)):base;
}
// Invoke for EVERY committed use. legal contains the host's eligible seats
// after prohibitions. Reject the whole proposal on an invalid addition.
export function extend(g:Game,w:Window,u:Use,seq:number,extra:number[],legal:readonly number[]){
  if(!active(g,w,key)||u.actor!==w.actor||!w.reduction||w.useSeq!==undefined)return false;
  const {family,effect}=def(g,u);
  if(family!=="基本"&&family!=="锦囊")return false;
  // Borrow carries a subordinate victim in extra[0]. Global uses rebuild
  // their target list from seat order. Neither accepts flat additions.
  if(extra.length && (effect.kind==="borrow" || effect.kind==="harvest" ||
    effect.kind==="massHeal" || effect.kind==="invasion" ||
    (effect.kind==="attack" || effect.kind==="program") && effect.aim==="allOthers"))return false;
  if(extra.length>w.reduction||new Set(extra).size!==extra.length||extra.some(t=>
    t===u.actor||t===u.target||u.extra?.includes(t)||!legal.includes(t)||
    g.players[t]?.life!=="alive"||gap(g,w,t)!==1))return false;
  w.useSeq=seq;
  if(extra.length)u.extra=[...(u.extra??[]),...extra];
  return true;
}
export function finish(g:Game,w:Window,seq:number,damageDealt:number){
  if(!active(g,w,key)||w.useSeq!==seq||w.settled)return false;
  w.settled=true;
  if(damageDealt>0)draw(g,g.players[w.actor],5);
  return true;
}
