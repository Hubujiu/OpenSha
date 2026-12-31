import { enqueueEffects } from "./stack.ts";
import {announceSkill,applyFlag,debitOwned,recoverDiscard} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Effect,Game,GameEvent,Option,Player} from "../model.ts";
import type {DelayProgram,Reuse,Clear} from "../skill-dsl/delays.ts";
import type {ReuseTicket} from "./delay-ledger.ts";
import {reserveDiscard,removeOffer,trackDamage} from "./delay-ledger.ts";
import {availableDelay,clearFor,delayById,delayKind,discardOrigin,finishMark,issuedMark,
  judgeOpening,reuseFor,rewardMiss,startMark,ticketMark} from "../skill-dsl/delay-book.ts";
import {catalog} from "../generated.ts";
import {commit} from "../use.ts";
import {def,emit,pick} from "../zones.ts";
import {hand,trash} from "../movement.ts";
import {attackRange,canDuel,distance} from "../rules.ts";
import {allowed,canTake} from "../ruleset/permissions.ts";
import {forbidden} from "../abilities/filters.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,targetOption} from "../abilities/jobs.ts";

export type DelayStep={kind:"delayAction";program:number;actor:number}&(
  {stage:"offer"|"dismiss";card:number;event:number}|
  {stage:"place";card:number;event:number;target:number;seq:number}|
  {stage:"clear";card:number;seq:number}|{stage:"finish";seq:number});

function ready(g:Game,p:Player,a:DelayProgram){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p?.life==="alive"&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function announce(g:Game,a:DelayProgram,actor:number,branchId:string){
  const origin={versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed" as const,branchId};
  announceSkill(g,atom.announce(actor,a.title,origin));
}
function eligibleTargets(g:Game,a:Reuse,actor:number,card:number){
  const p=g.players[actor],face=g.scenario.cards.find(c=>c.name===a.play[1]);
  if(!ready(g,p,a)||!face||!g.discardPile.includes(card)||!allowed(g,actor,"@canUse",face))return [];
  return g.players.filter(t=>t.life==="alive"&&
    availableDelay(a,actor,t.seat,t.delays.filter(d=>def(g,d).name===a.play[1]).map(()=>delayKind(a)))&&
    !forbidden(g,p,t,face,[card]));
}
function reserved(g:Game,a:Reuse,owner:number,card:number,seq:number){
  return g.discardOffers?.find(r=>r.program===a.id&&r.owner===owner&&r.card===card&&
    r.turn===g.turn.number&&r.seq===seq&&g.turn.flags.includes(ticketMark(a,owner,card))&&
    g.turn.flags.includes(issuedMark(a,seq)));
}
export function reuseTargets(g:Game,owner:number,event:number){
  const a=reuseFor(g.players[owner]?.general?.versionKey);
  const t=g.discardOffers?.find(r=>r.seq===event);
  return a&&t&&reserved(g,a,owner,t.card,event)?eligibleTargets(g,a,owner,t.card):[];
}
const offer=(r:ReuseTicket):DelayStep=>({kind:"delayAction",program:r.program,actor:r.owner,stage:"offer",card:r.card,event:r.seq});

export function observeDelay(g:Game,e:GameEvent){
  if(!g.scenario.identity||g.result!==null||g.draft)return;
  if(e.type==="damage"){trackDamage(g,e.source,e.amount);return;}
  if(e.type!=="discard"&&!(e.type==="take"&&!e.obtain))return;
  const actor=e.type==="take"?e.target:e.actor,card=e.card;
  const a=reuseFor(g.players[actor]?.general?.versionKey);
  if(!a||card==null||e.turn!==g.turn.number||!catalog[card])return;
  const i=g.transfers.findLastIndex(m=>m.id===card),m=g.transfers[i];
  if(!m||m.bottom||m.src!==hand(actor)||
    !discardOrigin(a,actor,(m.src-3)/4,catalog[card][1],catalog[card][2],m.dst===trash)||
    !eligibleTargets(g,a,actor,card).length)return;
  const ticket=reserveDiscard(g,a,actor,card,e.seq,i);
  if(g.turn.phase!=="discard"||g.turn.seat!==actor)enqueueEffects(g,offer(ticket));
}
// Defer compulsory discards in chronological order. The stack pops the
// earliest offer first, after the whole mandatory payment has run.
export function deferDiscards(g:Game){
  for(const r of [...g.discardOffers??[]].reverse())if(r.owner===g.turn.seat&&
    !g.stack.some(e=>e.kind==="delayAction"&&e.stage==="offer"&&e.event===r.seq))enqueueEffects(g,offer(r));
}
function reclaimMaterial(g:Game,a:Reuse,actor:number,card:number,event:number){
  if(!reserved(g,a,actor,card,event))throw Error("Expired discard reservation");
  const start=g.transfers.length;
  recoverDiscard(g,actor,card,"conversion");
  const move=g.transfers[start];
  if(!move||move.id!==card||move.src!==trash||move.dst!==hand(actor)||move.bottom||
    g.discardOffers?.some(r=>r.card===card))throw Error("Incomplete conversion recovery");
}
export function delayConversion(g:Game,actor:number,event:number,target:number,seq:number){
  const a=reuseFor(g.players[actor]?.general?.versionKey);
  const ticket=g.discardOffers?.find(r=>r.seq===event);
  if(!a||!ticket||g.sequence!==seq||!reuseTargets(g,actor,event).includes(g.players[target]))return false;
  const card=ticket.card;
  announce(g,a,actor,a.play[2]);
  g.delayAims=[...g.delayAims??[],{program:a.id,owner:actor,card,target}];
  reclaimMaterial(g,a,actor,card,event);
  const prior=g.sequence;
  commit(g,{actor,target,card,as:a.play[1]},false);
  const e=g.events.find(x=>x.seq>prior&&x.type==="play"&&x.actor===actor&&x.card===card&&x.as===a.play[1]);
  if(!e||g.delayDeclaration)throw Error("Missing or repeated delayed-trick declaration");
  g.delayDeclaration={program:a.id,owner:actor,target,card,seq:e.seq};
  return true;
}

export function reachableDelays(g:Game,actor:number){
  const target=g.turn.seat,p=g.players[actor],t=g.players[target],a=clearFor(p?.general?.versionKey);
  if(!a||!ready(g,p,a)||!judgeOpening(a,actor,target,g.turn.flags,g.turn.phase==="judge"?1:0,
    g.turn.skipped.includes("judge"))||t.life!=="alive"||distance(g,actor,target)>attackRange(g,p))return [];
  return t.delays.filter(d=>canTake(g,actor,target,false,d.card)).map(d=>d.card);
}
export function openClearing(g:Game){
  for(const p of g.players){
    const actor=p.seat,a=clearFor(p.general?.versionKey);
    if(!a)continue;
    const cards=reachableDelays(g,actor);
    if(!cards.length)continue;
    const opts=cards.map((card):Option=>({label:label(g,card),card,
      steps:[{kind:"delayAction",program:a.id,stage:"clear",actor,card,seq:g.sequence}]}));
    pick(g,actor,a.title+" · "+a.choose[3],[...opts,omit]);
    return;
  }
}
function launchAfterClear(g:Game,a:Clear,actor:number,target:number):Effect|undefined{
  const card=g.scenario.cards.findIndex(c=>c.name===a.play[1]),face=g.scenario.cards[card],t=g.players[target];
  if(face&&canDuel(t)&&allowed(g,actor,"@canUse",face)&&!forbidden(g,g.players[actor],t,face,[]))
    return {kind:"launch",use:{actor,target,card,as:a.play[1],materials:[]}};
}
export function clearDelay(g:Game,actor:number,card:number,seq:number){
  const a=clearFor(g.players[actor]?.general?.versionKey);
  if(!a||g.sequence!==seq||g.delayAttack||!reachableDelays(g,actor).includes(card))return false;
  const target=g.turn.seat,depth=g.stack.length;
  applyFlag(g,atom.flag(startMark(a,actor)));
  announce(g,a,actor,a.play[2]);
  enqueueEffects(g,{kind:"delayAction",program:a.id,actor,stage:"finish",seq});
  debitOwned(g,target,card);
  emit(g,{type:"take",actor,target,card,obtain:false});
  const attack=launchAfterClear(g,a,actor,target);
  g.delayAttack={program:a.id,owner:actor,target,card,seq,turn:g.turn.number,depth,hits:0,launched:!!attack};
  if(attack)enqueueEffects(g,attack);
  return true;
}
export function finishClear(g:Game,actor:number,seq:number){
  const a=clearFor(g.players[actor]?.general?.versionKey),r=g.delayAttack;
  if(!a||!r||r.program!==a.id||r.owner!==actor||r.seq!==seq||r.turn!==g.turn.number||
    !g.turn.flags.includes(startMark(a,actor))||g.turn.flags.includes(finishMark(a,actor))||g.sequence<=seq)return false;
  const start=g.transfers.length,expired=!ready(g,g.players[actor],a);
  g.delayResult={attack:r,limit:g.applied?.length??0,start,stop:start,draw:0,expired};
  delete g.delayAttack;
  if(expired)return true;
  applyFlag(g,atom.flag(finishMark(a,actor)));
  const count=rewardMiss(a,r.hits);
  if(count){
    announce(g,a,actor,a.after[3]);
    enqueueEffects(g,atom.draw(actor,count,["delay",a.id]));
  }
  return true;
}

export function runDelay(g:Game,e:DelayStep){
  const {actor}=e,a=delayById(e.program);
  if(!a||a.versionKey!==g.players[actor]?.general?.versionKey)throw Error("Foreign delay program");
  if(a.delayRule==="reuse"&&"event" in e){
    const t=reserved(g,a,actor,e.card,e.event);
    if(e.stage==="offer"){
      if(!t)return;
      const opts=reuseTargets(g,actor,e.event).map(p=>targetOption(p,[
        {...e,stage:"place",target:p.seat,seq:g.sequence}]));
      if(opts.length)pick(g,actor,a.title+" · "+a.play[1],[...opts,{label:"放弃",steps:[{...e,stage:"dismiss"}]}]);
      else{
        removeOffer(g,e.card);
        g.expiredDiscards=[...g.expiredDiscards??[],e.event];
      }
      return;
    }
    if(!t)throw Error("Expired discard");
    if(e.stage==="dismiss"){removeOffer(g,e.card);return;}
    if(e.stage==="place"&&delayConversion(g,actor,e.event,e.target,e.seq))return;
  }else if(a.delayRule==="clear"){
    if(e.stage==="clear"&&clearDelay(g,actor,e.card,e.seq))return;
    if(e.stage==="finish"&&g.stack.length===g.delayAttack?.depth&&finishClear(g,actor,e.seq))return;
  }
  throw Error("Invalid delay continuation");
}
