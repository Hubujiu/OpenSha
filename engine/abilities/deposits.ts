import type { Game,Player } from "../model.ts";
import { detach,emit,remove } from "../zones.ts";
import { spendOnce } from "./filters.ts";
import { attached,move,receive,table } from "../movement.ts";

/** Preserve the exact prefix of the physical transfer ledger at which
 * the three-card prerequisite was used. Cards may move again afterwards. */
export function threshold(g:Game,p:Player,skill:"凿险"|"鸿举") {
  if((p.fields?.length??0)<3 || g.thresholds?.[p.seat]!=null)throw Error("Missing attachment threshold");
  (g.thresholds??={})[p.seat]=g.transfers.length;
  spendOnce(p,skill);
  g.stack.push({kind:"loseMaxHp",target:p.seat,amount:1});
}

/** A face-up card is in one expansion slot, never in the hand or
 * a mount's private storage. Both endpoints go through the table. */
export function deposit(g:Game,owner:Player,holder:Player,id:number,first=true){
  move(g,id,detach(g,owner,id,first),table);
  move(g,id,table,attached(holder.seat));
  holder.fields=[...holder.fields??[],id];
  emit(g,{type:"reveal",actor:holder.seat,card:id});
}

export function releaseCard(g:Game,holder:Player,id:number){
  if(!holder.fields?.includes(id))throw Error("Missing attached card");
  move(g,id,detach(g,holder,id),table);
  g.resolving.push(id);
}

export function reclaim(g:Game,holder:Player,id:number){
  releaseCard(g,holder,id);
  remove(g.resolving,id);
  receive(g,holder,id,table);
}

/** Do the exchange only after the complete matching has been selected.
 * An item received in this exchange cannot be offered back as a cost. */
export function swapDeposits(g:Game,p:Player,given:readonly number[],taken:readonly number[]) {
  const both=[...given,...taken];
  if(given.length!==taken.length || both.length!==new Set(both).size ||
    given.some(id=>!p.hand.includes(id)) || taken.some(id=>!p.fields?.includes(id)))
    throw Error("Invalid deposit exchange");
  for(const id of given)deposit(g,p,p,id,id===given[0]);
  for(const id of taken)reclaim(g,p,id);
}
