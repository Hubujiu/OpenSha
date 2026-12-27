import type { Effect, Game } from "../model.ts";
import { gear, hand } from "../movement.ts";
import { canDuel, responses, threatens } from "../rules.ts";
import { allowed, canGift, canTake } from "../ruleset/permissions.ts";
import { def, draw } from "../zones.ts";
import { resolveEffect } from "../effects.ts";
import { drawN, loseOne } from "./jobs.ts";
import { muted } from "./loadout.ts";

// 1659@22192, 4723@40729, 4725@40739. Classic identity only.
// The 1641 print's heart payment and recovery reward do not apply here.
export const versionKey="msgs-1659-classic";
export const fa={xuanhuo:versionKey+"/sk-4723",enyuan:versionKey+"/sk-4725"};
const printed={kind:"skill",sourceId:"printed",versionKey} as const;
export const cues={
  expose:{...printed,skillId:"sk-4723",branchId:"expose"},
  thanks:{...printed,skillId:"sk-4725",branchId:"thanks"},
  resent:{...printed,skillId:"sk-4725",branchId:"resent"},
} as const;

type State={owner:number;phase?:number;pending?:{actor:number;target?:number|null};
  paid?:{revision:number;end:number};hit:number;debt?:{source:number;left:number;accepted:boolean}};
export function startFa(owner:number):State{return {owner,hit:-1}}
function ready(g:Game,s:State,name:string){
  const p=g.players[s.owner];
  return g.result===null && p?.life==="alive" && !p.concealed && !p.pressure && !muted(p) && p.withheld!==name;
}

// Called at the draw replacement window. Passing retains the ordinary draw.
export function xuanhuo(g:Game,s:State,key:string,at:number,actor:number|null,phase=g.turn.number){
  if(key!==fa.xuanhuo || !ready(g,s,"眩惑") || g.revision!==at || s.pending ||
    g.turn.seat!==s.owner || g.turn.phase!=="draw" || g.turn.skipped.includes("draw") ||
    s.phase===phase || actor!==null && (actor===s.owner || g.players[actor]?.life!=="alive"))return;
  s.phase=phase;
  if(actor===null)return {replace:false} as const;
  s.pending={actor};
  draw(g,g.players[actor],2);
  return {replace:true,address:cues.expose} as const;
}

// The owner chooses the potential victim using public range alone.
// Do not reveal whether the recipient has a slash.
export function targets(g:Game,s:State){
  const q=s.pending;
  if(!q)return [];
  const p=g.players[q.actor];
  return g.players.filter(t=>t.seat!==s.owner && t.seat!==q.actor &&
    canDuel(t) && threatens(g,p,t.seat)).map(t=>t.seat);
}
export function designate(g:Game,s:State,viewer:number,at:number,target:number|null){
  const q=s.pending;
  if(!q || q.target!==undefined || viewer!==s.owner || at!==g.revision)return false;
  const seats=targets(g,s);
  if(target===null?seats.length:!seats.includes(target))return false;
  q.target=target;
  return true;
}
export function slashMenu(g:Game,s:State,viewer:number):Effect[]{
  const q=s.pending;
  if(!q || q.target==null || viewer!==q.actor || !targets(g,s).includes(q.target))return [];
  const {actor,target}=q,p=g.players[actor],out:Effect[]=[];
  for(const a of responses(g,{kind:"borrow",actor,target,source:s.owner})){
    if(a.type!=="respond" || !allowed(g,actor,"@canUse",def(g,a)) ||
      !threatens(g,p,target,a.materials??a.card))continue;
    const {card,as,materials}=a;
    out.push({kind:"launch",use:{actor,target,card,as,materials}});
  }
  return out;
}

// Only public equipment IDs may be chosen. Null denotes a blind hand pick.
// Use the engine's seeded take path; the two payments form one gain batch.
export function answer(g:Game,s:State,viewer:number,at:number,index:number|null,equipment:number[]=[]){
  const q=s.pending;
  if(!q || q.target===undefined || viewer!==q.actor || at!==g.revision)return;
  if(index!==null){
    const step=slashMenu(g,s,viewer)[index];
    if(!step || equipment.length)return;
    delete s.pending;
    return {steps:[step]};
  }
  const p=g.players[q.actor],actor=s.owner,target=q.actor;
  const visible=Object.values(p.equipment).filter(id=>canTake(g,actor,target,true,id));
  if(equipment.length>2 || new Set(equipment).size!==equipment.length ||
    equipment.some(id=>!visible.includes(id)))return;
  const cards:(number|null)[]=equipment.slice();
  if(canTake(g,actor,target,true,null))
    for(let i=0;i<p.hand.length && cards.length<2;i++)cards.push(null);
  for(const id of visible)if(cards.length<2 && !cards.includes(id))cards.push(id);
  delete s.pending;
  const from=g.transfers.length;
  for(const card of cards)resolveEffect(g,{kind:"take",actor,target,obtain:true,card});
  return {steps:[],batch:{from,end:g.transfers.length,source:target}};
}

// Host supplies the exact boundaries of ONE committed transfer batch.
// Never combine unrelated receipts within the same action or across turns.
export function thanks(g:Game,s:State,key:string,b:{from:number;end:number;source:number},accept:boolean){
  const {from,end,source}=b;
  if(key!==fa.enyuan || !ready(g,s,"恩怨") || source===s.owner || g.players[source]?.life!=="alive" ||
    !Number.isSafeInteger(from) || !Number.isSafeInteger(end) || from<0 || end>g.transfers.length ||
    s.paid?.revision===g.revision && from<s.paid.end)return;
  const ids=new Set(g.transfers.slice(from,end).filter(m=>m.dst===hand(s.owner) &&
    (m.src===hand(source) || m.src===gear(source))).map(m=>m.id));
  if(ids.size<2)return;
  s.paid={revision:g.revision,end};
  if(accept)return {address:cues.thanks,step:drawN(source,1)};
}

// Open once per actual afterDamage receipt. Each point has a separate
// optional owner decision, then a private hand-only choice by the source.
export function injury(g:Game,s:State,key:string,seq:number,target:number,source:number|null,amount:number){
  if(key!==fa.enyuan || !ready(g,s,"恩怨") || s.debt || target!==s.owner || source==null ||
    g.players[source]?.life!=="alive" || !Number.isSafeInteger(seq) || seq<=s.hit ||
    !Number.isSafeInteger(amount) || amount<1)return false;
  s.hit=seq;
  s.debt={source,left:amount,accepted:false};
  return true;
}
function advance(s:State){
  if(!s.debt)return;
  s.debt.accepted=false;
  if(--s.debt.left===0)delete s.debt;
}
export function resent(g:Game,s:State,viewer:number,at:number,accept:boolean){
  const q=s.debt;
  if(!q || q.accepted || viewer!==s.owner || at!==g.revision)return;
  if(!ready(g,s,"恩怨") || g.players[q.source].life!=="alive"){delete s.debt;return}
  if(!accept){advance(s);return}
  q.accepted=true;
  return cues.resent;
}
export function giftMenu(g:Game,s:State,viewer:number){
  const q=s.debt;
  return q?.accepted && viewer===q.source && viewer!==s.owner?
    g.players[viewer].hand.filter(card=>canGift(g,viewer,card)):[];
}
export function repay(g:Game,s:State,viewer:number,at:number,card:number|null):Effect|undefined{
  const q=s.debt;
  if(!q?.accepted || viewer!==q.source || at!==g.revision ||
    card!==null && !giftMenu(g,s,viewer).includes(card))return;
  advance(s);
  return card===null?loseOne(viewer):{kind:"gift",actor:viewer,target:s.owner,cards:[card]};
}
