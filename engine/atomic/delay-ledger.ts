import {applyFlag} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game} from "../model.ts";
import type {Reuse} from "../skill-dsl/delays.ts";
import {reuseFor,ticketMark,issuedMark} from "../skill-dsl/delay-book.ts";

export type ReuseTicket={program:number;owner:number;card:number;seq:number;turn:number;move:number};
export type DelayAim={program:number;owner:number;card:number;target:number};
export type DelayAttack=DelayAim&{seq:number;turn:number;depth:number;hits:number;launched:boolean};
export type DelayResult={attack:DelayAttack;limit:number;start:number;stop:number;draw:number;expired:boolean};

export function reserveDiscard(g:Game,a:Reuse,owner:number,card:number,seq:number,move:number){
  const ticket={program:a.id,owner,card,seq,turn:g.turn.number,move};
  if(g.discardOffers?.some(r=>r.card===card||r.seq===seq))throw Error("Duplicate discard opportunity");
  applyFlag(g,atom.flag(issuedMark(a,seq)),atom.flag(ticketMark(a,owner,card)));
  g.discardOffers=[...g.discardOffers??[],ticket];
  g.newDiscards=[...g.newDiscards??[],ticket];
  return ticket;
}
// Moving a card out of the discard pile ends its opportunity even if it
// returns before the next decision. A later discard needs its own event.
export function removeOffer(g:Game,card:number){
  const list=g.discardOffers,t=list?.find(r=>r.card===card);
  if(!list||!t)return;
  const a=reuseFor(g.players[t.owner]?.general?.versionKey);
  if(!a||a.id!==t.program)throw Error("Invalid discard owner");
  g.turn.flags=g.turn.flags.filter(f=>f!==ticketMark(a,t.owner,card));
  g.discardOffers=list.filter(r=>r.card!==card);
}
export function trackPlacement(g:Game){
  // A lethal attack can end the match inside rescue, before its return
  // continuation runs. Consume it without granting a post-game draw.
  if(g.result!==null&&g.delayAttack){
    const end=g.transfers.length;
    g.delayResult={attack:g.delayAttack,limit:g.applied?.length??0,start:end,stop:end,draw:0,expired:true};
    delete g.delayAttack;
  }
  if(!g.delayAims)return;
  const remaining=g.delayAims.filter(r=>g.resolving.includes(r.card)&&
    !g.transfers.some(m=>m.id===r.card&&m.src===2&&m.dst!==2));
  if(remaining.length)g.delayAims=remaining;else delete g.delayAims;
}
export function trackDamage(g:Game,source:number|null,amount:number){
  const r=g.delayAttack;
  if(r?.launched&&r.owner===source&&r.turn===g.turn.number)g.delayAttack={...r,hits:r.hits+amount};
}
export function missCredit(g:Game,program:number,actor:number,start:number){
  const r=g.delayResult;
  if(!r||r.attack.program!==program||r.attack.owner!==actor||r.expired||r.attack.hits!==0||r.start!==start)
    throw Error("Detached no-damage reward");
  return r;
}
export function settleMiss(g:Game,program:number,actor:number,count:number,start:number){
  const r=missCredit(g,program,actor,start);
  const draw=g.transfers.slice(start).filter(m=>m.src===0&&m.dst===3+4*actor).length;
  if(draw>count)throw Error("Excess no-damage reward");
  g.delayResult={...r,stop:g.transfers.length,draw};
}
