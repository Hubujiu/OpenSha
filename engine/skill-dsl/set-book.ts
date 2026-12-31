import type {Exchange,RankUse,SetAction,Seats} from "./sets.ts";
import {setPrograms} from "./installed.ts";

const actions=setPrograms.filter((p):p is SetAction=>p.form==="activate");
const byKey=new Map(actions.map(p=>[p.key,p]));
const byVersion=new Map<string,readonly SetAction[]>();
for(const p of actions)byVersion.set(p.versionKey,[...(byVersion.get(p.versionKey)??[]),p]);
const ranks=new Map(setPrograms.filter((p):p is RankUse=>p.form==="rankUse").map(p=>[p.versionKey,p]));
const exchanges=new Map(setPrograms.filter((p):p is Exchange=>p.form==="close").map(p=>[p.versionKey,p]));
const ids=new Map(setPrograms.map(p=>[p.id,p]));
export const setsFor=(version?:string)=>byVersion.get(version??"")??[];
export const rankFor=(version?:string)=>ranks.get(version??"");
export const exchangeFor=(version?:string)=>exchanges.get(version??"");
export const setAction=(key:string)=>byKey.get(key);
export const setById=(id:number)=>ids.get(id);

export function selectedOrder(size:number,owner:number,selected:readonly number[]){
  return Array.from({length:size},(_,i)=>(owner+i)%size).filter(i=>selected.includes(i));
}
export function seatFits(where:Seats[1],alive:boolean,gear:number,linked:boolean,hp:number,cap:number){
  return alive&&(where==="equipped"?gear>0:where==="linked"?linked:hp<cap);
}
export const priceSize=(a:SetAction,loss:number)=>a.price?.[1]==="loss"?loss:a.price?.[1]??0;
export function setReady(a:SetAction,loss:number,pool:number,seats:number){
  const n=priceSize(a,loss);
  return (!a.price||n>0&&pool>=n)&&(!a.seats||seats>=a.seats[2]);
}
export type SetProgress={cards:readonly number[];targets:readonly number[]};
const within=(xs:readonly number[],pool:readonly number[])=>new Set(xs).size===xs.length&&xs.every(i=>pool.includes(i));
// The same finite choice contract is evaluated at each pause, including
// the final confirmation. The last entry is always a non-paying cancel.
export function setMenu(a:SetAction,loss:number,pool:readonly number[],seats:readonly number[],s:SetProgress){
  const {cards,targets}=s,min=priceSize(a,loss),maximum=a.seats?.[3]==="cards"?cards.length:seats.length;
  if(!setReady(a,loss,pool.length,seats.length)||!within(cards,pool)||!within(targets,seats)||
    !a.price&&cards.length||!a.seats&&targets.length||
    a.price?.[2]==="exact"&&cards.length>min||targets.length>maximum||cards.length<min&&targets.length)return;
  const pickingCards=!!a.price&&(!a.seats||cards.length<min);
  const options=pickingCards?pool.filter(id=>!cards.includes(id)):
    targets.length<maximum?seats.filter(i=>!targets.includes(i)):[];
  const ready=cards.length>=min&&targets.length>=(a.seats?.[2]??0);
  return {pickingCards,options,ready,count:options.length+(ready?2:1)};
}
export function searchNumber(ranks:readonly number[],modulus:number){
  return ranks.reduce((acc,n)=>acc+n,0)%modulus||modulus;
}
export const physicalRank=(n?:number):n is number=>n!==undefined&&Number.isInteger(n)&&n>0&&n<=13;
export function rankRelation(a:RankUse|undefined,previous?:number,current?:number){
  let unlimited=false,draw=false;
  if(a&&physicalRank(previous)&&physicalRank(current))for(const op of a.body){
    if(op[0]==="multiple")unlimited=current%previous===0;
    else draw=previous%current===0;
  }
  return {unlimited,draw};
}
