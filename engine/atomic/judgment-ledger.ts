import {orientationEvent,orientationFor,remainingTickets,statusGrant,statusMark} from "../skill-dsl/judgment-book.ts";
import type {Game,Judge} from "../model.ts";
import {deck,hand} from "../movement.ts";
import type {Orientation,PaidJudgment} from "../skill-dsl/judgments.ts";

export type PendingJudgment={program:number;owner:number;target:number;paid:number;card:number};
export type JudgmentReward=PendingJudgment&{wanted:number};
export type JudgmentEntry=PendingJudgment&{kind:0|1|2|3;old:number;actor:number;draw:number;start:number;end:number};
export type OrientationTicket={program:number;owner:number;actor:number;seq:number;turn:number;edit:number;kind:"link"|"flip";active:boolean};
export type OrientationResult={owner:number;seq:number;result:"accept"|"decline"|"expired";start:number;stop:number};

function record(g:Game,e:JudgmentEntry){g.judgmentJournal=[...g.judgmentJournal??[],e];}
export function openJudgment(g:Game,a:PaidJudgment,owner:number,target:number,paid:number){
  if(g.pendingJudgment)throw Error("Paid judgment already pending");
  g.pendingJudgment={program:a.id,owner,target,paid,card:0};
}
export function checkJudgment(g:Game,j:Judge){
  if(j.reason!=="paidJudgment")return;
  const p=g.pendingJudgment;
  if(!p||p.program!==j.program||p.owner!==j.source||p.target!==j.actor||p.card!==0)
    throw Error("Invalid initial judgment");
  return p;
}
export function revealJudgment(g:Game,j:Judge,revealed:number|null){
  const p=checkJudgment(g,j);
  if(!p)return;
  if(revealed===null)throw Error("Invalid initial judgment");
  const next={...p,card:revealed+1};
  g.pendingJudgment=next;
  record(g,{...next,kind:0,old:0,actor:p.owner,draw:0,start:g.transfers.length,end:g.transfers.length+1});
}
export function replaceJudgment(g:Game,old:number,replacement:number,actor:number){
  const p=g.pendingJudgment;
  if(!p||p.card!==old+1)return;
  const next={...p,card:replacement+1};
  g.pendingJudgment=next;
  record(g,{...next,kind:1,old:old+1,actor,draw:0,start:g.transfers.length-2,end:g.transfers.length});
}
export function finishJudgment(g:Game,a:PaidJudgment,owner:number,target:number,revealed:number,draw:number){
  const p=g.pendingJudgment;
  if(!p||p.program!==a.id||p.owner!==owner||p.target!==target||p.card!==revealed+1)
    throw Error("Invalid final judgment");
  record(g,{...p,kind:2,old:p.card,actor:owner,draw,start:g.transfers.length,end:g.transfers.length});
  if(draw>0){
    if(g.judgmentReward)throw Error("Judgment reward already pending");
    g.judgmentReward={...p,wanted:draw};
  }
  delete g.pendingJudgment;
}
export function judgmentCredit(g:Game,program:number,target:number,wanted:number){
  const p=g.judgmentReward;
  if(!p||p.program!==program||p.target!==target||p.wanted!==wanted)throw Error("Invalid judgment reward");
  return p;
}
export function settleJudgmentDraw(g:Game,program:number,target:number,wanted:number,start:number){
  const p=judgmentCredit(g,program,target,wanted);
  const draw=g.transfers.slice(start).filter(m=>m.src===deck&&m.dst===hand(target)).length;
  record(g,{program,owner:p.owner,target,paid:p.paid,card:p.card,kind:3,old:p.card,actor:target,draw,start,end:g.transfers.length});
  delete g.judgmentReward;
}
export function reserveStatus(g:Game,a:Orientation,owner:number,e:{seq:number;turn:number;actor:number;type:"flip"|"link";active:boolean}){
  if(g.statusTickets?.some(t=>t.seq===e.seq&&t.owner===owner))throw Error("Duplicate orientation ticket");
  const ticket={program:a.id,owner,actor:e.actor,seq:e.seq,turn:e.turn,
    edit:Math.max(0,g.edits[e.actor].length-1),kind:e.type,active:e.active};
  g.statusTickets=[...g.statusTickets??[],ticket];
  g.issuedStatus=[...g.issuedStatus??[],ticket];
  return ticket;
}
export function consumeStatus(g:Game,owner:number,seq:number,result:OrientationResult["result"],start=g.transfers.length){
  const tickets=g.statusTickets;
  if(!tickets?.some(t=>t.owner===owner&&t.seq===seq))throw Error("Unknown orientation ticket");
  g.statusTickets=remainingTickets(tickets,owner,seq);
  g.statusResults=[...g.statusResults??[],{owner,seq,result,start,stop:g.transfers.length}];
}
// The command carries the owner and event number. Resolve the issuing
// program from that exact ticket before taking the first physical card.
export function statusCredit(g:Game,owner:number,seq:number,actor:number,count:number){
  const t=g.statusTickets?.find(t=>t.owner===owner&&t.seq===seq);
  const a=orientationFor(g.players[owner]?.general?.versionKey);
  if(!t||!a||!g.scenario.identity||t.program!==a.id||t.actor!==actor||t.turn!==g.turn.number||
    !orientationEvent(a,t.kind,t.active)||!g.turn.flags.includes(statusMark(a,seq))||
    count!==statusGrant(a,true))throw Error("Invalid orientation draw receipt");
}
export function grantStatusDraw(g:Game,owner:number,seq:number,actor:number,start:number){
  if(!g.statusTickets?.some(t=>t.owner===owner&&t.seq===seq&&t.actor===actor))throw Error("Wrong orientation draw seat");
  consumeStatus(g,owner,seq,"accept",start);
}
