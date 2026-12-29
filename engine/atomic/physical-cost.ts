import {catalog} from "../generated.ts";
import {deck,hand,gear,stored,trash} from "../movement.ts";
import type {Frame} from "../kernel.ts";

// A hand payment moves only the selected card. Removing an installed
// treasure first empties its private storage, in order, into the discard.
function detachRoute(p:Frame["people"][number],seat:number,id:number,dst:number){
  const held=p.hand.includes(id);
  if(!held&&!p.equipment.includes(id))return [];
  const cargo=!held&&catalog[id]?.[4]==="treasure"?p.storage:[];
  return [...cargo.map(card=>({id:card,src:stored(seat),dst:trash,bottom:false})),
    {id,src:held?hand(seat):gear(seat),dst,bottom:false}];
}

export function discardRoute(p:Frame["people"][number],seat:number,id:number){
  return detachRoute(p,seat,id,trash);
}

// An acquisition and a gift both deliver the selected item to a hand.
// Storage is never gained by the recipient, nor can it pay for the item.
export function routed(s:Frame,t:Frame,giver:number,target:number,ids:readonly number[]){
  const p=s.people[giver];
  if(!p||!s.people[target]||new Set(ids).size!==ids.length)return -1;
  const moves=[];
  for(const id of ids){
    const route=detachRoute(p,giver,id,hand(target));
    if(!route.length)return -1;
    moves.push(...route);
  }
  return paidPrefix(t,moves)?moves.length:-1;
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
