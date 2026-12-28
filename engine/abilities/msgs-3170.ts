import type {Game,DamageEffect} from "../model.ts";
import {has} from "./loadout.ts";
import {detach,emit} from "../zones.ts";
import {discard} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";

const versionKey="msgs-3170-classic";
function owner(g:Game,actor:number,id:string){
  const p=g.players[actor];
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" && !!p.general &&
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
  g.stack.push({kind:"applyDamage",after:"enhance",hit:payment?hit:{...hit,damage:hit.damage+1}});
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
