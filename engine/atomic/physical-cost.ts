import {catalog} from "../generated.ts";
import {hand,gear,stored,trash} from "../movement.ts";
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
