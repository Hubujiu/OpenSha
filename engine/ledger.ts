import type { Game } from "./model.ts";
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

/** Lab-only transfers are verified separately from the ordinary kernel. */
export function checkTransfers(before:Game,next:Game){
  const from=locations(before), after=locations(next);
  const n=next.players.length;
  const cheng=next.scenario.id==="contest-pairs-2026-s12-h3-cheng";
  const address=(z:number)=>natural(z) && (z<3+4*n || (z>=43 && z<attached(n) &&
    (next.scenario.training || cheng && next.players[z-43].general?.versionKey==="msgs-3998-classic")));
  for(const m of next.transfers) {
    const q=before.prompt,step=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
    const harvest=step?.kind==="h5c" && step.stage==="spend" && q?.kind==="pick" && q.title==="屯田 · 选择角色" &&
      before.scenario.id==="contest-pairs-2026-s12-h3-msgs-16130-classic" && before.turn.seat===q.actor &&
      before.players[q.actor].general?.versionKey==="msgs-16130-classic" && next.turn.flags.includes("msgs-16130-classic/sk-16132") &&
      m.src===trash && zone(m.dst)===3 && before.discardPile.includes(m.id) && !m.bottom &&
      (before.scenario.cards[m.id].suit==="♥" && !next.drawPile.some(i=>next.scenario.cards[i].suit==="♥") ||
      m.dst===hand(q.actor) && ["无中生有","无懈可击","五谷丰登"].some((name,i)=>step.n>=3+i*2 && before.scenario.cards[m.id].name===name));
    const attachment=cheng && (m.src===table && m.dst>=43 || m.src>=43 && (m.dst===trash || m.dst===table));
    insist(natural(m.id) && from[m.id]===m.src && m.src!==m.dst && address(m.src) && address(m.dst) &&
      (harvest || rule("path",zone(m.src),zone(m.dst)) || ((next.scenario.training || attachment) && rule("attachmentPath",zone(m.src),zone(m.dst)))),"transfer");
    from[m.id]=m.dst;
  }
  insist(from.every((z,id)=>z===after[id]),"unrecorded transfer");
}
