import {pilotMode} from "../contest/pilot.ts";
import type {Game,GameEvent,Judge} from "../model.ts";
import {isBlack} from "../cards.ts";
import {emit} from "../zones.ts";
import {canTake} from "../ruleset/permissions.ts";
import {printed} from "./filters.ts";
import {discardOne,drawN,wounds} from "./jobs.ts";
import {has} from "./loadout.ts";

export const xi="msgs-3956-classic";
export const xiSkills=[{id:"sk-3962",title:"天妒"},{id:"sk-3963",title:"先辅"},{id:"sk-3964",title:"筹策"}]
  .map(s=>({...s,key:xi+"/"+s.id}));
export const xiZhiCai={versionKey:xi,skillIds:xiSkills.map(s=>s.id)};
export type XiState={actor:number;target:number;plan?:"waiting"|"red"|"black"};
type Board=Game & {xi3956?:XiState};
export function xiOwner(g:Game,actor:number,index:0|1|2){
  const p=g.players[actor];
  return pilotMode(g,xi) && !g.draft && g.result===null && p?.life==="alive" &&
    !!p.general && "versionKey" in p.general && p.general.versionKey===xi && has(p,xiSkills[index].key);
}
function publish(g:Game,actor:number,index:0|1|2,branchId:string){
  const s=xiSkills[index],origin={versionKey:xi,skillId:s.id,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:s.title,...{origin}});
}
export function chooseAid(g:Board,actor:number,target:number){
  if(!xiOwner(g,actor,1) || g.xi3956 || actor===target || g.players[target]?.life!=="alive" ||
    g.turn.number!==1 || g.turn.phase!=="prepare")return false;
  g.xi3956={actor,target};
  publish(g,actor,1,"choose");
  return true;
}
function actual(g:Game,event:GameEvent){
  return event.turn===g.turn.number && (event.type==="damage" || event.type==="heal") &&
    g.events.some(e=>e.seq===event.seq && e.type===event.type && e.actor===event.actor &&
      e.amount===event.amount && e.turn===event.turn);
}
export function mirrorAid(g:Board,actor:number,event:GameEvent){
  const mark=xiSkills[1].key+"/"+event.seq;
  if(!xiOwner(g,actor,1) || g.xi3956?.actor!==actor || (event.type!=="damage" && event.type!=="heal") ||
    event.actor!==g.xi3956.target || (g.scenario.ranked?.versionKey===xi && event.type==="damage" && g.players[event.actor].life!=="alive") || !actual(g,event) || g.turn.flags.includes(mark))return false;
  g.turn.flags.push(mark);
  publish(g,actor,1,event.type);
  if(g.scenario.ranked?.versionKey===xi)(g.xiMirrorReceipts??=[]).push({source:event.seq,seq:g.sequence});
  g.stack.push(event.type==="damage"?wounds(null,actor,event.amount):{kind:"heal",actor,amount:event.amount});
  return true;
}

// One decision per point of actual damage, after rescue. Reject stale inputs
// and consume declines. The shared judge chain still handles retrial.
export function beginPlan(g:Board,actor:number,event:GameEvent,accept:boolean){
  const mark=xiSkills[2].key+"/"+event.seq;
  if(!xiOwner(g,actor,2) || g.xi3956?.actor!==actor || g.xi3956.plan ||
    event.type!=="damage" || event.actor!==actor || !actual(g,event) ||
    g.turn.flags.filter(f=>f===mark).length>=event.amount)return false;
  g.turn.flags.push(mark);
  if(accept){
    publish(g,actor,2,"judge");
    if(g.drawPile.length || g.discardPile.length){
      g.xi3956.plan="waiting";
      // I extends Judge.reason with 筹策 in the isolated dispatcher.
      g.stack.push({kind:"judgeStart",judge:{actor,reason:"筹策" as Judge["reason"]}});
    }
  }
  return true;
}
export function planResult(g:Board,actor:number,card:number){
  if(g.xi3956?.actor!==actor || g.xi3956.plan!=="waiting" || !g.resolving.includes(card))return false;
  g.xi3956.plan=isBlack(printed(g,g.players[actor],card))?"black":"red";
  return true;
}
export function announceEnvy(g:Game,actor:number,card:number){
  const last=g.trace.at(-1);
  if(!xiOwner(g,actor,0) || last?.point!=="判定牌生效后" || last.actor!==actor || last.card!==card ||
    !g.resolving.includes(card) || g.stack.some(e=>e.kind==="gain" && e.card===card))return false;
  publish(g,actor,0,"base");
  g.stack.push({kind:"gain",actor,card});
  return true;
}
export function finishPlan(g:Board,actor:number,target:number,card:number|null){
  const state=g.xi3956,p=g.players[target];
  if(!xiOwner(g,actor,2) || state?.actor!==actor || p?.life!=="alive")return false;
  if(state.plan==="red" && card===null){
    const double=target===state.target;
    publish(g,actor,2,double?"double":"red");
    g.stack.push(drawN(target,double?2:1));
  }else if(state.plan==="black"){
    if(actor===target && card!==null && p.hand.includes(card) && canTake(g,actor,target,false,card)){
      g.stack.push(discardOne(actor,card));
    }else{
      if(!canTake(g,actor,target,false,card) || (card===null?actor===target || !p.hand.length:
        !Object.values(p.equipment).includes(card) && !p.delays.some(d=>d.card===card)))return false;
      g.stack.push({kind:"take",actor,target,card,obtain:false});
    }
    publish(g,actor,2,"black");
  }else return false;
  delete state.plan;
  return true;
}
