import type { Game } from "./model.ts";
import { hand,gear,delay,stored,deck,trash,table } from "./movement.ts";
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

const zone=(z:number)=>z<3?z:3+(z-3)%4;

/** Direct recovery from discard is confined to the trial rules. The
 * checker represents that composite path as trash -> stock -> hand. */
export function checkTransfers(before:Game,next:Game){
  const from=locations(before), after=locations(next);
  for(const m of next.transfers) {
    insist(natural(m.id) && from[m.id]===m.src && m.src!==m.dst && natural(m.dst) && m.dst<3+4*next.players.length &&
      (rule("path",zone(m.src),zone(m.dst)) || (next.scenario.training && m.src===trash && zone(m.dst)===3)),"transfer");
    from[m.id]=m.dst;
  }
  insist(from.every((z,id)=>z===after[id]),"unrecorded transfer");
}
