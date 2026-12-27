import type {Game,GameEvent,Judge,Player} from "../model.ts";
import {beginChenDing,finishChenDing} from "./chen-judge-ledger.ts";
import {statusChange} from "../status.ts";
import {isBlack} from "../cards.ts";
import {def,detach,emit} from "../zones.ts";
import {discard} from "../movement.ts";
import {has} from "./loadout.ts";
import {printed} from "./filters.ts";
import {drawN} from "./jobs.ts";

const versionKey="msgs-3338-classic";
export const dingKey=versionKey+"/sk-3339",faKey=versionKey+"/sk-3340";
export function chenOwner(g:Game,p:Player,key:string){
  return g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===versionKey && !g.draft && g.result===null && p.life==="alive" &&
    !!p.general && "versionKey" in p.general && p.general.versionKey===versionKey && has(p,key);
}
function publish(g:Game,actor:number,skillId:string,branchId:string){
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:skillId==="sk-3339"?"定品":"法恩",...{origin}});
}
const family=(f?:string)=>dingKey+"/"+(f==="延时"?"锦囊":f);
export function rememberChen(g:Game,event:GameEvent){
  const responseUse=event.type==="respond" && ["counter","evade"].includes(def(g,event).effect.kind);
  if(event.type!=="play" && event.type!=="discard" && !responseUse && !(event.type==="take" && !event.obtain && event.card!=null))return;
  const actor=event.type==="take"?event.target:event.actor;
  if(actor!==g.turn.seat || !chenOwner(g,g.players[actor],dingKey))return;
  const card=event.type==="play"||event.type==="respond"?def(g,event):g.scenario.cards[event.card!];
  const mark=family(card.family);
  if(!g.turn.flags.includes(mark))g.turn.flags.push(mark);
}
export function dingCards(g:Game,p:Player){
  return chenOwner(g,p,dingKey) && g.turn.phase==="play" && g.turn.seat===p.seat ?
    p.hand.filter(id=>!g.turn.flags.includes(family(g.scenario.cards[id].family))):[];
}
export function dingTargets(g:Game){
  return g.players.filter(t=>t.life==="alive" && t.hp<t.maxHp && !g.turn.flags.includes(dingKey+"/done/"+t.seat));
}
export function ding(g:Game,actor:number,seq:number,card:number,target:number){
  const p=g.players[actor],t=g.players[target],wait=dingKey+"/judge/"+target;
  if(!p || seq!==g.sequence || !dingCards(g,p).includes(card) || !dingTargets(g).includes(t) ||
    g.turn.flags.includes(wait))return false;
  beginChenDing(g,actor,target,card);
  g.turn.flags.push(wait);
  publish(g,actor,"sk-3339","judge");
  g.stack.push({kind:"judgeStart",judge:{actor:target,source:actor,reason:"定品" as Judge["reason"]}});
  discard(g,card,detach(g,p,card));
  emit(g,{type:"discard",actor,card});
  rememberChen(g,g.events.at(-1)!);
  return true;
}
export function resultB(g:Game,target:number,card:number){
  const actor=g.turn.seat,p=g.players[actor],t=g.players[target];
  const i=g.turn.flags.indexOf(dingKey+"/judge/"+target);
  if(i<0 || !chenOwner(g,p,dingKey) || t?.life!=="alive" || !g.resolving.includes(card))return false;
  g.turn.flags.splice(i,1);
  const black=isBlack(printed(g,t,card));
  finishChenDing(g,actor,target,card,black?Math.max(0,t.maxHp-t.hp):0);
  if(black){
    publish(g,actor,"sk-3339","black");
    g.turn.flags.push(dingKey+"/done/"+target);
    if(t.hp<t.maxHp)g.stack.push({kind:"draw",actor:target,count:t.maxHp-t.hp,chenReward:true});
  }else{
    publish(g,actor,"sk-3339","red");
    statusChange(g,p,"chenFlip",card);
    emit(g,{type:"flip",actor,active:p.faceDown});
  }
  return true;
}
export function faen(g:Game,actor:number,e:GameEvent,accept:boolean){
  const key=faKey+"/"+e.seq;
  if(!chenOwner(g,g.players[actor],faKey) || !(e.type==="flip" || e.type==="link" && e.active) ||
    g.players[e.actor]?.life!=="alive" || e.turn!==g.turn.number || g.turn.flags.includes(key) ||
    !g.events.some(v=>v.seq===e.seq && v.type===e.type && v.actor===e.actor && v.active===e.active))return false;
  g.turn.flags.push(key);
  if(accept){
    publish(g,actor,"sk-3340",e.type);
    g.stack.push(drawN(e.actor,1));
  }
  return true;
}
