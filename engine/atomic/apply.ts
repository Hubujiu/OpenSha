import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import type {Key} from "../ruleset/language.ts";
import type {AtomicStep} from "./commands.ts";
import {permitted} from "./access.ts";
import {settleJudgmentDraw,grantStatusDraw} from "./judgment-ledger.ts";
import {settleMiss} from "./delay-ledger.ts";
import {preventedByRange} from "../abilities/authority.ts";
import {beforeDamageTraits,giftTraits} from "../traits.ts";
import {discard,receive,table,trash} from "../movement.ts";
import {heal,lose} from "../damage.ts";
import {sameKey} from "../ruleset/core.ts";
import {canTake} from "../ruleset/permissions.ts";
import {dispatch} from "../triggers.ts";
import {tick} from "../schedule.ts";
import {detach,draw,emit,randomIndex,remove,trace} from "../zones.ts";

type Step<K extends AtomicStep["kind"]>=Extract<AtomicStep,{kind:K}>;

// Replacement, recast, transfer fees and broken slots spend an owned
// card without publishing a discard action. Their distinct event follows
// the physical transfer at the calling site.
export function debitOwned(g:Game,actor:Seat,card:CardId,first=true):void{
  transferToDiscard(g,actor,card,first);
}

function transferToDiscard(g:Game,actor:Seat,card:CardId,first:boolean,reason?:"discard"){
  permitted(g,"discard",actor,card);
  discard(g,card,detach(g,g.players[actor],card,first,reason));
}

// first groups the loss window of a simultaneous payment. The separate
// reason identifies the compulsory phase debit counted by detach.
export function discardOwned(g:Game,actor:Seat,card:CardId,first=true,reason?:"discard"):void{
  transferToDiscard(g,actor,card,first,reason);
  emit(g,{type:"discard",actor,card});
}

type ClaimMode="race"|"required";
function acquire(g:Game,actor:Seat,card:CardId,source:"claim"|"recover",mode:ClaimMode,notify:boolean){
  if(!permitted(g,source,actor,card)){
    if(mode==="required")throw Error("Expired reserved material");
    return false;
  }
  remove(source==="claim"?g.resolving:g.discardPile,card);
  receive(g,g.players[actor],card,source==="claim"?table:trash,notify);
  return true;
}

export function claimProcessing(g:Game,actor:Seat,card:CardId,mode:ClaimMode="race"){
  return acquire(g,actor,card,"claim",mode,true);
}

// A listener must already hold its own recovery ticket. During immediate
// conversion the card passes through the hand without a gain window.
export function recoverDiscard(g:Game,actor:Seat,card:CardId,mode:ClaimMode|"conversion"="race"){
  return acquire(g,actor,card,"recover",mode==="race"?"race":"required",mode!=="conversion");
}

// Voluntary selection and forced payments bind different permissions at
// their origin. Both recheck the entire ordered debit before the first loss.
export function applyGift(g:Game,e:Step<"gift">,window:"each"|"batch"="each"){
  const {actor,target,cards}=e;
  if(!permitted(g,"gift",actor,target,cards))return;
  for(const [i,card] of cards.entries())
    receive(g,g.players[target],card,detach(g,g.players[actor],card,i===0),window==="each");
  if(window==="batch")dispatch(g,{point:"获得牌后",actor:target,amount:cards.length});
  if(g.scenario.training)giftTraits(g,actor,target);
}

export function applyTake(g:Game,e:Step<"take">){
  const {actor,target,card,obtain}=e;
  if(!permitted(g,"take",actor,target,card,obtain)||!canTake(g,actor,target,obtain,card))return;
  const source=g.players[target];
  // Draw a private index only after eligibility and visibility have passed.
  const id=card??source.hand[randomIndex(g,source.hand.length)];
  const src=detach(g,source,id);
  if(obtain&&g.players[actor].life!=="dead")receive(g,g.players[actor],id,src);
  else discard(g,id,src);
  emit(g,{type:"take",actor,target,card:obtain?card:id,obtain});
}

export function applyDraw(g:Game,e:Step<"draw">){
  const start=g.transfers.length;
  if(permitted(g,"recipient",e.actor))draw(g,g.players[e.actor],e.count);
  // Receipts must also close on an empty deck or an expired recipient.
  if(e.distribution!==undefined)
    g.visits=[...(g.visits??[]),{id:e.distribution,seat:e.actor,start,stop:g.transfers.length}];
  if(e.delayDraw)settleMiss(g,e.delayDraw,e.actor,e.count,start);
  if(e.judgmentDraw)settleJudgmentDraw(g,e.judgmentDraw,e.actor,e.count,start);
  if(e.statusDraw)grantStatusDraw(g,e.statusDraw.owner,e.statusDraw.seq,e.actor,start);
}

export function applyHeal(g:Game,e:Step<"heal">){
  if(permitted(g,"recipient",e.actor))heal(g,g.players[e.actor],e.amount);
}

export function applyLoss(g:Game,e:Step<"loseHp"|"loseMaxHp">){
  if(permitted(g,"recipient",e.target))lose(g,e);
}

export function openDamage(g:Game,e:Step<"damage">){
  // A source can die after issuing the hit. Final target liveness is checked
  // by damage after prevention and redirection, never before these windows.
  permitted(g,"address",e.target);
  if(e.source!==null)permitted(g,"address",e.source);
  if(g.scenario.training&&preventedByRange(g,e))return;
  g.stack.push({kind:"applyDamage",hit:e});
  trace(g,{point:"伤害前",actor:e.target,target:e.source,card:e.card,amount:e.damage,nature:e.nature});
  if(g.scenario.training)beforeDamageTraits(g,e);
}

export function enqueueTurn(g:Game,e:Step<"extraTurn">){
  permitted(g,"address",e.target);
  tick(g,"enqueue",e.target);
  g.extraTurns.push(e.target);
}

export function announceSkill(g:Game,e:Step<"logSkill">){
  permitted(g,"address",e.actor);
  emit(g,{type:"skill",actor:e.actor,name:e.name,...(e.origin?{origin:e.origin}:{})});
}

// Some installed counters rely on repeated entries. Rule marks instead
// belong to an owner and rule id and must be idempotent within the turn.
export function applyFlag(g:Game,e:Step<"flag">,...more:Step<"flag">[]){
  g.turn.flags.push(e.name,...more.map(entry=>entry.name));
}

export function writeRuleMark(g:Game,key:Key){
  permitted(g,"address",key.owner);
  if(!g.ruleMarks.some(x=>sameKey(x,key)))g.ruleMarks.unshift(key);
}
