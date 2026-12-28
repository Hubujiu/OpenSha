import {owned as available} from "./jobs.ts";
import {discard,gear,hand,receive,table,trash} from "../movement.ts";
import {commit} from "../use.ts";
import {detach,emit,randomIndex,remove} from "../zones.ts";
import {active,announce} from "./xc.ts";
import type {Board} from "./xc.ts";


// Consume only a witnessed loss in this revision. A single transfer out of
// the processing zone alone does not certify a one-card response.
function lost(g:Board,owner:number,card:number){
  const e=g.events.at(-1),m=g.transfers.at(-1);
  if(!e || e.seq!==g.sequence || e.turn!==g.turn.number ||
     m?.dst!==trash || m.id!==card || g.discardPile.at(-1)!==card)return false;
  const own=(zone:number)=>zone===hand(owner) || zone===gear(owner);
  if(e.type==="take")return !e.obtain && e.target===owner && e.card===card && own(m.src);
  if(e.type==="discard")return e.actor===owner && e.card===card && own(m.src);
  if((e.type!=="respond" && e.type!=="play") || e.actor!==owner || e.card!==card || m.src!==table)return false;
  const payments=g.transfers.filter(x=>own(x.src) && x.dst===table);
  return payments.length===1 && payments[0].id===card;
}

// actor is the player taking the turn, never the skill holder.
export function guying(g:Board,actor:number,seq:number,card:number,choice:"give"|"return"){
  const owner=g.xc?.owner;
  if(owner===undefined || actor===owner || g.turn.seat!==actor || g.players[actor]?.life!=="alive" ||
     seq!==g.sequence || g.prompt || !Number.isSafeInteger(card) ||
     (choice!=="give" && choice!=="return"))return false;
  const s=active(g,owner),p=g.players[owner],current=g.players[actor];
  if(!s || s.turn===g.turn.number || p.withheld==="固营" || !lost(g,owner,card))return false;
  const pool=available(current),effect=g.scenario.cards[card].effect;
  if(choice==="give" && !pool.length)return false;
  if(choice==="return" && effect.kind==="equipment" && p.disabled?.includes(effect.slot))return false;
  g.xc={...s,turn:g.turn.number,debt:(s.debt??0)+1};
  announce(g,owner,2902,choice);
  if(choice==="give"){
    const id=pool[randomIndex(g,pool.length)];
    receive(g,p,id,detach(g,current,id));
  }else{
    remove(g.discardPile,card);
    receive(g,p,card,trash);
    if(effect.kind==="equipment")commit(g,{actor:owner,card,target:null},false);
  }
  return true;
}

// The trusted pilot pays from hand first. An interactive host may specify
// the exact distinct cards, validated atomically before the first discard.
export function prepare(g:Board,actor:number,seq:number,selection?:number[]){
  const s=active(g,actor),e=g.events.at(-1);
  if(!s?.debt || g.prompt || actor!==g.turn.seat || g.turn.phase!=="prepare" ||
     seq!==g.sequence || e?.type!=="phase" || e.seq!==seq || e.turn!==g.turn.number ||
     e.actor!==actor || e.phase!=="prepare")return false;
  const p=g.players[actor],pool=available(p),n=Math.min(pool.length,s.debt);
  const cards=selection??pool.slice(0,n);
  if(!Array.isArray(cards) || cards.length!==n || new Set(cards).size!==n ||
     cards.some(id=>!pool.includes(id)))return false;
  g.xc={...s,debt:0};
  announce(g,actor,2902,"debt");
  for(const card of cards){
    discard(g,card,detach(g,p,card));
    emit(g,{type:"discard",actor,card});
  }
  return true;
}
