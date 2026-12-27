import type {Game,Player,Effect,Judge} from "../model.ts";
import {isBlack} from "../cards.ts";
import {emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {drawN,healOne,wounds} from "./jobs.ts";

const v="msgs-2325-classic";
export const caoRui={versionKey:v,name:"曹叡",faction:"魏",hp:3,gender:"男",
  skills:[v+"/sk-2347",v+"/sk-2348",v+"/sk-2349"]} as const;
type Board=Game & {mingjianQueue?:readonly number[]};
type Trial=Judge & {hurt?:number};
function ready(g:Game,p:Player,i:0|1|2){
  const h=p?.general;
  return !!(g.scenario.identity || g.scenario.contest==="pairs") && !g.draft && !g.result &&
    !!h && "versionKey" in h && h.versionKey===v && has(p,caoRui.skills[i]) &&
    p.life===(i===2?"dying":"alive");
}
function cue(g:Game,actor:number,i:0|1|2,branchId:string){
  const origin={versionKey:v,skillId:["sk-2347","sk-2348","sk-2349"][i],sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:["恢拓","明鉴","兴衰"][i],...{origin}});
}
export function restore2325(g:Game,actor:number,seq:number,target:number|null){
  const e=g.events.find(e=>e.seq===seq);
  if(!ready(g,g.players[actor],0) || e?.type!=="damage" || e.turn!==g.turn.number ||
    e.actor!==actor || e.amount<1 || target==null || g.players[target]?.life!=="alive" ||
    g.turn.flags.includes("huituo/"+seq) || !(g.drawPile.length || g.discardPile.length))return false;
  g.turn.flags.push("huituo/"+seq);
  const judge:Trial={actor:target,reason:"恢拓" as Judge["reason"],source:actor,hurt:e.amount};
  g.stack.push({kind:"judgeStart",judge});
  return true;
}
// Use the final card after the shared retrial window.
export function result2325(g:Game,j:Trial,id:number):Effect[]{
  if(String(j.reason)!=="恢拓" || j.source==null || !j.hurt || !g.resolving.includes(id) ||
    !ready(g,g.players[j.source],0) || g.players[j.actor]?.life!=="alive")return [];
  const black=isBlack(g.scenario.cards[id]);
  cue(g,j.source,0,black?"black":"red");
  return [black?drawN(j.actor,j.hurt):healOne(j.actor)];
}
export function mingTargets(g:Game,p:Player){
  if(!ready(g,p,1) || g.turn.seat!==p.seat || g.turn.phase!=="play" || !p.hand.length ||
    g.turn.flags.includes(caoRui.skills[1]))return [];
  return g.players.filter(t=>p!==t && t.life==="alive");
}
export function mingjian(g:Board,actor:number,seq:number,target:number|null){
  const p=g.players[actor];
  if(seq!==g.sequence || target==null || !mingTargets(g,p).some(t=>t.seat===target))return false;
  g.turn.flags.push(caoRui.skills[1]);
  g.mingjianQueue=[...g.mingjianQueue??[],target];
  cue(g,actor,1,"gift");
  g.stack.push({kind:"gift",actor,target,cards:p.hand.slice()});
  return true;
}
export function open2325(g:Board){
  if(!g.mingjianQueue?.length || g.turn.phase!=="prepare")return;
  for(const i of g.mingjianQueue)if(i===g.turn.seat)g.turn.flags.push("mingjian/2325");
  g.mingjianQueue=g.mingjianQueue.filter(i=>i!==g.turn.seat);
}
export function allies2325(g:Game,p:Player){
  const top=g.stack.at(-1);
  if(!ready(g,p,2) || !g.scenario.identity || p.role!=="主公" || p.spent?.includes(caoRui.skills[2]) ||
    top?.kind!=="rescue" || top.target!==p.seat)return [];
  return top.seats.filter(i=>{
    const t=g.players[i];
    return t && t!==p && t.general?.faction==="魏" && t.life==="alive" && !t.concealed;
  });
}
export function xingshuai(g:Game,actor:number,seq:number,accept:boolean){
  const p=g.players[actor];
  if(!accept || seq!==g.sequence || !allies2325(g,p).length)return false;
  p.spent=[...p.spent??[],caoRui.skills[2]];
  cue(g,actor,2,"summon");
  return true;
}
// Queue payment below the rescue, so helpers are not damaged mid-rescue.
export function aid2325(g:Game,lord:number,actor:number,accept:boolean){
  const p=g.players[lord],t=g.players[actor],key="xingshuai/"+actor;
  if(!accept || !g.scenario.identity || g.result || p?.role!=="主公" || p.life==="dead" ||
    !p.spent?.includes(caoRui.skills[2]) || !has(p,caoRui.skills[2]) ||
    t===p || t?.life!=="alive" || t.general?.faction!=="魏" || t.concealed || g.turn.flags.includes(key))return false;
  const at=g.stack.findLastIndex(e=>e.kind==="rescue" && e.target===lord);
  if(at<0 && p.life==="dying")return false;
  g.turn.flags.push(key);
  cue(g,lord,2,"aid");
  g.stack.splice(at<0?g.stack.length:at,0,wounds(null,actor));
  g.stack.push(healOne(lord));
  return true;
}
