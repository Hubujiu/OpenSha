import {catalog} from "../generated.ts";
import {deck,hand,gear,stored,trash} from "../movement.ts";
import type {Frame} from "../kernel.ts";

// A hand payment moves only the selected card. Removing an installed
// treasure first empties its private storage, in order, into the discard.
export function discardRoute(p:Frame["people"][number],seat:number,id:number){
  const held=p.hand.includes(id);
  if(!held&&!p.equipment.includes(id))return [];
  const cargo=!held&&catalog[id]?.[4]==="treasure"?p.storage:[];
  return [...cargo.map(card=>({id:card,src:stored(seat),dst:trash,bottom:false})),
    {id,src:held?hand(seat):gear(seat),dst:trash,bottom:false}];
}

export function paidPrefix(t:Frame,route:ReturnType<typeof discardRoute>){
  return !!route.length&&route.every((m,i)=>{
    const n=t.transfers[i];
    return n?.src===m.src&&n.dst===m.dst&&n.id===m.id&&n.bottom===m.bottom;
  });
}

// Refill moves do not count as draws. Ignore only those, and verify the
// ordered delivery immediately following the authenticated charge.
export function orderedDraws(t:Frame,owners:readonly number[],skip=0){
  const moves=t.transfers.slice(skip).filter(m=>m.src!==trash||m.dst!==deck);
  return owners.every((owner,i)=>moves[i]?.src===deck&&moves[i].dst===hand(owner)&&!moves[i].bottom);
}
