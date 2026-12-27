import {pilotMode} from "../contest/pilot.ts";
import type {Game} from "../model.ts";
import {useTimings} from "../model.ts";
import {attached,discard,move,table} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";
import {def,detach,draw,emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {cost,payment} from "./payment.ts";

const versionKey="msgs-3998-classic",she="sk-3999",ben="sk-4000";
export const cheng3998={name:"程昱",versionKey,hp:3,gender:"男",faction:"魏",
  skills:[versionKey+"/"+she,versionKey+"/"+ben]} as const;
type Trap={actor:number;name:string;card:number};
type Table=Game & {lcTraps?:readonly Trap[];lcPassed?:number};
function ready(g:Game,actor:number,skillId:string){
  const p=g.players[actor],h=p?.general;
  return !g.prompt && g.result===null && !g.draft && pilotMode(g,versionKey) &&
    p?.life==="alive" && h?.name===cheng3998.name && "versionKey" in h &&
    h.versionKey===versionKey && has(p,versionKey+"/"+skillId);
}
function cue(g:Game,actor:number,skillId:string,branchId:string){
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:skillId===she?"设伏":"贲育",...{origin}});
  return {actor,seq:g.sequence,address:{kind:"skill",...origin}};
}
// lcTraps is server-only and replaced on every edit. Neither the key nor
// the face-down material appears on the public skill event.
export function traps3998(g:Table,viewer:number){
  return (g.lcTraps??[]).filter(t=>t.actor===viewer && g.players[viewer]?.fields?.includes(t.card))
    .map(t=>({...t}));
}
export function ambushNames(g:Table,actor:number){
  const e=g.stack.at(-1),p=g.players[actor];
  if(!ready(g,actor,she) || g.turn.seat!==actor || g.turn.phase!=="end" ||
    e?.kind!=="phaseBody" || e.phase!=="end" || "lcDone" in e ||
    !(p.hand.length || Object.values(p.equipment).length))return [];
  const recorded=new Set(traps3998(g,actor).map(t=>t.name));
  return [...new Set(g.scenario.cards.filter(c=>c.family && c.family!=="装备" && !recorded.has(c.name)).map(c=>c.name))];
}
export function shefu(g:Table,actor:number,revision:number,choice:{card:number;name:string}|null){
  if(revision!==g.revision)return;
  const names=ambushNames(g,actor),e=g.stack.at(-1),p=g.players[actor];
  if(!names.length || e?.kind!=="phaseBody" || choice && (!names.includes(choice.name) ||
    ![...p.hand,...Object.values(p.equipment)].includes(choice.card)))return;
  g.stack[g.stack.length-1]={...e,...{lcDone:true}};
  if(!choice)return;
  const {card,name}=choice;
  move(g,card,detach(g,p,card),table);
  move(g,card,table,attached(actor));
  p.fields=[...p.fields??[],card];
  g.lcTraps=[...g.lcTraps??[],{actor,name,card}];
  return cue(g,actor,she,"set");
}
export function match3998(g:Table,actor:number){
  const e=g.events.at(-1);
  if(!ready(g,actor,she) || g.turn.seat===actor || e?.type!=="play" ||
    e.actor===actor || e.seq===g.lcPassed || !g.stack.some(s=>s.kind==="time" &&
      s.point===useTimings[0] && s.use.card===e.card && s.use.actor===e.actor))return;
  const face=def(g,e);
  return traps3998(g,actor).find(t=>t.name===face.name);
}
// Before any target is announced, suppress all targets of this one use.
// Keep the original payment, settlement, wine cleanup and outer windows.
export function ambush3998(g:Table,actor:number,revision:number,accept:boolean){
  if(g.revision!==revision)return;
  const trap=match3998(g,actor),e=g.events.at(-1);
  if(!trap || e?.type!=="play")return;
  g.lcPassed=e.seq;
  if(!accept)return;
  g.stack=g.stack.filter(s=>{
    if(s.kind!=="time" && s.kind!=="target")return true;
    if(s.use.actor!==e.actor || s.use.card!==e.card)return true;
    return s.kind==="time" && (s.point===useTimings[0] || s.point===useTimings[1] || s.point===useTimings[11]);
  });
  g.lcTraps=g.lcTraps?.filter(t=>t.card!==trap.card);
  discard(g,trap.card,detach(g,g.players[actor],trap.card));
  const event=cue(g,actor,she,"cancel");
  emit(g,{type:"cancel",actor:e.actor,card:e.card,as:e.as});
  draw(g,g.players[actor],1);
  return event;
}
export function choices4000(g:Game,actor:number){
  const e=g.stack.at(-1),p=g.players[actor];
  if(!ready(g,actor,ben) || e?.kind!=="afterDamage" || e.reaction || "lcDone" in e ||
    e.actor!==actor || e.amount<=0 || e.source==null)return;
  const source=g.players[e.source];
  if(source?.life!=="alive")return;
  const x=source.hand.length,count=p.hand.length;
  if(count<Math.min(5,x))return {draw:Math.min(5,x)-count,min:0,cards:[],source:e.source};
  if(count<=x)return;
  const cards=p.hand.filter(id=>canTake(g,actor,actor,false,id));
  if(cards.length>x)return {draw:0,min:x+1,cards,source:e.source};
}
export function benyu(g:Game,actor:number,revision:number,cards:number[]|null){
  if(revision!==g.revision)return;
  const opts=choices4000(g,actor),e=g.stack.at(-1);
  if(!opts || e?.kind!=="afterDamage" || cards && (cards.length<opts.min ||
    new Set(cards).size!==cards.length || cards.some(id=>!opts.cards.includes(id))))return;
  g.stack[g.stack.length-1]={...e,...{lcDone:true}};
  if(!cards)return;
  const event=cue(g,actor,ben,opts.draw?"draw":"retaliate");
  if(opts.draw)draw(g,g.players[actor],opts.draw);
  else{
    g.stack.push({kind:"damage",source:actor,target:opts.source,damage:1,nature:"normal",spread:false});
    payment(g,cost(actor,"贲育",cards));
  }
  return event;
}
