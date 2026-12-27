import type {Seat} from "../cards.ts";
import type {Game} from "../model.ts";

/** Physical cards, not a claimed count or display caption, witness the
 * predicate. Prefix offsets locate the payment even after a reshuffle. */
export type Pattern={
  skill:"龙魂"|"涉猎"|"攻心"|"业炎"|"魄袭";actor:Seat;target:Seat;
  start:number;cards:readonly number[];picked:readonly number[];face:string;bonus:number;
};

export function witness(g:Game,data:Omit<Pattern,"start">) {
  (g.patterns??=[]).push({...data,start:g.transfers.length});
}
