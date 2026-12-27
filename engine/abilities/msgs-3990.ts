import type {Game} from "../model.ts";
import {attached,discard,move,table} from "../movement.ts";
import {detach,draw,emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {pilotMode} from "../contest/pilot.ts";

const versionKey="msgs-3990-classic",skillId="sk-3991";
export const li3990={name:"李通",versionKey,hp:4,gender:"男",faction:"魏",skills:[versionKey+"/"+skillId]} as const;
function ready(g:Game,actor:number){
  const p=g.players[actor],h=p?.general;
  return !g.prompt && g.result===null && !g.draft && pilotMode(g,versionKey) &&
    p?.life==="alive" && h?.name===li3990.name && "versionKey" in h &&
    h.versionKey===versionKey && has(p,li3990.skills[0]);
}
function cue(g:Game,actor:number,branchId:"store"|"release"){
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:"推锋",...{origin}});
  return {actor,seq:g.sequence,address:{kind:"skill",...origin}};
}
export function options3990(g:Game,actor:number){
  const e=g.stack.at(-1);
  if(!ready(g,actor) || e?.kind!=="afterDamage" || e.actor!==actor || e.reaction ||
    "lcDone" in e || e.amount<=0)return [];
  const p=g.players[actor];
  return [...p.hand,...Object.values(p.equipment)];
}
// The selection is private until all chosen points are committed. Never
// mutate the old stack frame, which may still belong to the previous game.
export function tuifeng(g:Game,actor:number,revision:number,cards:number[]|null){
  const e=g.stack.at(-1);
  if(revision!==g.revision || e?.kind!=="afterDamage")return;
  const pool=options3990(g,actor);
  if(!pool.length || (cards && (cards.length>e.amount || new Set(cards).size!==cards.length ||
    cards.some(id=>!pool.includes(id)))))return;
  g.stack[g.stack.length-1]={...e,...{lcDone:true}};
  if(!cards?.length)return;
  const p=g.players[actor];
  for(const id of cards){
    move(g,id,detach(g,p,id),table);
    move(g,id,table,attached(actor));
  }
  p.fields=[...p.fields??[],...cards];
  return cue(g,actor,"store");
}
export function prepare3990(g:Game,actor:number){
  const p=g.players[actor],top=g.stack.at(-1);
  if(!ready(g,actor) || g.turn.seat!==actor || g.turn.phase!=="prepare" ||
     top?.kind!=="phaseBody" || top.phase!=="prepare" || !p.fields?.length)return;
  const cards=p.fields;
  p.fields=[];
  for(const id of cards)discard(g,id,attached(actor));
  const event=cue(g,actor,"release");
  draw(g,p,2*cards.length);
  for(const _ of cards)g.turn.flags.push("feng/3990");
  return event;
}
export function bonus3990(g:Game,actor:number){
  return g.turn.phase==="play" && g.turn.seat===actor ? g.turn.flags.filter(x=>x==="feng/3990").length : 0;
}
