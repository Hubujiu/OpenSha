import type { Effect, Game, Use } from "../model.ts";
import { receive, trash } from "../movement.ts";
import { seatOrder } from "../rules.ts";
import { listens, snapshot } from "../ruleset/core.ts";
import { decide } from "../ruleset/permissions.ts";
import { def, randomIndex, remove } from "../zones.ts";
import { discardOne, drawN, healOne, owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

// BWIKI 12997@35518, 12994@27506, 12995@33011. Identity: 0/7.
// Do not also run the standard 再起 draw replacement or lord 酋首.
export const versionKey="msgs-12997-classic";
export const meng={huoshou:versionKey+"/sk-12994",zaiqi:versionKey+"/sk-12995"};
const printed={kind:"skill",versionKey,sourceId:"printed"} as const;
export const cues={
  recover:{...printed,skillId:"sk-12994",branchId:"recover"},
  source:{...printed,skillId:"sk-12994",branchId:"source"},
  rally:{...printed,skillId:"sk-12995",branchId:"rally"},
} as const;
type Hook={owner:number;key:string;seq:number};
type Phase={turn:number;id:number};
type State={owner:number;last:number;opening?:Phase;used?:Phase;charged?:number;
  offered?:Phase;charge:number;queue:number[]};
export function startMeng(owner:number):State{
  return {owner,last:-1,charge:0,queue:[]};
}
export function mengView(s:State,viewer:number){
  const next=s.queue[0];
  return viewer===s.owner?{next,charge:s.charge}:{next};
}
// E1 authenticates the seat. Save private state with the host serial,
// game RNG and phase id. Never reconstruct using a truncated public log.
function fresh(s:State,h:Hook,key:string){
  return s.owner===h.owner && h.key===key && Number.isSafeInteger(h.seq) && h.seq>s.last;
}
function ready(g:Game,s:State,key:string){
  const p=g.players[s.owner],locked=key===meng.huoshou;
  return g.result===null && p?.life==="alive" && !p.concealed && !muted(p) &&
    p.withheld!==(locked?"祸首":"再起") && (locked || !p.pressure);
}
function same(g:Game,id:number,phase?:Phase){
  return phase?.turn===g.turn.number && phase.id===id;
}
export function recoverRaid(g:Game,s:State,h:Hook,id:number){
  if(!fresh(s,h,meng.huoshou) || !ready(g,s,h.key) || g.turn.seat!==s.owner ||
    g.turn.phase!=="play" || g.turn.skipped.includes("play") || same(g,id,s.opening))return;
  s.opening={turn:g.turn.number,id};
  s.last=h.seq;
  const pool=g.discardPile.filter(card=>g.scenario.cards[card].name==="南蛮入侵");
  if(!pool.length)return;
  const card=pool[randomIndex(g,pool.length)];
  remove(g.discardPile,card);
  receive(g,g.players[s.owner],card,trash);
  return {address:cues.recover};
}
export function raidAllowed(g:Game,s:State,id:number,u:Use){
  return u.actor!==s.owner || g.turn.seat!==s.owner || g.turn.phase!=="play" ||
    !same(g,id,s.used) || def(g,u).name!=="南蛮入侵" || !ready(g,s,meng.huoshou);
}
export function immune(g:Game,s:State,target:number,u:Use){
  return target===s.owner && def(g,u).name==="南蛮入侵" && ready(g,s,meng.huoshou);
}

// Hook once after designation into the native openRaid continuation.
// Only damage credit changes. Retain user, materials and earlier tallies.
export function designated(g:Game,s:State,h:Hook,id:number,u:Use){
  if(!fresh(s,h,meng.huoshou) || def(g,u).name!=="南蛮入侵")return;
  if(u.actor===s.owner){
    s.last=h.seq;
    if(g.turn.seat===s.owner && g.turn.phase==="play")s.used={turn:g.turn.number,id};
    return;
  }
  if(!ready(g,s,h.key))return;
  for(let i=g.stack.length-1;i>=0;i--){
    const e=g.stack[i];
    if(e.kind!=="invasionEnd" || e.user!==u.actor || e.card!==u.card)continue;
    s.last=h.seq;
    g.stack[i]={...e,source:s.owner};
    return {address:cues.source};
  }
}

// Damage source, not the original user. Each turn grants at most one point,
// even for multiple victims or a first hit absorbed by a full charge pool.
export function damageDealt(g:Game,s:State,h:Hook,source:number|null,amount:number){
  if(!fresh(s,h,meng.zaiqi) || source!==s.owner || !Number.isSafeInteger(amount) ||
    amount<=0 || s.charged===g.turn.number)return;
  s.last=h.seq;
  s.charged=g.turn.number;
  if(ready(g,s,h.key))s.charge=Math.min(7,s.charge+1);
}

// Invoke only at the end of this discard phase, before the clock advances.
// An empty choice closes this window without paying or broadcasting a cue.
export function rally(g:Game,s:State,h:Hook,id:number,point:"discardEnd"|"discardStart",seats:number[]){
  if(!fresh(s,h,meng.zaiqi) || !ready(g,s,h.key) || g.turn.seat!==s.owner ||
    point!=="discardEnd" || g.turn.phase!=="discard" || g.turn.skipped.includes("discard") ||
    same(g,id,s.offered) || s.queue.length || seats.length>s.charge ||
    new Set(seats).size!==seats.length || seats.some(t=>g.players[t]?.life!=="alive"))return;
  s.last=h.seq;
  s.offered={turn:g.turn.number,id};
  if(!seats.length)return {};
  s.charge-=seats.length;
  s.queue=seatOrder(g,s.owner).filter(t=>seats.includes(t));
  return {address:cues.rally};
}

// Null = owner draws. Only the current chooser can inspect alternate costs.
export function choices(g:Game,s:State,viewer:number):(number|null)[]{
  if(s.queue[0]!==viewer || g.players[viewer]?.life!=="alive" ||
    g.players[s.owner].life==="dead" || g.result!==null)return [];
  const ids=owned(g.players[viewer]),book=g.rules.rules;
  if(!listens(book,"@discardable"))return [null,...ids];
  const v=snapshot(g);
  return [null,...ids.filter(id=>decide(book,v,"@discardable",viewer,null,g.scenario.cards[id],1,0,1))];
}

// Execute steps in order, then resume with the next living chooser.
export function answer(g:Game,s:State,h:Hook,viewer:number,at:number,choice:number|null):Effect[]|undefined{
  if(!fresh(s,h,meng.zaiqi) || viewer!==s.queue[0] || at!==g.revision)return;
  const menu=choices(g,s,viewer);
  if(menu.length && !menu.includes(choice) || !menu.length && choice!==null)return;
  s.last=h.seq;
  s.queue.shift();
  if(g.players[s.owner].life==="dead")s.queue=[];
  if(!menu.length)return [];
  return choice===null?[drawN(s.owner,1)]:[discardOne(viewer,choice),healOne(s.owner)];
}
