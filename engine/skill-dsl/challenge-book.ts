import {challengePrograms} from "./installed.ts";
import type {ChallengeProgram,Outcome} from "./challenges.ts";

export type Result="paid"|"win"|"loss"|"tie";
const byId=new Map(challengePrograms.map(a=>[a.id,a]));
export const challengeById=(id:number)=>byId.get(id);
const channels=new Map(challengePrograms.flatMap(a=>a.compare?.settle==="processing"?[[a.compare.channel,a] as const]:[]));
export const processingProgram=(channel:1|2)=>channels.get(channel);
export const quota=(a:ChallengeProgram,t:number)=>a.frequency==="play"?a.key:a.key+"-"+t;
export function matchesOutcome(condition:Outcome,r:Result){
  return condition===r||condition==="different"&&(r==="win"||r==="loss")||
    condition==="notWin"&&(r==="tie"||r==="loss");
}
export function instruction(a:ChallengeProgram,r:Result){
  return a.body.find(([k])=>matchesOutcome(k,r))?.[1]??[];
}
export const randomCost=(a:ChallengeProgram)=>a.body.some(([,ops])=>ops.some(op=>op[0]==="discardRandom"));
export const prevention=(a:ChallengeProgram)=>a.body.flatMap(([,body])=>body).find(i=>i[0]==="preventFrom");
