import {collectionPrograms} from "./installed.ts";
import type {Discount,Visit} from "./collections.ts";

const visits=new Map<string,Visit>(),discounts=new Map<string,Discount>(),active=new Map<string,Discount>();
for(const a of collectionPrograms){
  if(a.collection==="visit")visits.set(a.versionKey,a);
  else {discounts.set(a.versionKey,a);active.set(a.key,a);}
}
export const visitFor=(version?:string)=>visits.get(version??"");
export const discountFor=(version?:string)=>discounts.get(version??"");
export const discountKey=(key:string)=>active.get(key);
export const collectionById=(id:number)=>collectionPrograms.find(a=>a.id===id);
export const printedSkill=(a:Visit|Discount)=>({versionKey:a.versionKey,key:a.key,
  title:a.title,id:a.key.slice(a.versionKey.length+1)});
export function visitSeats(a:Visit,live:readonly number[],owner:number,first:number){
  const i=live.indexOf(first);
  if(i<0||!live.includes(owner))return [];
  const count=Math.ceil(live.length*a.seats[3]/a.seats[4]);
  return [...live.slice(i),...live.slice(0,i)].filter(seat=>seat!==owner).slice(0,count);
}
export const receiveSuit=(a:Visit,suit:number)=>a.take[1].includes(suit);
export const removeHeld=(cards:readonly number[],id:number)=>cards.filter(c=>c!==id);
export const countExits=(a:Discount,previous:number,n:number)=>Math.min(a.cost[2],previous+n);
export const discountPrice=(a:Discount,exits:number,owned:number)=>Math.min(owned,Math.max(0,a.cost[2]-exits));
export const distanceFlag=(a:Discount)=>a.key+"/range";
export const distanceScope=(a:Discount|undefined,flags:readonly string[],family:string)=>
  !!a&&flags.includes(distanceFlag(a))&&a.distance[3].some(x=>x===family);
export function absentFamily(a:Discount,families:readonly (string|undefined)[]){
  const offer=!a.offer[1].some(k=>families.includes(k));
  const range=!a.distance[1].some(k=>families.includes(k));
  return {offer,range,branch:a.cues[+offer+2*+range]};
}
