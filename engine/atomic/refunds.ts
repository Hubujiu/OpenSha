import {announceSkill,applyDraw} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game} from "../model.ts";
import type {RefundProgram} from "../skill-dsl/refunds.ts";
import {refundFor} from "../skill-dsl/refund-book.ts";
import {recipientAllowed,singleBatch} from "../skill-dsl/refunds.ts";
import {has} from "../abilities/loadout.ts";
import {closingWithLedger,discardStep,answerWithLedger,startLedger,rollLedger} from "../abilities/discard-budget.ts";
import type {ClosingBatch} from "../abilities/discard-budget.ts";
import {remove,pick} from "../zones.ts";
import {receive,trash,hand,deck} from "../movement.ts";

export type RefundStep=Readonly<{kind:"refund";program:number;owner:number;recipient:number;round:number;
  turn:number;anchor:number;card:number;accept:boolean}>;
function listener(g:Game){
  if(!g.scenario.identity)return;
  const owners=g.players.filter(p=>refundFor(p.general?.versionKey));
  if(owners.length>1)throw Error("Overlapping discard subscribers");
  const p=owners[0],a=p&&refundFor(p.general?.versionKey);
  if(a&&p.life==="alive"&&has(p,a.key))return {program:a,owner:p.seat};
}
function ledger(g:Game){
  const l=g.refundLedger?rollLedger(g.refundLedger,g.turn.round):startLedger(g.turn.round);
  if(!l)throw Error("Invalid recipient credit ledger");
  return l;
}
function reply(a:RefundProgram,b:ClosingBatch,accept:boolean):RefundStep{
  const {owner,batch}=b.pending!;
  return {kind:"refund",program:a.id,owner,recipient:batch.actor,round:batch.round,
    turn:batch.turn,anchor:batch.anchor,card:batch.cards[0],accept};
}
export function refundView(g:Game){
  const subscriber=listener(g),b=g.discardBatch,l=g.turn.round?ledger(g):null;
  const a=subscriber?.program,owner=subscriber?.owner;
  const active=a&&owner!==undefined&&recipientAllowed(a,owner,g.turn.seat);
  if(b?.pending){
    const q=g.prompt;
    if(!a||q?.kind!=="pick"||q.actor!==owner||q.options.length!==2||b.pending.owner!==owner||
      q.options.some((o,i)=>{
        const r=o.steps[0],k=reply(a,b,i===0);
        return o.steps.length!==1||r.kind!=="refund"||r.program!==k.program||r.owner!==k.owner||
          r.turn!==k.turn||r.recipient!==k.recipient||r.round!==k.round||r.anchor!==k.anchor||
          r.card!==k.card||r.accept!==k.accept;
      }))throw Error("Invalid return ballot");
  }else if(g.prompt?.kind==="pick"&&g.prompt.options.some(o=>o.steps.some(e=>e.kind==="refund")))
    throw Error("Detached return ballot");
  return {program:a?.id??0,owner:owner===undefined?0:owner+1,anchor:b?b.anchor+1:0,
    used:l?.used.map(x=>x.actor)??[],initial:b?.initialOwed??0,card:(b?.pending?.batch.cards[0]??-1)+1,
    eligible:!!active&&!!l&&!l.used.some(x=>x.owner===owner&&x.actor===g.turn.seat)};
}
export function completeBatch(g:Game,allowance:number){
  const sub=listener(g),h=g.turn.seat;
  if(!sub||!recipientAllowed(sub.program,sub.owner,h))return;
  if(g.discardBatch&&!g.discardBatch.closed&&g.discardBatch.turn===g.turn.number)return;
  g.refundLedger=ledger(g);
  g.discardBatch=closingWithLedger(g.refundLedger,h,g.turn.number,g.revision,g.players[h].hand,allowance,[sub.owner]);
}
export function oneDiscard(g:Game,card:number){
  const b=g.discardBatch;
  if(!b||b.closed)return;
  const sub=listener(g),p=g.players[b.actor],m=g.transfers[0];
  if(!sub||!m||m.id!==card||m.src!==hand(b.actor)||m.dst!==trash||m.bottom||g.turn.number!==b.turn||
    g.turn.seat!==b.actor||g.turn.round!==b.round)throw Error("Missing compulsory debit");
  const {program:a,owner}=sub;
  const offer=b.eligible.includes(owner)&&singleBatch(a,b.initialOwed,b.discarded.length+1,
    Math.max(0,p.hand.length-b.limit));
  const next=discardStep(b,{revision:g.revision-1,card,handAfter:p.hand,
    move:{card,from:"hand",to:"discard",seat:b.actor},trash:g.discardPile,offerOwner:offer?owner:null});
  if(!next)throw Error("Invalid compulsory debit");
  g.discardBatch=next;
  if(next.pending)pick(g,owner,a.title+" · "+a.offer[0],[true,false].map((accept,i)=>({
    label:a.offer[i+1],steps:[reply(a,next,accept)]})));
}
export function discardRefund(g:Game,e:RefundStep){
  const b=g.discardBatch,sub=listener(g),{owner,recipient,turn,round,anchor,card,accept}=e;
  if(!sub||sub.owner!==owner||sub.program.id!==e.program||!b?.pending||owner!==b.pending.owner||
    recipient!==b.actor||anchor!==b.anchor||b.turn!==turn||b.round!==round||turn!==g.turn.number||
    round!==g.turn.round||card!==b.pending.batch.cards[0]||g.revision!==b.revision+1||
    !g.discardPile.includes(card))throw Error("Expired single discard response");
  const p=g.players[recipient],a=sub.program,start=g.transfers.length;
  if(accept){
    announceSkill(g,atom.announce(owner,a.title,{versionKey:a.versionKey,
      skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId:a.offer[3]}));
    for(const op of a.settle){
      if(op[0]==="return"){
        remove(g.discardPile,card);
        receive(g,p,card,trash);
      }else applyDraw(g,atom.draw(owner,op[2]));
    }
  }
  const moves=g.transfers.slice(start),first=moves[0],reward=moves.find(m=>m.src===deck&&m.dst===hand(owner));
  if(accept&&(first?.id!==card||first.src!==trash||first.dst!==hand(recipient)||first.bottom))
    throw Error("Missing physical refund");
  const result=answerWithLedger(ledger(g),b,{revision:b.revision,owner,actor:recipient,round,turn,anchor,card,
    accept,handAfter:p.hand,...(accept?{returned:{card,from:"discard",to:"hand",seat:recipient},
      ...(reward?{drawn:{card:reward.id,from:"deck",to:"hand",seat:owner}}:{drawEmpty:true})}:{})});
  if(!result)throw Error("Invalid single discard receipt");
  g.discardBatch=result.state;g.refundLedger=result.ledger;
}
