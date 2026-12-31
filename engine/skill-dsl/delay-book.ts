import {delayPrograms} from "./installed.ts";
import type {Clear,Reuse} from "./delays.ts";

const reuses=new Map<string,Reuse>(),clears=new Map<string,Clear>();
for(const a of delayPrograms){
  if(a.delayRule==="reuse")reuses.set(a.versionKey,a);
  else clears.set(a.versionKey,a);
}
export const reuseFor=(version?:string)=>reuses.get(version??"");
export const clearFor=(version?:string)=>clears.get(version??"");
export const delayById=(id:number)=>delayPrograms.find(a=>a.id===id);
export const discardOrigin=(a:Reuse,owner:number,source:number,group:number,suit:number,discarded:boolean)=>
  owner===source&&discarded&&group===(a.watch[1]==="basic"?0:1)&&suit%2===(a.watch[2]==="black"?0:1);
export const delayKind=(a:Reuse)=>Number(a.play[1]==="兵粮寸断");
export const availableDelay=(a:Reuse,owner:number,target:number,kinds:readonly number[])=>
  owner!==target&&!kinds.includes(delayKind(a));
export const ticketMark=(a:Reuse,actor:number,id:number)=>"reuse/"+a.id+"/"+actor+"/"+id;
export const issuedMark=(a:Reuse,seq:number)=>"discarded/"+a.id+"/"+seq;
export const startMark=(a:Clear,actor:number)=>"clear/"+a.id+"/"+actor;
export const finishMark=(a:Clear,actor:number)=>"cleared/"+a.id+"/"+actor;
export const judgeOpening=(a:Clear,owner:number,target:number,flags:readonly string[],phase:number,skipped:boolean)=>
  phase===1&&!skipped&&owner!==target&&!flags.includes(startMark(a,owner));
export const rewardMiss=(a:Clear,hits:number)=>hits===0?a.after[2]:0;
