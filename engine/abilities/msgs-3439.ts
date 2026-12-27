import type { Effect, Game, Use } from "../model.ts";
import { distance } from "../rules.ts";
import { allowed, canGift, permissions } from "../ruleset/permissions.ts";
import { def, emit } from "../zones.ts";
import { drawN, owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

// BWIKI 3439@38931 (including the self-target FAQ), 3440@38859.
export const versionKey="msgs-3439-classic";
export const kangkai=versionKey+"/sk-3440";
export const cues={
  assist:{kind:"skill",sourceId:"printed",versionKey,skillId:"sk-3440",branchId:"assist"},
} as const;

// E1 authorizes the owner and calls once after each slash target is confirmed.
export function canKangkai(g:Game,owner:number,u:Use){
  const p=g.players[owner],target=u.target;
  if(g.result!==null || !p || p.life!=="alive" || p.concealed || p.pressure ||
    muted(p) || p.withheld==="慷忾" || target==null || target===u.actor ||
    g.players[target]?.life!=="alive" || !g.scenario.cards[u.card])return false;
  const e=def(g,u).effect;
  return e.kind==="attack" && e.aim==="other" && (target===owner || distance(g,owner,target)<=1);
}

// Enumerate only in the donor's private window after the draw settles.
export function giftCards(g:Game,owner:number,target:number):number[]{
  if(g.result!==null || owner===target || g.players[owner]?.life!=="alive" ||
    g.players[target]?.life!=="alive")return [];
  return owned(g.players[owner]).filter(id=>canGift(g,owner,id));
}
export function canEquipGift(g:Game,target:number,card:number){
  const p=g.players[target],face=g.scenario.cards[card];
  if(g.result!==null || p?.life!=="alive" || !p.hand.includes(card) ||
    face?.effect.kind!=="equipment" || g.turn.lockedHand===target)return false;
  const slot=face.effect.slot;
  return !p.disabled?.includes(slot) && (p.equipment[slot]==null || allowed(g,target,"@canReplace",face)) &&
    (permissions(g,target)?.("use",face,{card})??true);
}

// Persist the pending step privately. seq identifies one target event,
// not the entire multi-target use. Bind replies to prompt revision and actor.
type State={owner:number;last:number;pending?:
  {kind:"give";target:number}|{kind:"reveal"|"equip";target:number;card:number}};
type Reply={key:string;seq:number;actor:number;at:number};
export function startAng(owner:number):State{return {owner,last:-1}}
function valid(g:Game,r:Reply,actor:number){
  return r.key===kangkai && r.at===g.revision && r.actor===actor && Number.isSafeInteger(r.seq);
}
export function offer(g:Game,s:State,r:Reply,u:Use,accept:boolean){
  if(!valid(g,r,s.owner) || s.pending || r.seq<=s.last || u.target==null ||
    !canKangkai(g,s.owner,u))return;
  s.last=r.seq;
  if(!accept)return {steps:[]};
  if(u.target!==s.owner)s.pending={kind:"give",target:u.target};
  return {address:cues.assist,steps:[drawN(s.owner,1)]};
}
export function chooseGift(g:Game,s:State,r:Reply,card:number|null):Effect[]|undefined{
  const q=s.pending;
  if(!valid(g,r,s.owner) || r.seq!==s.last || q?.kind!=="give")return;
  const legal=giftCards(g,s.owner,q.target);
  if(!legal.length){delete s.pending;return []}
  if(card==null || !legal.includes(card))return;
  s.pending={kind:"reveal",target:q.target,card};
  return [{kind:"gift",actor:s.owner,target:q.target,cards:[card]}];
}

// Trusted continuation directly after the confirmed transfer. Reveal this
// specific card only, even when a replacement prevents its immediate use.
export function revealGift(g:Game,s:State,seq:number){
  const q=s.pending;
  if(q?.kind!=="reveal" || seq!==s.last)return;
  delete s.pending;
  const {target,card}=q;
  if(!g.players[target].hand.includes(card))return;
  emit(g,{type:"reveal",actor:target,card});
  if(canEquipGift(g,target,card))s.pending={kind:"equip",target,card};
  return {target,card};
}
export function equipGift(g:Game,s:State,r:Reply,accept:boolean):Effect[]|undefined{
  const q=s.pending;
  if(q?.kind!=="equip" || r.seq!==s.last || !valid(g,r,q.target))return;
  delete s.pending;
  return accept && canEquipGift(g,q.target,q.card)?
    [{kind:"launch",use:{actor:q.target,target:null,card:q.card}}]:[];
}
