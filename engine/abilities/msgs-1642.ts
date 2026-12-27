import type {Game} from "../model.ts";
import {attached,deck,discard,move,table} from "../movement.ts";
import {def,detach,emit,takeTop} from "../zones.ts";
import {has} from "./loadout.ts";

const versionKey="msgs-1642-classic",skillId="sk-1664",key=versionKey+"/"+skillId;
export const cao1642={name:"曹真",versionKey,hp:4,gender:"男",faction:"魏",skills:[key]} as const;
function owner(g:Game){
  if(g.result!==null || g.draft || !g.scenario.identity)return;
  return g.players.find(p=>{
    const h=p.general;
    return p.life==="alive" && h?.name===cao1642.name && "versionKey" in h && h.versionKey===versionKey && has(p,key);
  });
}
function cue(g:Game,actor:number,branchId:"store"|"reduce"){
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:"司敌",...{origin}});
}
export function dodger1642(g:Game){
  const e=g.events.at(-1);
  if(!e || (e.type!=="play" && e.type!=="respond") || def(g,e).effect.kind!=="evade")return;
  return e.actor;
}
// Virtual evasion is notified by the trusted judgement dispatcher.
export function afterDodge(g:Game,dodger:number){
  const p=owner(g);
  if(!p || !g.players[dodger] || p.seat!==dodger && g.turn.seat!==p.seat ||
     g.turn.flags.includes("dodge/1642/"+g.sequence) || !g.drawPile.length && !g.discardPile.length)return;
  return p.seat;
}
export function store1642(g:Game,actor:number,seq:number,dodger:number,accept:boolean){
  if(g.prompt || g.sequence!==seq || afterDodge(g,dodger)!==actor)return false;
  g.turn.flags.push("dodge/1642/"+seq);
  if(!accept)return false;
  const card=takeTop(g);
  if(card===null)return false;
  move(g,card,deck,table);
  move(g,card,table,attached(actor));
  const p=g.players[actor];
  p.fields=[...p.fields??[],card];
  cue(g,actor,"store");
  return true;
}
export function reduction1642(g:Game){
  const e=g.stack.at(-1),p=owner(g);
  if(!p?.fields?.length || g.turn.seat===p.seat || g.turn.phase!=="play" || e?.kind!=="phaseBody" ||
    e.phase!=="play" || "sidiDone" in e || g.players[g.turn.seat].life!=="alive")return;
  return p.seat;
}
export function reduce1642(g:Game,actor:number,revision:number,id:number|null){
  const e=g.stack.at(-1),p=g.players[actor];
  if(g.prompt || g.revision!==revision || e?.kind!=="phaseBody" || reduction1642(g)!==actor ||
    id!==null && !p.fields?.includes(id))return false;
  g.stack[g.stack.length-1]={...e,...{sidiDone:true}};
  if(id===null)return false;
  discard(g,id,detach(g,p,id));
  g.turn.flags.push("sidi/1642");
  cue(g,actor,"reduce");
  return true;
}
export function quota1642(g:Game,base:number){
  return Math.max(0,base-Number(g.turn.phase==="play" && g.turn.flags.includes("sidi/1642")));
}
