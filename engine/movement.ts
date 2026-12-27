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

export function move(g: Game, id: number, src: number, dst: number, bottom = false) {
  g.transfers.push({id,src,dst,bottom});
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
