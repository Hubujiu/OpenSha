import {reactionPrograms} from "./installed.ts";
import type {Branch,Family,Fresh,ReactionProgram,Test} from "./reactions.ts";

const triggers=new Map(reactionPrograms.map(a=>[a.on+"/"+a.versionKey,a]));
const keys=new Map(reactionPrograms.map(a=>[a.id,a]));
const limits=reactionPrograms.filter(a=>a.on==="injured");
export const reactionFor=<T extends ReactionProgram["on"]>(on:T,version?:string)=>
  triggers.get(on+"/"+version) as Extract<ReactionProgram,{on:T}>|undefined;
export function reactionById(id:number){
  const a=keys.get(id);
  if(!a)throw Error("Unknown reaction program");
  return a;
}
export const originalSet=(seats:readonly number[],actor:number,min:number)=>
  seats.includes(actor)&&new Set(seats).size>=min;
export const distinctStep=(seen:readonly string[],suit:string,paid:number,judging:boolean)=>
  paid===1&&!judging&&!seen.includes(suit);
export function suitBranch(a:Fresh,n:number):Branch|undefined{
  const row=a.cases.find(x=>x[0]===n);
  return row?[row[1],row[2],row[3]]:undefined;
}
export const pointBranch=(a:Test,black:boolean)=>black?a.black:a.red;
export const drawBranch=(b:Branch,linked:boolean)=>{
  const op=b[2];
  if(op[0]!=="draw")throw Error("Missing draw outcome");
  const boost=linked&&op[3];
  return boost?{cue:boost[2],count:boost[1]}:{cue:b[0],count:op[2]};
};
export const mirrorEvent=(owner:number,linked:number,actor:number,done:boolean)=>
  owner!==linked&&actor===linked&&!done;
export const canResolve=(total:number,spent:number,waiting:boolean)=>
  !waiting&&Number.isSafeInteger(spent)&&spent>=0&&spent<total;
export const familyOf=(family:number):Family=>family===0?"basic":family===3?"equipment":"trick";
export const familyFlag=(a:ReactionProgram,turn:number,source:number,family:Family)=>a.key+"/"+turn+"/"+source+"/"+family;
export const restricted=(flags:readonly string[],turn:number,actor:number,family:number)=>
  limits.some(a=>flags.includes(familyFlag(a,turn,actor,familyOf(family))));
export const restrictionFlag=(name:string)=>limits.some(a=>name.startsWith(a.key+"/"));
