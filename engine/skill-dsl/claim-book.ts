import {claimPrograms} from "./installed.ts";
import type {Contrast,Reclaim,Redirect} from "./claims.ts";

const reclaim=new Map<string,Reclaim>(),contrast=new Map<string,Contrast>(),redirect=new Map<string,Redirect>();
for(const a of claimPrograms){
  if(a.claimKind==="reclaim")reclaim.set(a.versionKey,a);
  else if(a.claimKind==="contrast")contrast.set(a.versionKey,a);
  else redirect.set(a.versionKey,a);
}
export const reclaimFor=(v?:string)=>reclaim.get(v??"");
export const contrastFor=(v?:string)=>contrast.get(v??"");
export const redirectFor=(v?:string)=>redirect.get(v??"");
export const claimFor=(v?:string)=>reclaimFor(v)||redirectFor(v);
export const claimById=(id:number)=>claimPrograms.find(a=>a.id===id);
export const openingCounts=(a:Reclaim)=>Array.from({length:a.meter[1]+1},(_,i)=>i);
export const drawInterval=(n:number,held:number)=>n>0?Array.from({length:n},(_,i)=>i+1):held?[0]:[];
export const debitMeter=(a:Reclaim,n:number)=>n>=a.debit[1]?n-a.debit[1]:undefined;
export const creditMeter=(a:Contrast,n:number)=>n+a.credit[1]<=a.meter[1]?n+a.credit[1]:undefined;
export const resolvingCards=(issued:readonly number[],active:readonly number[])=>issued.filter(k=>active.includes(k));
export const claimSuits=["♠","♥","♣","♦"] as const;
export const suitBits=(mask:number)=>[0,1,2,3].filter(i=>mask&(1<<i));
export const presentSuits=(hand:readonly number[])=>[0,1,2,3].filter(i=>hand.includes(i));
export function priceSuits(a:Contrast,meter:number,hand:readonly number[]){
  const required=a.pay[2]-meter;
  return Array.from({length:15},(_,i)=>i+1).filter(n=>{
    const group=suitBits(n);
    return group.length===required&&group.every(s=>hand.includes(s));
  });
}
export const paymentCards=(hand:readonly number[],suits:readonly number[],mask:number)=>
  hand.filter((_,i)=>mask&(1<<suits[i]));
export const comparePaid=(a:Contrast,own:number,other:number)=>other<own?a.when[2]:0;
export const roundOpen=(previous:number,round:number)=>round>0&&previous<round;
export const factionDelegate=(a:Redirect,owner:number,seats:readonly number[],factions:readonly string[])=>
  seats.filter(i=>i!==owner&&factions[i]===a.select[3]);
