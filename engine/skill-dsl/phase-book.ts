import {phasePrograms} from "./installed.ts";
import type {PhaseExchange,PhaseProgram,Settlement} from "./phase-costs.ts";

const exchanges=new Map<string,PhaseExchange>(),settlements=new Map<string,Settlement>();
for(const a of phasePrograms){
  if(a.phaseCost==="exchange")exchanges.set(a.versionKey,a);
  else settlements.set(a.versionKey,a);
}
export const exchangeFor=(version?:string)=>exchanges.get(version??"");
export const settlementFor=(version?:string)=>settlements.get(version??"");
export const phaseById=(id:number)=>phasePrograms.find(a=>a.id===id);
export const printedPhase=(a:PhaseProgram)=>({versionKey:a.versionKey,key:a.key,
  title:a.title,id:a.key.slice(a.versionKey.length+1)});
export const selectedPrices=(a:PhaseExchange,mask:number)=>a.prices.filter((_,i)=>mask&(1<<i));
export function costs(a:PhaseExchange,mask:number){
  const prices=selectedPrices(a,mask),all=prices.flatMap(p=>p.skip);
  const order=["judge","draw","play","discard"];
  const skipped=[...new Set(all)].sort((x,y)=>order.indexOf(x)-order.indexOf(y)),overlap=all.length>skipped.length;
  return {prices,skipped,overlap,flip:overlap&&a.overlap==="turnOver"};
}
export function phaseSubset(a:PhaseExchange,available:number){
  const out:number[]=[];
  for(let m=1;m<(1<<a.prices.length)&&available>0;m++){
    const r=costs(a,m);
    if(r.overlap&&a.overlap==="reject")continue;
    if(a.target[3]==="excludePrevious"&&available===1&&r.prices.length>1)continue;
    out.push(m);
  }
  return out;
}
export const nextOpponent=(a:PhaseExchange,owner:number,prior:number|null,seats:readonly number[])=>
  seats.filter(i=>i!==owner&&(a.target[3]==="allowPrevious"||i!==prior));
export const attackMenu=(a:PhaseExchange,targets:readonly number[])=>
  targets.flatMap(t=>a.use[1].map((_,i)=>t*a.use[1].length+i));
export const healthThreshold=(a:Settlement,damage:number,hp:number)=>damage>=a.when[4]*hp;
export const turnDamage=(old:number,turn:number,previous:number,earned:number)=>
  (old===turn?previous:0)+earned;
