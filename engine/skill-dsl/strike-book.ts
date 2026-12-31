import {strikePrograms} from "./installed.ts";

const versions=new Map(strikePrograms.map(a=>[a.versionKey,a]));
const ids=new Map(strikePrograms.map(a=>[a.id,a]));
export const strikeFor=(v?:string)=>versions.get(v??"");
export const strikeById=(id:number)=>ids.get(id);
export function weaponlessKey(v?:string){
  const a=strikeFor(v);
  return a?.strike==="onlyTarget"?a.key:undefined;
}

import type {Contest,Marks,StrikeProgram} from "./strikes.ts";
export const permittedTarget=(a:StrikeProgram,targets:readonly number[],target:number)=>
  targets.includes(target)&&(a.strike==="eachTarget"||targets.length===1);
export const resolvePlan=(a:Contest,attack:number,defense:number)=>attack===defense?undefined:a.plans[attack];
export const revealCount=(a:Marks,count:number)=>Math.max(0,count-a.reveal[2]);
export const matchBonus=<S>(a:Marks,suits:readonly S[],shown:readonly S[])=>
  shown.filter(suit=>suits.includes(suit)).length*a.reveal[4];
export const refused=<S>(suits:readonly S[],materials:readonly S[])=>materials.length===1&&suits.includes(materials[0]);
export const normalizeStrike=(active:boolean,armed:boolean,name:string)=>
  active&&!armed&&(name==="火杀"||name==="雷杀")?"杀":name;
