import { dispatch } from "../triggers.ts";
import type { Game,Use } from "../model.ts";
import { declarations,item } from "../rules.ts";
import { allowed,canGift } from "../ruleset/permissions.ts";
import { commit } from "../use.ts";
import { resolveEffect } from "../effects.ts";
import { deck,table,move,receive } from "../movement.ts";
import { def,draw,randomIndex } from "../zones.ts";
import { owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

// Hero 3024@41482 current identity text. Skill pages 3027@41413 and
// 3028@41415 correspond to the explicitly labelled test-server variant.
export const liuye={name:"刘晔",version:"经典",versionKey:"msgs-3024-classic",
  skills:{"sk-3027":"破橹","sk-3028":"筹略"}} as const;
const base={versionKey:liuye.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  cart:{...base,skillId:"sk-3027",branchId:"cart"},
  arm:{...base,skillId:"sk-3027",branchId:"arm"},
  gift:{...base,skillId:"sk-3028",branchId:"gift"},
  copy:{...base,skillId:"sk-3028",branchId:"copy"},
} as const;
export type LiuState={
  owner:number;versionKey:string;lastTurn?:number;lastDamage?:number;lastPhase?:number;
  previous?:string;points?:{turn:number;left:number};
  pending?:{turn:number;target:number;name:string};copy?:{turn:number;name:string};
};
function bound(g:Game,s:LiuState){
  return s.versionKey===liuye.versionKey && !!g.players[s.owner] && !g.draft && g.result===null && g.turn.number>0;
}
function enabled(g:Game,s:LiuState,name:"破橹"|"筹略"){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !p.concealed && !muted(p) &&
    p.withheld!==name && (name==="破橹" || !p.pressure);
}

// Request only. Never synthesize an equipment face or play the cue merely
// because the current pack has no cart. The host must attest an available
// external copy, deliver it, and schedule actual use before publishing cart.
export function poluStart(g:Game,s:LiuState){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"破橹") || e?.type!=="turn" || e.actor!==s.owner ||
      e.seq!==g.sequence || e.turn!==g.turn.number || e.seq<=(s.lastTurn??-1) || g.turn.seat!==s.owner)return;
  s.lastTurn=e.seq;
  const occupied=[...g.drawPile,...g.discardPile,...g.resolving,...g.players.flatMap(p=>[
    ...owned(p),...p.storage,...p.fields??[],...p.delays.map(d=>d.card)])];
  if(occupied.some(id=>g.scenario.cards[id].name==="霹雳车"))return;
  return {actor:s.owner,request:"霹雳车",seq:e.seq} as const;
}

// Match the damage event with its effective card from the trusted damage
// frame. Neither the public event nor an untrusted command carries this name.
export function liuDamage(g:Game,s:LiuState,use?:Pick<Use,"card"|"as">){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="damage" || e.actor!==s.owner || e.amount<=0 ||
      e.turn!==g.turn.number || e.seq!==g.sequence || e.seq<=(s.lastDamage??-1))return;
  s.lastDamage=e.seq;
  if(use){
    const c=def(g,use);
    if(c && c.family!=="延时" && c.effect.kind!=="delay")s.previous=c.name;
  }
  if(s.points?.turn!==e.turn)s.points={turn:e.turn,left:0};
  s.points.left+=e.amount;
  return e.seq;
}

// One actual point per call after damage. Finish the nested weapon use
// before proceeding to the next point, which rechecks the equipped cart.
export function polu(g:Game,s:LiuState){
  if(!bound(g,s) || !s.points?.left || s.points.turn!==g.turn.number)return;
  s.points.left--;
  const p=g.players[s.owner];
  if(!enabled(g,s,"破橹") || item(g,p,"weapon")==="霹雳车")return;
  draw(g,p,1);
  const pool=g.drawPile.filter(id=>{
    const e=g.scenario.cards[id].effect;
    return e.kind==="equipment" && e.slot==="weapon";
  });
  if(pool.length){
    const card=pool[randomIndex(g,pool.length)];
    // Stage the overlying cards privately and restore their exact order.
    const cover=g.drawPile.splice(g.drawPile.indexOf(card)+1);
    for(let i=cover.length-1;i>=0;i--)move(g,cover[i],deck,table);
    g.drawPile.pop();
    receive(g,p,card,deck,false);
    for(const id of cover){move(g,id,table,deck);g.drawPile.push(id);}
    dispatch(g,{point:"获得牌后",actor:p.seat,amount:1});
    const old=p.equipment.weapon;
    if(!p.disabled?.includes("weapon") && allowed(g,s.owner,"@canUse",g.scenario.cards[card]) &&
        (old==null || allowed(g,s.owner,"@canReplace",g.scenario.cards[old])))
      commit(g,{actor:s.owner,target:null,card},false);
  }
  return cues.arm;
}

function play(g:Game,s:LiuState){
  return enabled(g,s,"筹略") && g.turn.seat===s.owner && g.turn.phase==="play" && !g.turn.skipped.includes("play");
}
export function choulue(g:Game,s:LiuState,actor:number,revision:number,target:number|null){
  const e=g.events[g.events.length-1];
  if(!play(g,s) || actor!==s.owner || revision!==g.revision || !s.previous ||
      e?.type!=="phase" || e.actor!==actor || e.phase!=="play" || e.turn!==g.turn.number ||
      e.seq!==g.sequence || e.seq<=(s.lastPhase??-1))return;
  if(target!==null && (target===actor || g.players[target]?.life!=="alive" || !owned(g.players[target]).length))return;
  s.lastPhase=e.seq;
  delete s.pending;
  delete s.copy;
  if(target===null)return;
  s.pending={turn:e.turn,target,name:s.previous};
  return target;
}
// The chosen other seat alone may voluntarily offer one card. The gift
// cannot be reused as a material or taken back after declining a target.
export function offer(g:Game,s:LiuState,actor:number,revision:number,card:number|null){
  const q=s.pending;
  if(!q || !play(g,s) || actor!==q.target || g.players[actor].life!=="alive" ||
      revision!==g.revision || q.turn!==g.turn.number)return;
  if(card===null){delete s.pending;return;}
  if(!owned(g.players[actor]).includes(card) || !canGift(g,actor,card))return;
  delete s.pending;
  resolveEffect(g,{kind:"gift",actor,target:s.owner,cards:[card]});
  s.copy={turn:q.turn,name:q.name};
  return {address:cues.gift,name:q.name};
}
// Native declarations validate the face and targets. Use a public catalogue
// index only as the face witness. Empty materials consume no physical card.
// Custom per-material permission rules need a dedicated zero-cost host gate.
export function choulueChoices(g:Game,s:LiuState){
  if(!play(g,s) || s.copy?.turn!==g.turn.number)return [];
  const card=g.scenario.cards.findIndex(c=>c.name===s.copy!.name);
  if(card<0)return [];
  return declarations(g,{kind:"play",actor:s.owner},card).flatMap(a=>
    a.type==="play" && a.as===s.copy!.name?
      [{actor:s.owner,card,as:a.as,target:a.target,extra:a.extra,materials:[]} as Use]:[]);
}
export function choulueUse(g:Game,s:LiuState,actor:number,revision:number,target:number|null,extra:number[]=[]){
  if(actor!==s.owner || revision!==g.revision)return;
  const u=choulueChoices(g,s).find(x=>x.target===target && (x.extra??[]).length===extra.length &&
    extra.every((t,i)=>t===x.extra?.[i]));
  if(!u)return;
  delete s.copy;
  commit(g,u,false,actor,true);
  return cues.copy;
}
