import {sequencePrograms} from "./installed.ts";
import type {Intervention,Repeat} from "./sequences.ts";

const rounds=new Map<string,Intervention>(),ordered=new Map<string,Repeat>();
for(const a of sequencePrograms){
  if(a.sequence==="intervention")rounds.set(a.versionKey,a);
  else ordered.set(a.versionKey,a);
}
export const interventionFor=(v?:string)=>rounds.get(v??"");
export const repeatFor=(v?:string)=>ordered.get(v??"");
export const sequenceById=(id:number)=>sequencePrograms.find(a=>a.id===id);
export const helpers=(live:readonly number[],owner:number,patient:number)=>live.filter(i=>i!==owner&&i!==patient);
export const roundAvailable=(round:number,seq:number,spent?:number,declined?:number)=>round!==spent&&seq!==declined;
export const completeSuits=(required:number,suits:readonly (number|string)[])=>
  suits.length===required&&new Set(suits).size===required;
export const canRescue=(complete:boolean,dying:boolean,permitted:boolean,playable:boolean)=>
  complete&&dying&&permitted&&playable;
export const paymentSize=(a:Intervention,eligible:number)=>Math.min(a.price[3],eligible);
export function remember(a:Repeat,prior:readonly string[],name:string,family:string){
  return prior.length<a.cues.length&&a.record[2].some(k=>k===family)?[...prior,name]:prior;
}
export function atPosition(a:Repeat,prior:readonly string[],pos:number){
  return Number.isSafeInteger(pos)&&pos>=0&&pos<a.cues.length&&prior.length<=a.cues.length?prior[pos]:undefined;
}
export const resumes=(expected:number|undefined,depth:number)=>expected===undefined||expected===depth;
