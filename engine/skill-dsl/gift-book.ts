import {giftPrograms} from "./installed.ts";
import type {GiftAction,GiftRequest,GiftStart,GiftClose} from "./gifts.ts";

const entries=new Map(giftPrograms.map(a=>[a.id,a]));
const actions=new Map<string,GiftAction>(),keys=new Map<string,GiftAction>();
const phases=new Map<string,GiftRequest>(),starts=new Map<string,GiftStart>(),closing=new Map<string,GiftClose>();
for(const a of giftPrograms){
  switch(a.trigger){
    case "activate":actions.set(a.versionKey,a);keys.set(a.key,a);break;
    case "phase":phases.set(a.phase+"/"+a.versionKey,a);break;
    case "deal":starts.set(a.versionKey,a);break;
    case "close":closing.set(a.versionKey,a);break;
  }
}
export const giftFor=(version?:string)=>actions.get(version??"");
export const giftKey=(key:string)=>keys.get(key);
export const giftStart=(version?:string)=>starts.get(version??"");
export const giftLimit=(version?:string)=>giftStart(version)?.body.some(op=>op[0]==="handLimit")??false;
export const giftClose=(version?:string)=>closing.get(version??"");
export const giftPhase=(phase:string,version?:string)=>phases.get(phase+"/"+version);
export function giftById(id:number){
  const a=entries.get(id);
  if(!a)throw Error("Unknown gift program");
  return a;
}
export const giftFlag=(a:GiftAction,target:number)=>a.limit[0]==="phase"?a.key:a.limit[1]+target;
export const trackedGift=(flag:string)=>giftPrograms.some(a=>a.trigger==="activate"&&
  (a.limit[0]==="phase"?a.key===flag:flag.startsWith(a.limit[1])));
export const normalized=(name:string)=>name==="火杀"||name==="雷杀"?"杀":name;
export function absentNames(names:readonly string[],held:readonly string[]){
  const blocked=new Set(held.map(normalized));
  return names.map(name=>!blocked.has(normalized(name)));
}
export const refillCount=(names:readonly string[],left:number)=>Math.max(0,new Set(names.map(normalized)).size-left);
export const exactGift=(count:"hpOrAvailable"|number,hp:number,size:number)=>
  count==="hpOrAvailable"?Math.min(Math.max(0,hp),size):count<=size?count:0;

// Each bit is an attainable rank sum. The compiler bounds the requested
// sum at 30, so a signed 32-bit shift cannot drop a usable low-order bit.
export function hasSum(ranks:readonly number[],n:number){
  if(n<0||n>30||!Number.isInteger(n))return false;
  let bits=1;
  for(const rank of ranks)bits|=bits<<rank;
  return !!(bits&(1<<n));
}
export function payRanks(ranks:readonly number[],left:number){
  return ranks.map((rank,i)=>hasSum(ranks.filter((_,j)=>i!==j),left-rank));
}
export function useCredit(departed:boolean,toTable:boolean,play:boolean,physical:boolean,stillHeld:boolean){
  return departed?toTable&&play&&physical?"reward":"forget":stillHeld?"keep":"forget";
}

export function discardRequest(version:string|undefined,count:number){
  const a=giftPhase("discard",version);
  return a?.before[0]==="reveal"&&count>=a.minimum;
}

// Seat selection, up to n payments and n extra discards, plus one
// authenticated loss decision before the discard countdown resumes.
export const entryBound=(n:number)=>2+n+n;
export const paymentBound=(n:number,paid:number)=>1+n+Math.max(0,n-paid);
