import type {Slot} from "../cards.ts";
import {stagedPrograms} from "./installed.ts";
import type {StagedProgram,Deferred,Equip,Extend} from "./staged.ts";

const deferred=new Map<string,Deferred>(),equip=new Map<string,Equip>(),extend=new Map<string,Extend>();
const byId=new Map<number,StagedProgram>();
for(const a of stagedPrograms){
  byId.set(a.id,a);
  if(a.flow==="deferred")deferred.set(a.versionKey,a);
  else if(a.flow==="equip")equip.set(a.versionKey,a);
  else extend.set(a.versionKey,a);
}
export const deferredFor=(v?:string)=>deferred.get(v??"");
export const equipFor=(v?:string)=>equip.get(v??"");
export const extendFor=(v?:string)=>extend.get(v??"");
export function stagedAt(id:number){
  const a=byId.get(id);
  if(!a)throw Error("Unregistered sequence");
  return a;
}

export const adjusted=(a:Deferred,rank:number)=>Math.min(a.rank[3],rank+a.rank[1]);
export const rewardRank=(a:Deferred,printed:number)=>Math.max(0,printed-a.win[3]);
export const dueAt=(shown:number,turn:number,due:number|undefined,opened:boolean)=>
  shown<turn&&due===turn&&!opened;
export const keepBlock=(blocked:boolean,before:number,after:number)=>blocked&&before===after;
export const vacancies=(a:Equip,taken:readonly string[],disabled:readonly string[]=[])=>a.slots.filter(k=>
  !taken.includes(k)&&!disabled.includes(k));
export const pendingAfter=(slots:readonly Slot[],k:Slot)=>slots.slice(slots.indexOf(k)+1);
export const contracted=(distance:number,paid:number)=>Math.max(1,distance-paid);
export const firstUse=(a:Extend,paid:number,started:boolean,family:string)=>
  paid>0&&!started&&a.first.some(k=>k===family);
export type Aim={seat:number;victim?:number};
export const encodeAim=(a:Aim)=>a.seat+16*((a.victim??-1)+1);
export function consumeAim(xs:readonly Aim[],choice:Aim){
  if(!xs.some(x=>x.seat===choice.seat&&x.victim===choice.victim))throw Error("Invalid primary or victim");
  return xs.filter(x=>x.seat!==choice.seat);
}
export const nextAim=(count:number,paid:number,left:number)=>count<paid&&left>0;
export const damageReward=(a:Extend,hit:number,settled:boolean)=>hit>0&&!settled?a.after[3]:0;
