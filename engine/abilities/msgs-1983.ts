import type {Game,Player} from "../model.ts";
import type {Slot} from "../cards.ts";
import {has} from "./loadout.ts";
import {detach,emit,equip,remove} from "../zones.ts";
import {discard,move,deck,table,processCard,receive} from "../movement.ts";
import {relocate} from "./maneuvers.ts";
import {closeSlots} from "./slots.ts";
import {distance} from "../rules.ts";
import {zoneOptions} from "../use.ts";

export const hong="msgs-1983-classic", yuan=hong+"/sk-15408", jue=hong+"/sk-15409";
export const fly="hong/feiying", again="hong/end", repeat="hong/repeated";
export const mounts=["offensive","defensive"] as const;
export type Mount=typeof mounts[number];
const waiting=(slot:Mount)=>"hong/paid/"+slot;
const debt=(slot:Mount,target:number)=>"hong/restore/"+slot+"/"+target;
function owner(g:Game,p:Player,key:string){
  return !!g.scenario.identity && !g.draft && g.result===null && g.turn.seat===p.seat &&
    p.life==="alive" && !!p.general && "versionKey" in p.general && p.general.versionKey===hong && has(p,key);
}
function publish(g:Game,p:Player,key:string,branchId:string){
  const origin={versionKey:hong,skillId:key===jue?"sk-15409":"sk-15408",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor:p.seat,name:key===jue?"决助":"援护",...{origin}});
}
function windowOpen(g:Game,p:Player){
  if(!owner(g,p,yuan))return false;
  return g.turn.phase==="play"?!g.turn.flags.includes(yuan):
    g.turn.phase==="end" && g.turn.flags.includes(again) && !g.turn.flags.includes(repeat);
}
export function destinations(g:Game,p:Player,id:number){
  const e=g.scenario.cards[id]?.effect;
  if(!windowOpen(g,p) || e?.kind!=="equipment" ||
     !(p.hand.includes(id)||p.equipment[e.slot]===id))return [];
  return g.players.filter(t=>t.life==="alive" && !t.disabled?.includes(e.slot) && t.equipment[e.slot]==null);
}
export function supplies(g:Game,p:Player){
  if(!windowOpen(g,p))return [];
  return [...p.hand,...Object.values(p.equipment)].filter(id=>destinations(g,p,id).length);
}
export function place(g:Game,p:Player,id:number,target:number){
  const t=g.players[target],e=g.scenario.cards[id]?.effect;
  if(e?.kind!=="equipment" || !destinations(g,p,id).includes(t))return false;
  g.turn.flags.push(g.turn.phase==="play"?yuan:repeat);
  if(p.hand.includes(id)){
    processCard(g,id,detach(g,p,id));
    equip(g,t,e.slot,id);
    emit(g,{type:"reveal",actor:target,card:id});
  }else relocate(g,p,t,id);
  publish(g,p,yuan,e.slot==="offensive"||e.slot==="defensive"?"mount":e.slot);
  return true;
}
export function neighbors(g:Game,actor:number,recipient:number){
  return g.players.filter(t=>t.life==="alive" && distance(g,recipient,t.seat)===1 &&
    zoneOptions(g,actor,t.seat,false).length>0);
}
// Pull the nearest matching card without exposing or reversing skipped cards.
// Every temporary move is recorded in the physical transfer ledger.
function seek(g:Game,p:Player,family:"基本"|"锦囊"){
  const i=g.drawPile.findLastIndex(id=>g.scenario.cards[id].family===family);
  if(i<0)return;
  const skipped:number[]=[];
  while(g.drawPile.length>i+1){
    const id=g.drawPile.pop()!;
    processCard(g,id,deck);skipped.push(id);
  }
  receive(g,p,g.drawPile.pop()!,deck);
  for(const id of skipped.reverse()){
    remove(g.resolving,id);move(g,id,table,deck);g.drawPile.push(id);
  }
}
export function treasure(g:Game,p:Player,t:Player,basic:boolean){
  seek(g,p,basic?"基本":"锦囊");
  seek(g,t,basic?"锦囊":"基本");
}
export function eligible(p:Player,t:Player){
  return p.life==="alive" && t.life==="alive" && (t.hp<=p.hp || t.hand.length<=p.hand.length);
}
export function availableMounts(g:Game,p:Player){
  return owner(g,p,jue) && g.turn.phase==="play" && !p.spent?.includes(jue)?
    mounts.filter(k=>!p.disabled?.includes(k)):[];
}
export function payMount(g:Game,p:Player,slot:Mount){
  if(!availableMounts(g,p).includes(slot))return false;
  p.spent=[...p.spent??[],jue,waiting(slot)];
  closeSlots(g,p,[slot]);
  return true;
}
export function grant(g:Game,p:Player,slot:Mount,target:number){
  const t=g.players[target];
  if(!owner(g,p,jue) || g.turn.phase!=="play" || !p.spent?.includes(waiting(slot)) ||
     !p.disabled?.includes(slot) || t?.life!=="alive")return false;
  p.spent=[...p.spent.filter(x=>x!==waiting(slot)),debt(slot,target)];
  t.spent=[...t.spent??[],fly];
  t.noJudge=true;
  for(const d of [...t.delays])discard(g,d.card,detach(g,t,d.card));
  publish(g,p,jue,slot);
  return true;
}
export function restoreMount(g:Game,target:Player){
  if(target.life!=="dead")return;
  for(const p of g.players)for(const k of mounts){
    if(!p.spent?.includes(debt(k,target.seat)))continue;
    p.spent=p.spent.filter(s=>s!==debt(k,target.seat));
    p.disabled=p.disabled?.filter(s=>s!==k);
  }
}
