import {owned as available} from "./jobs.ts";
import {discard,gear,hand,processCard,receive,table,trash} from "../movement.ts";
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

// Receipt survives intervening choices (for example a counter chain).
// Only a single payment by the skill owner is eligible.
export function track(g:Board,actor:number,ids:number[]){
  if(g.xc?.owner!==actor || actor===g.turn.seat || ids.length!==1)return;
  const m=g.transfers.at(-1),id=ids[0];
  if(m?.id===id && m.dst===table && (m.src===hand(actor) || m.src===gear(actor)))
    g.xc.paid={...g.xc.paid,[id]:g.turn.number};
}

// Suspend settlement while the current player chooses. The table holds
// the exact physical card until the decision, so no arbitrary discard
// retrieval or synthetic deck shuffle is needed.
export const decision="固营 · 选择补偿";
export function hold(g:Board,card:number,src=table){
  const i=g.xc?.owner;
  if(i===undefined || i===g.turn.seat || g.prompt || g.players[g.turn.seat]?.life!=="alive")return false;
  const s=active(g,i),e=g.events.at(-1);
  if(!s || s.pending || s.turn===g.turn.number || g.players[i].withheld==="固营")return false;
  if(src===table){
    if(!g.resolving.includes(card) || s.paid?.[card]!==g.turn.number)return false;
  }else if((src!==hand(i) && src!==gear(i)) || !e || e.turn!==g.turn.number ||
      e.seq!==g.sequence || !("card" in e) || e.card!==card ||
      !(e.type==="discard" && e.actor===i || e.type==="take" && !e.obtain && e.target===i))return false;
  const options=[];
  if(available(g.players[g.turn.seat]).length)options.push({label:"随机交一张牌",steps:[],branch:"give"});
  const effect=g.scenario.cards[card].effect;
  if(effect.kind!=="equipment" || !g.players[i].disabled?.includes(effect.slot))
    options.push({label:"归还原牌",steps:[],branch:"return"});
  if(!options.length)return false;
  if(src!==table)processCard(g,card,src);
  s.pending={card,turn:g.turn.number,seq:g.sequence,revision:g.revision};
  g.prompt={kind:"pick",actor:g.turn.seat,title:decision,options};
  return true;
}

// actor is the player taking the turn, never the skill holder.
export function guying(g:Board,actor:number,seq:number,card:number,choice:"give"|"return"){
  const owner=g.xc?.owner;
  if(owner===undefined || actor===owner || g.turn.seat!==actor || g.players[actor]?.life!=="alive" ||
     seq!==g.sequence || g.prompt || !Number.isSafeInteger(card) ||
     (choice!=="give" && choice!=="return"))return false;
  const s=active(g,owner),p=g.players[owner],current=g.players[actor];
  if(!s || s.turn===g.turn.number || p.withheld==="固营")return false;
  const held=s.pending;
  if(held ? held.card!==card || held.seq!==seq || held.turn!==g.turn.number ||
     held.revision+1!==g.revision || !g.resolving.includes(card) : !lost(g,owner,card))return false;
  const pool=available(current),effect=g.scenario.cards[card].effect;
  if(choice==="give" && !pool.length)return false;
  if(choice==="return" && effect.kind==="equipment" && p.disabled?.includes(effect.slot))return false;
  g.xc={...s,turn:g.turn.number,debt:(s.debt??0)+1};
  if(held){
    delete g.xc.pending;
    remove(g.resolving,card);
    if(choice==="give")discard(g,card,table);
  }
  announce(g,owner,2902,choice);
  if(choice==="give"){
    const id=pool[randomIndex(g,pool.length)];
    receive(g,p,id,detach(g,current,id));
  }else{
    if(!held)remove(g.discardPile,card);
    receive(g,p,card,held?table:trash);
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
