import {suitPrograms} from "./installed.ts";
import type {Distinct,Payment} from "./suits.ts";

const distinct=new Map<string,Distinct>(),payment=new Map<string,Payment>();
for(const a of suitPrograms){
  if(a.suitRule==="distinct")distinct.set(a.versionKey,a);
  else payment.set(a.versionKey,a);
}
export const distinctFor=(version?:string)=>distinct.get(version??"");
export const paymentFor=(version?:string)=>payment.get(version??"");
export const suitById=(id:number)=>suitPrograms.find(a=>a.id===id);
export const paymentByKey=(key:string)=>suitPrograms.find((a):a is Payment=>a.suitRule==="payment"&&a.key===key);
export const suits=["♠","♥","♣","♦"] as const;
export const distinctSuits=(a:Distinct,xs:readonly number[])=>xs.length>=a.count[2]&&new Set(xs).size===xs.length;
export const benefits=(a:Distinct,hp:number,cap:number)=>a.options.flatMap(([op],i)=>op==="draw"||hp<cap?[i]:[]);
export const stopped=(a:Payment)=>a.key+"/stop";
export const pickedSeat=(a:Payment,target:number)=>"picked/"+a.key+"/"+target;
export const blockedSuit=(a:Payment,owner:number,suit:number)=>"suit/"+a.key+"/"+owner+"/"+suit;
export const unusedTarget=(a:Payment,flags:readonly string[],owner:number,target:number)=>
  (a.select[1]==="includingSelf"||target!==owner)&&(!flags.includes(a.key)||!flags.includes(pickedSeat(a,target)));
export const penalizeSuit=(a:Payment,suit:number)=>suit===a.when[1]?a.when[4]:0;
export const playableHand=(hand:readonly number[],plays:readonly number[])=>hand.filter(i=>plays.includes(i));
