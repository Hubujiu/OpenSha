import { enqueueEffects } from "./atomic/stack.ts";
import {applyFlag} from "./atomic/apply.ts";
import {atom} from "./atomic/commands.ts";
import {removeOffer} from "./atomic/delay-ledger.ts";
import {watchBookmark} from "./atomic/staged.ts";
import {countExits} from "./atomic/progress.ts";
import {watchPossession} from "./atomic/reserves.ts";
import {countExits as countEquipment,discountFor,removeHeld} from "./skill-dsl/collection-book.ts";
import { has } from "./abilities/loadout.ts";
import { dispatch } from "./triggers.ts";
import type { Game, Player } from "./model.ts";

// Stable location codes from OpenSha.Routing. The ledger is private and
// lasts only for the current proposed revision.
export const deck = 0, trash = 1, table = 2;
export const hand = (seat: number) => 3 + 4*seat;
export const gear = (seat: number) => 4 + 4*seat;
export const delay = (seat: number) => 5 + 4*seat;
export const stored = (seat: number) => 6 + 4*seat;
// Seat 9 ends at slot 42. Keep public attachments separate from storage.
export const attached = (seat: number) => 43+seat;
export type Transfer = {id: number; src: number; dst: number; bottom:boolean};

// Both attached cards and a treasure's cargo are outside normal play.
// Moving an intact treasure between seats does not cross this boundary.
const outside=(zone:number)=>zone>=43 || (zone>=6 && (zone-6)%4===0);
export function move(g: Game, id: number, src: number, dst: number, bottom = false) {
  // A claim on a discarded card expires as soon as it leaves the pile.
  if(src===trash&&dst!==trash&&g.discardOffers?.length)removeOffer(g,id);
  if(src===trash && g.useRecord)for(const r of g.useRecord.pending){
    if(r.responses.some(d=>(d.dodge.materials??[d.dodge.card]).includes(id)))r.invalid.push(id);
  }
  if(g.bookmark)watchBookmark(g,id,src,dst);
  if(src===table && g.veil?.card===id)delete g.veil;
  if(g.rewards)countExits(g,src,dst);
  watchPossession(g,id,src,dst);
  g.transfers.push({id,src,dst,bottom});
  if(src===table&&g.recordJournal?.equipment?.some(x=>x.card===id))
    g.recordJournal.equipment=g.recordJournal.equipment.filter(x=>x.card!==id);
  if(src!==dst&&src>=3&&(src-3)%4===0){
    const p=g.players[(src-3)/4];
    if(p?.heldExempt?.includes(id))p.heldExempt=removeHeld(p.heldExempt,id);
  }
  if(src!==dst&&src>=4&&(src-4)%4===0){
    const p=g.players[(src-4)/4];
    const a=discountFor(p?.general?.versionKey);
    if(a&&p)p.equipmentExits=countEquipment(a,p.equipmentExits??0,1);
    // The storage limit ends on the actual equipment exit, including an
    // intact transfer. Cargo movements never have an equipment source.
    if(g.scenario.identity?.reviewed && src===gear(g.turn.seat)){
      const card=g.scenario.cards[id];
      if(card.effect.kind==="equipment" && card.effect.slot==="treasure")
        g.turn.flags=g.turn.flags.filter(key=>key!==card.name);
    }
  }
  if(g.scenario.training && g.turn.number && g.result===null && outside(src)!==outside(dst)){
    const out=outside(dst);
    for(const p of g.players)if(p.life==="alive" && has(p,"良姻")){
      const key="良姻-"+p.seat+(out?"出":"入");
      if(g.turn.flags.includes(key))continue;
      applyFlag(g,atom.flag(key));
      enqueueEffects(g,{kind:"strings",actor:p.seat,name:"良姻",out});
    }
  }
}

export function discard(g: Game, id: number, src: number) {
  move(g,id,src,trash);
  g.discardPile.push(id);
}

export function receive(g: Game, p: Player, id: number, src: number, notify=true,bottom=false) {
  move(g,id,src,hand(p.seat),bottom);
  p.hand.push(id);
  if(notify && g.turn.number)dispatch(g,{point:"获得牌后",actor:p.seat,amount:1});
}

export function processCard(g: Game, id: number, src: number, bottom=false) {
  move(g,id,src,table,bottom);
  g.resolving.push(id);
}
