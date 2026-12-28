import type { Game, Effect, Player } from "../model.ts";
import type { Seat } from "../cards.ts";
import { detach, offTurnLoss, emit, pick } from "../zones.ts";
import { discard, hand, move } from "../movement.ts";
import { dispatch } from "../triggers.ts";
import { label, owned } from "./jobs.ts";

/** Selection is private. No cost is paid before the entire exact set
 * is present. Work grows linearly in the number of available cards
 * per step, without enumerating combinations or mutating a pending job. */
export type Payment = {
  kind:"payment"; actor:Seat; title:string; count:number; equipment:boolean;
  cards:number[]; to?:Seat; returnId?:number; decisionId?:number; after:Effect[];
};

export function payment(g:Game,e:Payment) {
  const p=g.players[e.actor],t=e.to==null?undefined:g.players[e.to];
  if(p.life==="dead" || t?.life==="dead")return;
  const pool=e.equipment?owned(p):p.hand;
  if(!Number.isSafeInteger(e.count)||e.count<0||e.cards.length>e.count||
      e.cards.some(c=>!pool.includes(c)) || new Set(e.cards).size!==e.cards.length || t===p)
    throw Error("Invalid private payment");
  // A cost can become unaffordable while a preceding transfer triggers
  // another loss. Abort the continuation before the first selection.
  // A stale or forged selection still fails closed.
  if(e.count>pool.length){
    if(e.cards.length)throw Error("Incomplete private payment");
    return;
  }
  if(e.cards.length!==e.count){
    const left=pool.filter(c=>!e.cards.includes(c));
    pick(g,e.actor,e.title+" · "+e.cards.length+"/"+e.count,left.map(card=>({
      card,label:label(g,card),priority:g.scenario.cards[card].name==="桃"?0:1,
      steps:[{...e,cards:[...e.cards,card]}],
    })));
    return;
  }
  g.stack.push(...e.after.slice().reverse());
  if(t)g.stack.push({kind:"gift",actor:p.seat,target:t.seat,cards:e.cards});
  else for(const card of e.cards){
    discard(g,card,detach(g,p,card,card===e.cards[0]));
    emit(g,{type:"discard",actor:p.seat,card});
  }
}

export function pay(actor:Seat,title:string,count:number,after:Effect[]=[],equipment=true):Payment {
  return {kind:"payment",actor,title,count,equipment,cards:[],after};
}

/** The whole price leaves before equipment loss or other reactions run. */
export function cost(actor:Seat,title:string,cards:readonly number[]):Payment {
  return {...pay(actor,title,cards.length),cards:cards.slice()};
}

/** A bulk exchange has no intermediate empty hand. Reactions observe
 * the two resulting hands together, without revealing their identities. */
export function exchange(g:Game,a:Player,b:Player) {
  if(a===b || a.life!=="alive" || b.life!=="alive")return;
  const ah=a.hand,bh=b.hand;
  for(const card of ah)move(g,card,hand(a.seat),hand(b.seat));
  for(const card of bh)move(g,card,hand(b.seat),hand(a.seat));
  a.hand=bh;b.hand=ah;
  for(const [p,given] of [[b,bh],[a,ah]] as const){
    const actor=p.seat;
    if(p.hand.length)dispatch(g,{point:"获得牌后",actor,amount:p.hand.length});
    if(given.length){
      offTurnLoss(g,p);
      dispatch(g,{point:"失去牌后",actor,amount:given.length});
      if(!p.hand.length)dispatch(g,{point:"失去最后手牌后",actor});
    }
  }
}
