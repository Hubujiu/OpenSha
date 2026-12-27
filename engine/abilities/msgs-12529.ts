import type { Effect, Game } from "../model.ts";
import { canDuel, responses, seatOrder } from "../rules.ts";
import { allowed, canGift } from "../ruleset/permissions.ts";
import { def } from "../zones.ts";
import { muted } from "./loadout.ts";
import { owned } from "./jobs.ts";

// BWIKI 12529@35432, 15413@43105, 12531@34431. Identity setup must
// provision this print's initial shield before constructing its opening.
export const versionKey="msgs-12529-classic";
export const opening={hp:4,shield:1};
export const jiang={tiaoxin:versionKey+"/sk-15413",zhiji:versionKey+"/sk-12531"};
const printed={kind:"skill",versionKey,sourceId:"printed"} as const;
export const cues={
  challenge:{...printed,skillId:"sk-15413",branchId:"challenge"},
  awaken:{...printed,skillId:"sk-12531",branchId:"awaken"},
} as const;

type Hook={owner:number;seq:number;key:string};
type State={owner:number;last:number;charge:number;selected:number;queue:number[];
  used?:number;turn?:number;awakened?:number;marks:number[]};
export function startJiang(owner:number):State{
  return {owner,last:-1,charge:4,selected:0,queue:[],marks:[]};
}
export function jiangView(s:State,viewer:number){
  const publicPart={marks:s.marks.slice(),next:s.queue[0],awakened:s.awakened!==undefined};
  return viewer===s.owner?{...publicPart,charge:s.charge}:publicPart;
}
// Authoritative E1 binding and monotone replay serial. Persist queue, not
// its private choices. Re-enumerate after each preceding effect settles.
function fresh(s:State,h:Hook,key:string){
  return s.owner===h.owner && h.key===key && Number.isSafeInteger(h.seq) && h.seq>s.last;
}
function ready(g:Game,s:State,name:string){
  const p=g.players[s.owner];
  return g.result===null && p?.life==="alive" && !p.concealed && !muted(p) &&
    p.withheld!==name && (name==="志继" || !p.pressure);
}
function valid(g:Game,seats:number[]){
  return new Set(seats).size===seats.length && seats.every(t=>g.players[t]?.life==="alive");
}
export function challenge(g:Game,s:State,h:Hook,phase:number,targets:number[]){
  if(!fresh(s,h,jiang.tiaoxin) || !ready(g,s,"挑衅") || g.turn.seat!==s.owner ||
    g.turn.phase!=="play" || g.turn.skipped.includes("play") || s.queue.length ||
    s.turn===g.turn.number && s.used===phase || !targets.length || targets.length>s.charge ||
    targets.includes(s.owner) || !valid(g,targets))return;
  s.last=h.seq;
  s.turn=g.turn.number;
  s.used=phase;
  s.queue=seatOrder(g,s.owner).filter(t=>targets.includes(t));
  s.charge-=targets.length;
  s.selected+=targets.length;
  return {address:cues.challenge};
}
export function choices(g:Game,s:State,viewer:number):Effect[]{
  const actor=s.queue[0],target=s.owner,p=g.players[actor],out:Effect[]=[];
  if(actor!==viewer || !p || p.life!=="alive" || g.players[target].life!=="alive" || g.result!==null)return [];
  if(canDuel(g.players[target])){
    for(const a of responses(g,{kind:"borrow",actor,target,source:target})){
      if(a.type!=="respond" || !allowed(g,actor,"@canUse",def(g,a)))continue;
      const {card,as,materials}=a;
      out.push({kind:"launch",use:{actor,target,card,as,materials}});
    }
  }
  for(const card of owned(p))if(canGift(g,actor,card))
    out.push({kind:"gift",actor,target,cards:[card]});
  return out;
}

// -1 advances only when neither payment is legal. An index is valid only
// for the private prompt shown at this revision and to its current actor.
export function answer(g:Game,s:State,h:Hook,viewer:number,at:number,index:number){
  if(!fresh(s,h,jiang.tiaoxin) || !s.queue.length || viewer!==s.queue[0] || at!==g.revision)return;
  const menu=choices(g,s,viewer);
  if(!Number.isInteger(index) || (menu.length?!menu[index]:index!==-1))return;
  s.last=h.seq;
  s.queue.shift();
  if(g.players[s.owner].life==="dead")s.queue=[];
  return menu.length?[menu[index]]:[];
}

// Host supplies the count of cards actually discarded by this owner in
// this discard batch. Transfers and other ways of losing cards do not count.
export function discarded(g:Game,s:State,h:Hook,actor:number,count:number){
  if(!fresh(s,h,jiang.tiaoxin) || !ready(g,s,"挑衅") || actor!==s.owner ||
    g.turn.seat!==actor || g.turn.phase!=="discard" || g.turn.skipped.includes("discard") ||
    !Number.isSafeInteger(count) || count<1)return;
  s.last=h.seq;
  s.charge=Math.min(4,s.charge+count);
}

// Cumulative selected targets across activations. Duplicate seats within
// one activation are illegal. No 观星 grant and no empty-hand condition.
export function awaken(g:Game,s:State,h:Hook,targets:number[]){
  if(!fresh(s,h,jiang.zhiji) || !ready(g,s,"志继") || g.turn.seat!==s.owner ||
    g.turn.phase!=="prepare" || g.turn.skipped.includes("prepare") || s.awakened!==undefined ||
    s.selected<4 || !valid(g,targets))return;
  s.last=h.seq;
  s.awakened=g.turn.number;
  s.marks=targets.slice();
  return {address:cues.awaken,steps:[{kind:"loseMaxHp",target:s.owner,amount:1} as Effect]};
}
export function turnStart(g:Game,s:State,h:Hook){
  if(!fresh(s,h,jiang.zhiji) || s.awakened===undefined || g.turn.number<=s.awakened ||
    g.turn.seat!==s.owner)return;
  s.last=h.seq;
  s.marks=[];
}
export function permits(s:State,actor:number,target:number,mode:"use"|"playOut"){
  return mode==="playOut" || !s.marks.includes(actor) || target===actor || target===s.owner;
}
