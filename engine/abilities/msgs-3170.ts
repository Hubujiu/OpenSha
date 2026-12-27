import type {Game,DamageEffect,Use} from "../model.ts";
import {has} from "./loadout.ts";
import {def,detach,emit} from "../zones.ts";
import {discard} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";

const versionKey="msgs-3170-classic";
function owner(g:Game,actor:number,id:string){
  const p=g.players[actor];
  return g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===versionKey && !g.draft && g.result===null && p?.life==="alive" && !!p.general &&
    "versionKey" in p.general && p.general.versionKey===versionKey && has(p,versionKey+"/"+id);
}
function publish(g:Game,actor:number,skillId:string,branchId:string){
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:skillId==="sk-3173"?"千驹":"倾袭",...{origin}});
}
export function lostB(g:Game,from:number){
  const p=g.players[from];
  return owner(g,from,"sk-3173")?Math.max(0,p.maxHp-p.hp):0;
}
export function horse(g:Game,actor:number){
  if(!lostB(g,actor))return false;
  publish(g,actor,"sk-3173","base");
  return true;
}
export function weaponBill(g:Game,hit:DamageEffect){
  const actor=hit.source,t=g.players[hit.target];
  if(actor==null || !owner(g,actor,"sk-3174") || !hit.slash || hit.propagated || hit.damage<=0 ||
    t?.life!=="alive" || actor===t.seat)return;
  const id=g.players[actor].equipment.weapon;
  if(id===undefined)return;
  const e=g.scenario.cards[id].effect;
  if(e.kind!=="equipment" || e.slot!=="weapon")return;
  return {actor,id,count:e.value,hand:t.hand.filter(c=>canTake(g,t.seat,t.seat,false,c))};
}
export function assault(g:Game,hit:DamageEffect,seq:number,payment:readonly number[]|null){
  const bill=weaponBill(g,hit);
  if(!bill || g.sequence!==seq || payment && (payment.length!==bill.count ||
    new Set(payment).size!==payment.length || payment.some(id=>!bill.hand.includes(id))))return false;
  const {actor,id}=bill;
  g.stack.push({kind:"applyDamage",accepted:true,hit:payment?hit:{...hit,damage:hit.damage+1}});
  publish(g,actor,"sk-3174",payment?"discard":"boost");
  if(payment){
    for(const card of payment){
      discard(g,card,detach(g,g.players[hit.target],card));
      emit(g,{type:"discard",actor:hit.target,card});
    }
    discard(g,id,detach(g,g.players[actor],id));
    emit(g,{type:"discard",actor,card:id});
  }
  return true;
}

// Private rank replay witnesses. A new row is created only by a committed
// actual slash use, before its physical materials leave processing.
export type CaoXiuPlay={card:number;materials:number[];targets:number[];face:string;bonus:number;empty:number[]};
export type CaoXiuBorrow={card:number;source:number;target:number};
export function pruneCaoXiuProof(g:Game){
  if(g.caoXiuPlays)g.caoXiuPlays=g.caoXiuPlays.filter(x=>x.materials.some(id=>g.resolving.includes(id)));
  if(g.caoXiuBorrows)g.caoXiuBorrows=g.caoXiuBorrows.filter(x=>g.resolving.includes(x.card));
}
export function recordCaoXiuPlay(g:Game,u:Use){
  if(g.scenario.ranked?.versionKey!==versionKey)return;
  const materials=u.materials??[u.card];
  if(g.caoXiuPlays)g.caoXiuPlays=g.caoXiuPlays.filter(x=>!x.materials.some(id=>materials.includes(id))&&x.materials.some(id=>g.resolving.includes(id)));
  if(g.caoXiuBorrows)g.caoXiuBorrows=g.caoXiuBorrows.filter(x=>!materials.includes(x.card)&&g.resolving.includes(x.card));
  if(def(g,u).name==="借刀杀人"&&u.target!=null&&g.players[u.target].general?.versionKey===versionKey&&u.extra?.length===1)
    g.caoXiuBorrows=[...g.caoXiuBorrows??[],{card:u.card,source:u.actor,target:u.extra[0]}];
  if(!owner(g,u.actor,"sk-3174"))return;
  const face=def(g,u);
  if(face.effect.kind!=="attack"||face.effect.aim!=="other"||u.target==null)return;
  const targets=[u.target,...u.extra??[]];
  const row:CaoXiuPlay={card:u.card,materials:[...u.materials??[u.card]],targets,face:face.name,
    bonus:u.bonus??0,empty:targets.filter(t=>!g.players[t].hand.length)};
  g.caoXiuPlays=[...(g.caoXiuPlays??[]).filter(x=>x.card!==row.card&&x.materials.some(id=>g.resolving.includes(id))),row];
}
