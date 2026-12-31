import { enqueueEffects, requireImmediate } from "./stack.ts";
import {suspend} from "./continuations.ts";
import {blindHand} from "./sampling.ts";
import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import type {Key} from "../ruleset/language.ts";
import type {AtomicStep} from "./commands.ts";
import {checkPrice,deliverOwned} from "./materials.ts";
import {permitted} from "./access.ts";
import {judgmentCredit,settleJudgmentDraw,grantStatusDraw,statusCredit} from "./judgment-ledger.ts";
import {missCredit,settleMiss} from "./delay-ledger.ts";
import {preventedByRange} from "../abilities/authority.ts";
import {beforeDamageTraits,giftTraits} from "../traits.ts";
import {discard,processCard,receive,table,trash} from "../movement.ts";
import {heal,lose} from "../damage.ts";
import {sameKey} from "../ruleset/core.ts";
import {canTake} from "../ruleset/permissions.ts";
import {tick} from "../schedule.ts";
import {detach,draw,emit,remove,trace} from "../zones.ts";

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

export function claimProcessing(g:Game,actor:Seat,card:CardId,mode:ClaimMode|"market"="race"){
  if(mode!=="race"&&mode!=="required"&&mode!=="market")throw Error("Invalid claim mode");
  if(mode==="market"){
    if(!permitted(g,"claim",actor,card))return false;
    if(!g.market.includes(card))throw Error("Missing market alias");
    acquire(g,actor,card,"claim","required",true);
    remove(g.market,card);
    emit(g,{type:"reveal",actor,card});
    return true;
  }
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
  requireImmediate(g,"gift",e);
  const {actor,target,cards}=e;
  if(!deliverOwned(g,actor,target,"giftCards",cards,window))return;
  if(g.scenario.training)giftTraits(g,actor,target);
}

export function applyTake(g:Game,e:Step<"take">,notice?:Step<"logSkill">){
  requireImmediate(g,"take",e);
  if(notice)requireImmediate(g,"logSkill",notice);
  const {actor,target,card,obtain}=e;
  if(notice&&notice.actor!==actor)throw Error("Foreign take notice");
  if(!permitted(g,"take",actor,target,card,obtain)||!canTake(g,actor,target,obtain,card))return false;
  const source=g.players[target];
  // Draw a private index only after eligibility and visibility have passed.
  const id=card??blindHand(g,target);
  if(notice)announceSkill(g,notice);
  const src=detach(g,source,id);
  if(obtain&&g.players[actor].life!=="dead")receive(g,g.players[actor],id,src);
  else discard(g,id,src);
  emit(g,{type:"take",actor,target,card:obtain?card:id,obtain});
  return true;
}

// The old judgment leaves after the price is detached and before the new
// card is put on the table. Both sources must exist before either is spent.
export function replaceProcessing(g:Game,actor:Seat,old:CardId,card:CardId,obtain:boolean){
  checkPrice(g,actor,[card],"retrial");
  if(!permitted(g,"claim",actor,old)||typeof obtain!=="boolean")throw Error("Expired replacement");
  const source=detach(g,g.players[actor],card);
  if(obtain)claimProcessing(g,actor,old,"required");
  else {remove(g.resolving,old);discard(g,old,table);}
  processCard(g,card,source);
}

export function applyDraw(g:Game,e:Step<"draw">){
  requireImmediate(g,"draw",e);
  const start=g.transfers.length;
  if(e.delayDraw!==undefined)missCredit(g,e.delayDraw,e.actor,start);
  if(e.judgmentDraw!==undefined)judgmentCredit(g,e.judgmentDraw,e.actor,e.count);
  if(e.statusDraw)statusCredit(g,e.statusDraw.owner,e.statusDraw.seq,e.actor,e.count);
  if(permitted(g,"recipient",e.actor))draw(g,g.players[e.actor],e.count);
  // Receipts must also close on an empty deck or an expired recipient.
  if(e.distribution!==undefined)
    g.visits=[...(g.visits??[]),{id:e.distribution,seat:e.actor,start,stop:g.transfers.length}];
  if(e.delayDraw)settleMiss(g,e.delayDraw,e.actor,e.count,start);
  if(e.judgmentDraw)settleJudgmentDraw(g,e.judgmentDraw,e.actor,e.count,start);
  if(e.statusDraw)grantStatusDraw(g,e.statusDraw.owner,e.statusDraw.seq,e.actor,start);
}

export function applyHeal(g:Game,e:Step<"heal">){
  requireImmediate(g,"heal",e);
  if(permitted(g,"recipient",e.actor))heal(g,g.players[e.actor],e.amount);
}

export function applyLoss(g:Game,e:Step<"loseHp"|"loseMaxHp">){
  requireImmediate(g,e.kind==="loseHp"?"loseHp":"loseMaxHp",e);
  if(permitted(g,"recipient",e.target))lose(g,e);
}

// A duel window binds both seats and the current debt. Source death
// cannot revoke an already issued attack. A dead recipient cannot reply.
export function canOpenDuel(g:Game,e:Step<"duel">){
  permitted(g,"address",e.source);
  const active=permitted(g,"recipient",e.target),n=e.needed??1;
  if(e.target===e.source||!Number.isSafeInteger(n)||n<1||n>4||
     e.invasion!==undefined&&(typeof e.invasion!=="boolean"||e.card===undefined||e.invasion&&n!==1)||
     e.card!==undefined&&(!Number.isSafeInteger(e.card)||e.card<0||e.card>=g.scenario.cards.length))
    throw Error("Invalid duel window");
  return active;
}

export function openDamage(g:Game,e:Step<"damage">){
  // A source can die after issuing the hit. Final target liveness is checked
  // by damage after prevention and redirection, never before these windows.
  permitted(g,"address",e.target);
  if(e.source!==null)permitted(g,"address",e.source);
  if(g.scenario.training&&preventedByRange(g,e))return;
  enqueueEffects(g,suspend.applyDamage(e,"open"));
  trace(g,{point:"伤害前",actor:e.target,target:e.source,card:e.card,amount:e.damage,nature:e.nature});
  if(g.scenario.training)beforeDamageTraits(g,e);
}

export function enqueueTurn(g:Game,e:Step<"extraTurn">){
  permitted(g,"address",e.target);
  tick(g,"enqueue",e.target);
  g.extraTurns.push(e.target);
}

export function announceSkill(g:Game,e:Step<"logSkill">){
  requireImmediate(g,"logSkill",e);
  permitted(g,"address",e.actor);
  emit(g,{type:"skill",actor:e.actor,name:e.name,...(e.origin?{origin:e.origin}:{})});
}

// Some installed counters rely on repeated entries. Rule marks instead
// belong to an owner and rule id and are idempotent over their declared lifetime.
export function applyFlag(g:Game,e:Step<"flag">,...more:Step<"flag">[]){
  requireImmediate(g,"flag",e);
  for(const flag of more)requireImmediate(g,"flag",flag);
  g.turn.flags.push(e.name,...more.map(entry=>entry.name));
}

export function writeRuleMark(g:Game,key:Key){
  permitted(g,"address",key.owner);
  if(!g.ruleMarks.some(x=>sameKey(x,key)))g.ruleMarks.unshift(key);
}
