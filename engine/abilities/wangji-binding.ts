// #60 b27aeb58, classic 17025@40396 only (not the June preview).
import type {Window,Seat} from "./kuai-binding.ts";
import {owns,ownPlay} from "./kuai-binding.ts";
export const wang="msgs-17025-classic";
const skill=(versionKey:string,id:string,title:string)=>({versionKey,id,title,key:versionKey+"/"+id});
export const qizhi=skill(wang,"sk-17041","奇制"),jinqu=skill(wang,"sk-17040","进趋");
export const wangHero={versionKey:wang,name:"界王基",hp:3,revision:40396,skills:[qizhi,jinqu]} as const;
const legal=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unique=(ids:readonly number[])=>ids.length===new Set(ids).size;
export type Charge={point:number;peak:number;uses:number;funded:readonly number[]};
export const chargeStart=(point=1):Charge=>{if(!legal(point)||point>2)throw Error("Invalid charge");return {point,peak:point,uses:0,funded:[]};};
function validCharge(c:Charge){return legal(c.point)&&c.point<=2&&legal(c.peak)&&c.peak>=c.point&&c.peak<=2&&legal(c.uses)&&unique(c.funded)}
export function qizhiTargets(w:Window,c:Charge,people:readonly Seat[]){
  return ownPlay(w,qizhi)&&validCharge(c)&&c.point>0?people.filter(p=>p.alive&&!c.funded.includes(p.seat)).map(p=>p.seat):[];
}
export function fund(w:Window,c:Charge,people:readonly Seat[],target:number,revision:number):Charge|null{
  return revision===w.revision&&qizhiTargets(w,c,people).includes(target)?{...c,point:c.point-1,funded:[...c.funded,target]}:null;
}
export type Family="basic"|"ordinary-trick"|"delayed-trick"|"equipment"|"other";
const qualifying=(f:Family)=>f==="basic"||f==="ordinary-trick";
export function qizhiInspection(w:Window,c:Charge,f:Family,people:readonly Seat[],targets:readonly number[]){
  return ownPlay(w,qizhi)&&validCharge(c)&&qualifying(f)&&targets.length?c.funded.filter(s=>people.some(p=>p.seat===s&&p.alive&&p.hand.length)):[];
}
export function jinquUse(w:Window,c:Charge,f:Family){
  if(!owns(w,jinqu)||w.actor!==w.owner||!validCharge(c)||!qualifying(f))return {state:c,grant:false};
  const state={...c,uses:c.uses+1};return {state,grant:state.uses%2===0};
}
export function receiveCharge(c:Charge,max:number):Charge|null{
  if(!validCharge(c)||max!==2||c.point>=max)return null;
  return {...c,point:c.point+1,peak:Math.max(c.peak,c.point+1)};
}
export function endJinqu(w:Window,c:Charge){
  return owns(w,jinqu)&&w.actor===w.owner&&w.phase==="end"&&validCharge(c)?c.peak:0;
}
