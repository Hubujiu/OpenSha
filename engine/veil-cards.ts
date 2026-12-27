import {catalog as standard} from "./generated.ts";
import type {Card,Scenario} from "./cards.ts";

export const dongId="identity-pilot-1-5-msgs-14304-classic";
export const veils=(["♥","♦"] as const).map((suit):Card=>({
  name:"瞒天过海",family:"锦囊",suit,rank:5,counterable:true,effect:{kind:"remove",obtain:true}
}));
export const catalog=[...standard,["瞒天过海",1,1,5,"",0,9],["瞒天过海",1,3,5,"",0,9]] as const;
export function checkVeils(s:Scenario){
  if(s.id!==dongId)return;
  if(s.cards.length!==164 || !veils.every((v,i)=>{
    const c=s.cards[162+i];
    return c?.name===v.name && c.family===v.family && c.suit===v.suit && c.rank===5 &&
      c.counterable && c.effect.kind==="remove" && c.effect.obtain && c.effect.distance===undefined;
  }))throw Error("Invalid derived cards");
}
