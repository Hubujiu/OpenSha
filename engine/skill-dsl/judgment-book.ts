import {judgmentPrograms} from "./installed.ts";
import type {PaidJudgment,Orientation} from "./judgments.ts";

const trials=new Map<string,PaidJudgment>(),listeners=new Map<string,Orientation>();
for(const a of judgmentPrograms){
  if(a.judgmentRule==="paid")trials.set(a.versionKey,a);
  else listeners.set(a.versionKey,a);
}
export const trialFor=(version?:string)=>trials.get(version??"");
export const orientationFor=(version?:string)=>listeners.get(version??"");
export const trialAction=(name:string)=>judgmentPrograms.find((a):a is PaidJudgment=>a.judgmentRule==="paid"&&a.key===name);
export const judgmentById=(id:number)=>judgmentPrograms.find(a=>a.id===id);
export const familyMark=(a:PaidJudgment,family:string)=>a.key+"/"+(family==="延时"?"锦囊":family);
export const familyOf=(id:number)=>["基本","锦囊","锦囊","装备"][id];
export const unusedFamily=(a:PaidJudgment,flags:readonly string[],family:string)=>!flags.includes(familyMark(a,family));
export const excludeSeat=(a:PaidJudgment,seat:number)=>a.key+"/done/"+seat;
export const pendingSeat=(a:PaidJudgment,seat:number)=>a.key+"/judge/"+seat;
export const woundedSeat=(a:PaidJudgment,flags:readonly string[],owner:number,i:number,hp:number,cap:number)=>
  (a.choose[1]==="includingSelf"||i!==owner)&&hp<cap&&!flags.includes(excludeSeat(a,i));
export const finalColor=(a:PaidJudgment,black:boolean)=>black===(a.reward[0]==="black");
export const drawJudgment=(a:PaidJudgment,hp:number,cap:number)=>a.reward[2]==="lostHP"?Math.max(0,cap-hp):a.reward[2];
export const orientationEvent=(a:Orientation,kind:string,active:boolean)=>a.listen.find(([k,s])=>
  kind===k&&(s==="either"||active===(s==="on")))?.[2];
export const statusMark=(a:Orientation,seq:number)=>a.key+"/"+seq;
export const isTrialFlag=(version:string,flag:string)=>{
  const a=trialFor(version);
  return !!a&&flag.startsWith(a.key+"/");
};
export const remainingTickets=<T extends {owner:number;seq:number}>(tickets:readonly T[],owner:number,seq:number)=>
  tickets.filter(t=>t.owner!==owner||t.seq!==seq);
export const statusGrant=(a:Orientation,accept:boolean)=>accept?a.grant[3]:0;
