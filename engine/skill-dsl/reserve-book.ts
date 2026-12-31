import {reservePrograms} from "./installed.ts";
import type {Balance,Ranking,ReserveProgram} from "./reserves.ts";

const byTrigger=new Map(reservePrograms.map(a=>[a.trigger+"/"+a.versionKey,a]));
const byId=new Map(reservePrograms.map(a=>[a.id,a]));
const exclusions=reservePrograms.filter(a=>a.trigger==="beforeHit");
export function reserveFor<T extends ReserveProgram["trigger"]>(trigger:T,version?:string){
  return byTrigger.get(trigger+"/"+version) as Extract<ReserveProgram,{trigger:T}>|undefined;
}
export function reserveById(id:number){
  const a=byId.get(id);
  if(!a)throw Error("Unknown reserve program");
  return a;
}
export const suitIndex=(suit:string)=>["♠","♥","♣","♦"].indexOf(suit);
export const exceptionFlag=(flag:string)=>exclusions.some(a=>flag.startsWith(a.prevent[4]));
export const suitExempt=(flags:readonly string[],actor:number,suit:number)=>
  exclusions.some(a=>suitIndex(a.prevent[2])===suit&&flags.includes(a.prevent[4]+actor));
export const postSuit=(version:string|undefined,suit:number)=>{
  const a=reserveFor("playStart",version);
  return !!a&&suitIndex(a.put[4])===suit;
};

export function balance(a:Balance,held:number,source:number,payable:number,edition:0|1=1){
  // A batch cap limits only this gain. Older tables cap the final hand.
  const limit=a.less[2],price=source+a.more[3];
  const deficit=edition===1&&a.less[3]==="batch"?
    Math.min(limit,Math.max(0,source-held)):Math.max(0,Math.min(limit,source)-held);
  return deficit?{draw:deficit,min:0}:held>=price&&payable>=price?{draw:0,min:price}:undefined;
}
// An excluded owner still participates in the comparison. Eligibility is
// applied only after finding the extreme, including every tie.
export function ranked(select:Ranking,actor:number,hands:readonly number[]){
  const active=hands.filter(n=>n>=0);
  const goal=select[1]==="max"?Math.max(...active):Math.min(...active);
  return hands.flatMap((n,i)=>n===goal&&(select[2]==="all"||actor!==i)?[i]:[]);
}
export const privateView=(owner:number,viewer:number,accepted:boolean)=>accepted&&owner===viewer;
export const escrowWindow=(holder:number,target:number,slash:boolean,amount:number,alive:boolean)=>
  holder===target&&slash&&amount>0&&alive;
export const credit=(id:number,hit:number|undefined,dead:boolean)=>hit===id&&dead;
export const departed=(lost:boolean,ownSrc:boolean,viaTable:boolean,ownDst:boolean,toTable:boolean)=>
  lost||(ownSrc||viaTable)&&!toTable&&!ownDst;
export const canAlternate=(yin:boolean,active:boolean,spent:boolean)=>active?!yin&&!spent:yin;
