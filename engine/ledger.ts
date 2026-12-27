import {receiptCards} from "./abilities/loyalty-window.ts";
import type { Action,Game } from "./model.ts";
import { attached,hand,gear,delay,stored,deck,trash,table } from "./movement.ts";
import { rule } from "./vm.ts";

function insist(ok:unknown,reason:string):asserts ok{
  if(!ok)throw Error("Card ledger rejected "+reason);
}
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;

/** A card has one physical owner. Public market entries are aliases. */
export function locations(g:Game) {
  const slots=new Uint8Array(g.scenario.cards.length).fill(255);
  const put=(id:number,z:number)=>{
    insist(natural(id) && slots[id]===255,"duplicate or unknown card "+id);
    slots[id]=z;
  };
  for(const id of g.drawPile) put(id,deck);
  for(const id of g.discardPile) put(id,trash);
  for(const id of g.resolving) put(id,table);
  for(const p of g.players) {
    for(const id of p.hand) put(id,hand(p.seat));
    for(const id of p.fields??[]) put(id,attached(p.seat));
    for(const id of p.storage) put(id,stored(p.seat));
    for(const {card} of p.delays) put(card,delay(p.seat));
    for(const [slot,id] of Object.entries(p.equipment)) {
      put(id,gear(p.seat));
      const e=g.scenario.cards[id].effect;
      insist(e.kind==="equipment" && e.slot===slot,"equipment slot");
    }
  }
  insist(!slots.includes(255),"missing card");
  insist(g.market.every(id=>slots[id]===table) && new Set(g.market).size===g.market.length,"market");
  return slots;
}

const zone=(z:number)=>z<3?z:z>=43?7:3+(z-3)%4;

/** Extend the order check for lab draws and discard recovery.
 * During a shuffle the whole waste pile must be exhausted first. */
export function checkPiles(g:Game,t:Game){
  const stock=g.drawPile.slice(),waste=g.discardPile.slice();
  let sweep=false;
  for(const {src,dst,id,bottom} of t.transfers){
    insist(!bottom || src===deck || src===table && dst===deck,"unexpected bottom");
    if(src===trash && dst===deck){
      const index=waste.indexOf(id);
      insist((sweep || !stock.length) && index>=0,"reshuffle");
      waste.splice(index,1);
      stock.push(id);
      sweep=!!waste.length;
      continue;
    }
    insist(!sweep,"partial reshuffle");
    if(src===deck)insist((bottom?stock.shift():stock.pop())===id,"wrong draw");
    else if(src===trash){
      const index=waste.indexOf(id);
      insist(zone(dst)===3 && index>=0,"discard recovery");
      waste.splice(index,1);
    }else if(dst===deck){
      insist(src===table,"return without reveal");
      if(bottom)stock.unshift(id);
      else stock.push(id);
    }else if(dst===trash)waste.push(id);
  }
  const same=(xs:number[],ys:number[])=>xs.length===ys.length && xs.every((x,i)=>x===ys[i]);
  insist(!sweep && same(stock,t.drawPile) && same(waste,t.discardPile),"pile order");
}

// Only the selected Zhongchun discard may return to the current seat.
// The ordinary path VM and the lab attachment rules stay unchanged.
function returnedCard(g:Game,t:Game,a?:Action){
  const s=g.guo,q=g.prompt;
  if(!s || g.scenario.contest!=="pairs" || g.scenario.ranked?.versionKey!=="msgs-17464-classic" ||
    g.players[s.actor]?.general!==g.scenario.ranked || g.turn.phase!=="end" || s.endId>=g.turn.number ||
    s.discards.turn!==g.turn.number || q?.kind!=="pick" || q.actor!==s.actor ||
    a?.type!=="choose" || a.actor!==s.actor || a.at!==g.revision || t.transfers.length!==1)return;
  const step=q.options[a.index]?.steps[0];
  if(step?.kind!=="guo" || step.stage!=="return" || step.card===null)return;
  const id=step.card,w=t.guo?.use;
  if(s.discards.cards.includes(id) && g.discardPile.includes(id) && w?.card===id &&
     w.actor===g.turn.seat && w.turn===g.turn.number)return id;
}

// A loyalty claim consumes the entire response receipt in order. The
// recipient comes from the sealed ballot, never from the proposed moves.
function loyaltyClaims(g:Game,t:Game,a?:Action){
  const q=g.prompt,owner=g.turn.seat,w=g.loyalty?.window;
  if(g.scenario.contest!=="pairs" || g.scenario.ranked?.versionKey!=="msgs-2973-classic" ||
    g.players[owner].general!==g.scenario.ranked || g.players[owner].life!=="alive" ||
    w?.actor!==owner || w.turn!==g.turn.number || w.versionKey!==g.scenario.ranked.versionKey ||
    g.turn.phase!=="play" || q?.kind!=="pick" || q.actor!==owner ||
    a?.type!=="choose" || a.actor!==owner || a.at!==g.revision)return;
  const step=q.options[a.index]?.steps[0];
  if(step?.kind!=="loyalty")return;
  const {slash,dodges,aims}=receiptCards(g);
  if(!step.choice || step.choice.kind==="pass" || step.choice.kind==="take" && step.choice.giveTo===undefined)
    insist(!t.transfers.some(m=>m.src===table && slash.includes(m.id) && zone(m.dst)===3),"unselected loyalty gift");
  if(!step.choice)return;
  if(step.choice.kind==="keep"){
    insist(!dodges.length && slash.length>0 && slash.every((id,i)=>{
      const m=t.transfers[i];
      return m?.id===id && !m.bottom && m.src===table && m.dst===hand(owner);
    }),"loyalty slash");
    return;
  }
  const c=step.choice,to=c.kind==="pass"?c.to:c.giveTo;
  if(to!==undefined && (to===owner || aims.includes(to) || g.players[to]?.life!=="alive"))return;
  const ids=c.kind==="take" && to!==undefined?[...dodges,...slash]:dodges;
  const dst=hand(c.kind==="pass"?c.to:owner);
  insist(dodges.length>0 && ids.every((id,i)=>{
    const m=t.transfers[i],gift=i>=dodges.length;
    return m?.id===id && !m.bottom && m.src===(gift?table:trash) && m.dst===(gift?hand(to!):dst);
  }),"loyalty payment");
  return dodges.length;
}

export function checkTransfers(before:Game,next:Game,action?:Action){
  const from=locations(before), after=locations(next);
  const n=next.players.length;
  const trap=(z:number)=>z>=43 && before.scenario.contest==="pairs" &&
    ["msgs-3998-classic","msgs-3990-classic","msgs-263-classic"].includes(before.scenario.ranked?.versionKey??"") &&
    before.players[z-43]?.general===before.scenario.ranked && before.players[z-43].life!=="dead";
  const address=(z:number)=>natural(z) && (z<3+4*n || (next.scenario.training && z>=43 && z<attached(n)) || trap(z));
  const duBounty=(g:Game,z:number,id:number)=>{
    const b=g.duReward;
    return before.scenario.contest==="pairs" && before.scenario.ranked?.versionKey==="msgs-3776-classic" &&
      !!b && z===attached(b.holder) && b.owner!==b.holder && g.players[b.owner]?.general===g.scenario.ranked &&
      b.cards.includes(id) && g.scenario.cards[id]?.suit==="♥";
  };
  const returned=returnedCard(before,next,action);
  const claimed=loyaltyClaims(before,next,action)??0;
  for(const [i,m] of next.transfers.entries()) {
    const shefu=!m.bottom && (m.src===table && trap(m.dst) || trap(m.src) && m.dst===trash);
    const duSource=duBounty(before,m.src,m.id),duDest=duBounty(next,m.dst,m.id);
    const duMove=!m.bottom && ((m.src===table&&duDest) ||
      (duSource&&(m.dst===table || m.dst===trash&&next.players[m.src-43]?.life==="dead")));
    const recovery=m.id===returned && m.src===trash && m.dst===hand(before.turn.seat) && !m.bottom;
    insist(natural(m.id) && from[m.id]===m.src && m.src!==m.dst && (address(m.src)||duSource) && (address(m.dst)||duDest) &&
      (i<claimed || recovery || rule("path",zone(m.src),zone(m.dst)) || ((next.scenario.training || shefu || duMove) && rule("attachmentPath",zone(m.src),zone(m.dst)))),"transfer");
    from[m.id]=m.dst;
  }
  insist(from.every((z,id)=>z===after[id]),"unrecorded transfer");
}
