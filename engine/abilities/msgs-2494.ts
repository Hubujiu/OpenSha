import type {Game,Effect} from "../model.ts";
import {canTake} from "../ruleset/permissions.ts";
import {emit,detach} from "../zones.ts";
import {discard} from "../movement.ts";
import {has} from "./loadout.ts";
import {cost,payment} from "./payment.ts";

const versionKey="msgs-2494-classic",qing=versionKey+"/sk-2507",jue=versionKey+"/sk-2508";
export const canyun=versionKey+"/sk-2509";
export const ji2494={versionKey,name:"嵇康",gender:"男",faction:"魏",hp:3,skills:[qing,jue]} as const;
type State=Game & {legacy2494?:readonly {actor:number;inherit:boolean;used:number[]}[]};
function owns(g:State,a:number,key:string){
  const p=g.players[a],h=p?.general;
  if(!g.scenario.identity || g.draft || g.result!==null || !p || p.concealed || p.silenced)return false;
  if(key!==canyun && h?.name===ji2494.name && "versionKey" in h && h.versionKey===versionKey && has(p,key))return true;
  return !!g.legacy2494?.some(t=>t.actor===a && (key===canyun || key===jue && t.inherit));
}
function publish(g:Game,actor:number,key:string,branchId:string){
  const origin={versionKey,skillId:key.split("/")[1],sourceId:key===canyun?"derived" as const:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:key===qing?"清弦":key===jue?"绝响":"残韵",...{origin}});
}
export function tuneMenu(g:State,actor:number){
  const p=g.players[actor],key=owns(g,actor,qing)?qing:canyun;
  if(!owns(g,actor,key) || g.turn.seat!==actor || p.life!=="alive" || g.turn.phase!=="play" ||
    g.turn.flags.includes(key))return;
  const ban=g.legacy2494?.find(t=>t.actor===actor)?.used??[];
  const targets=g.players.filter(t=>t.life==="alive" && t!==p && !ban.includes(t.seat)).map(t=>t.seat);
  const cards=[...p.hand,...Object.values(p.equipment)].filter(id=>canTake(g,actor,actor,false,id));
  if(targets.length && cards.length)return {key,targets,cards,max:Math.min(p.hp,cards.length,targets.length)};
}
export function tune(g:State,actor:number,revision:number,cards:number[]|null,targets:number[]){
  const m=tuneMenu(g,actor);
  if(g.prompt || revision!==g.revision || !m || !cards?.length || cards.length!==targets.length ||
    cards.length>m.max || new Set(cards).size!==cards.length || new Set(targets).size!==targets.length ||
    cards.some(c=>!m.cards.includes(c)) || targets.some(t=>!m.targets.includes(t)))return false;
  const p=g.players[actor],full=targets.length===p.hp,depth=g.stack.length;
  g.turn.flags.push(m.key);
  if(m.key===canyun)g.legacy2494=g.legacy2494?.map(t=>t.actor===actor?{...t,used:[...t.used,...targets]}:t);
  payment(g,cost(actor,"弦",cards));
  const steps:Effect[]=[],count=Object.keys(p.equipment).length;
  for(const seat of m.targets.slice().sort((a,b)=>(a-actor+g.players.length)%g.players.length-(b-actor+g.players.length)%g.players.length)){
    if(!targets.includes(seat))continue;
    const n=Object.keys(g.players[seat].equipment).length;
    publish(g,actor,m.key,n<count?"heal":n>count?"loss":"draw");
    steps.push(n<count?{kind:"heal",actor:seat,amount:1}:n>count?{kind:"loseHp",target:seat,amount:1}:
      {kind:"draw",actor:seat,count:1});
  }
  if(full){publish(g,actor,m.key,"full");steps.push({kind:"draw",actor,count:1})}
  g.stack.splice(depth,0,...steps.reverse());
  return true;
}
export function dying2494(g:State,actor:number){
  return owns(g,actor,jue) && g.players[actor].life==="dying" && !g.turn.flags.includes("jue/"+actor);
}
export function last2494(g:State,actor:number,source:number|null,target:number|null){
  if(!dying2494(g,actor) || target!==null && g.players[target]?.life!=="alive")return false;
  g.turn.flags.push("jue/"+actor);
  if(source!==null && g.players[source]?.life==="alive"){
    const killer=g.players[source];
    publish(g,actor,jue,"punish");
    g.stack.push({kind:"loseHp",target:source,amount:1});
    const gear=Object.values(killer.equipment);
    if(gear.length)payment(g,cost(source,"绝响",gear));
  }
  if(target!==null){
    if(!g.legacy2494?.some(t=>t.actor===target))
      g.legacy2494=[...g.legacy2494??[],{actor:target,inherit:false,used:[]}];
    publish(g,actor,jue,"pass");
  }
  return true;
}
export function clubs2494(g:State,actor:number){
  if(!g.legacy2494?.some(t=>t.actor===actor && !t.inherit) || g.players[actor].life!=="alive" ||
    g.turn.flags.includes("club/"+actor))return [];
  return g.players.flatMap(p=>[...Object.values(p.equipment),...p.delays.map(d=>d.card)]
    .filter(id=>g.scenario.cards[id].suit==="♣" && canTake(g,actor,p.seat,false,id)).map(card=>({seat:p.seat,card})));
}
export function inherit2494(g:State,actor:number,revision:number,id:number|null){
  const options=clubs2494(g,actor),opt=options.find(o=>o.card===id);
  if(g.prompt || revision!==g.revision || !options.length || !opt && id!==null)return false;
  g.turn.flags.push("club/"+actor);
  if(!opt)return false;
  discard(g,opt.card,detach(g,g.players[opt.seat],opt.card));
  emit(g,{type:"discard",actor:opt.seat,card:opt.card});
  g.legacy2494=g.legacy2494?.map(t=>t.actor===actor?{...t,inherit:true}:t);
  publish(g,actor,jue,"inherit");
  return true;
}
