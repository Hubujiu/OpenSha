import {stockPrograms} from "./installed.ts";
import type {Exchange,Gather} from "./stocks.ts";
import {limitMark} from "./stocks.ts";
const exchanges=new Map<string,Exchange>(),gathers=new Map<string,Gather>();
for(const a of stockPrograms){
  if(a.stockRule==="exchange")exchanges.set(a.versionKey,a);
  else gathers.set(a.versionKey,a);
}
export const exchangeFor=(v?:string)=>exchanges.get(v??"");
export const gatherFor=(v?:string)=>gathers.get(v??"");
export const searchByKey=(key:string)=>stockPrograms.find(a=>a.key===key);
export const stockById=(id:number)=>stockPrograms.find(a=>a.id===id);
export const watchesStock=(v?:string)=>!!(exchangeFor(v)||gatherFor(v));
export function stockLimit(v:string|undefined,flags:readonly string[]){
  const a=exchangeFor(v);
  return a?flags.filter(f=>f===limitMark(a)).length:0;
}
export function stockSpent(v:string|undefined,spent?:readonly string[]){
  const a=exchangeFor(v);
  return a&&spent?.includes(a.key)?[a.key]:[];
}
