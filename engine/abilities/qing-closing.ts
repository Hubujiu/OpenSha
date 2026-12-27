import type {Game} from "../model.ts";
import {has} from "./loadout.ts";
import {closingWithLedger,discardStep,answerWithLedger,startLedger,rollLedger} from "./discard-budget.ts";
import {draw,remove,emit,pick} from "../zones.ts";
import {receive,trash,hand,deck} from "../movement.ts";
export const xia="msgs-13676-classic",qing="msgs-13676-classic/sk-13704";
export function qingOwner(g:Game){return g.scenario.identity?g.players.find(p=>p.life==="alive"&&p.general?.versionKey===xia&&has(p,qing))?.seat:undefined;}
function ledger(g:Game){return g.qingLedger?rollLedger(g.qingLedger,g.turn.round)!:startLedger(g.turn.round);}
export function qingView(g:Game){
 const owner=qingOwner(g),l=g.turn.round?ledger(g):null,b=g.qingBatch;
 return {used:l?.used.map(x=>x.actor)??[],initial:b?.initialOwed??0,card:(b?.pending?.batch.cards[0]??-1)+1,eligible:owner!==undefined&&!!l&&!l.used.some(x=>x.owner===owner&&x.actor===g.turn.seat)};
}
export function qingStart(g:Game,allowance:number){
 const owner=qingOwner(g);if(owner===undefined)return;
 if(!g.qingBatch||g.qingBatch.turn!==g.turn.number||g.qingBatch.closed){
   g.qingLedger=ledger(g);g.qingBatch=closingWithLedger(g.qingLedger,g.turn.seat,g.turn.number,g.revision,g.players[g.turn.seat].hand,allowance,[owner]);
 }
}
export function qingDiscarded(g:Game,card:number){
 const b=g.qingBatch;if(!b||b.closed)return;
 const p=g.players[b.actor],owner=b.eligible[0];
 const m=g.transfers.find(t=>t.id===card&&t.src===hand(b.actor)&&t.dst===trash);
 if(!m)throw Error("Missing confirmed compulsory discard");
 const n=discardStep(b,{revision:g.revision-1,card,handAfter:p.hand,move:{card,from:"hand",to:"discard",seat:p.seat},trash:g.discardPile,
   offerOwner:owner!==undefined&&b.initialOwed===1&&b.discarded.length===0?owner:null});
 if(!n)throw Error("Invalid compulsory batch");g.qingBatch=n;
 if(n.pending)pick(g,n.pending.owner,"清俭 · 返还",[{label:"返还并摸牌",steps:[]},{label:"不发动",steps:[]}]);
}
export function qingAnswer(g:Game,actor:number,index:number){
 const b=g.qingBatch;if(!b?.pending)return false;
 const c=b.pending.batch.cards[0],p=g.players[b.actor],accept=index===0;
 if(actor!==b.pending.owner||index>1||g.revision!==b.revision+1||!g.discardPile.includes(c))throw Error("Invalid Qingjian choice");
 const start=g.transfers.length;
 if(accept){
   emit(g,{type:"skill",actor,name:"清俭",origin:{versionKey:xia,skillId:"sk-13704",sourceId:"printed",branchId:"base"}});
   remove(g.discardPile,c);receive(g,p,c,trash);draw(g,g.players[actor],1);
 }
 const m=g.transfers.slice(start).find(t=>t.src===deck&&t.dst===hand(actor));
 const next=answerWithLedger(ledger(g),b,{revision:b.revision,owner:actor,actor:b.actor,round:b.round,turn:b.turn,anchor:b.anchor,card:c,accept,handAfter:p.hand,
  ...(accept?{returned:{card:c,from:"discard",to:"hand",seat:b.actor},...(m?{drawn:{card:m.id,from:"deck",to:"hand",seat:actor}}:{drawEmpty:true})}:{})});
 if(!next)throw Error("Invalid Qingjian receipt");g.qingBatch=next.state;g.qingLedger=next.ledger;return true;
}
