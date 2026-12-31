import {decisionPrograms} from "./installed.ts";
import type {Matrix,Face,Cell} from "./decisions.ts";

const matrices=new Map<string,Matrix>(),faces=new Map<string,Face>();
const keys=new Map<string,Matrix>();
for(const a of decisionPrograms){
  if(a.decision==="face")faces.set(a.versionKey,a);
  else {matrices.set(a.versionKey,a);keys.set(a.key,a);}
}
export const matrixFor=(v?:string)=>matrices.get(v??"");
export const faceFor=(v?:string)=>faces.get(v??"");
export const matrixAction=(key:string)=>keys.get(key);
export const faceAt=(a:Face|undefined,hp:number,name:string)=>a&&hp===a.when[1]&&name===a.replace[0]?a.replace[1]:name;
export const announced=(a:Face,hp:number,raw:string,used:string,virtual:boolean)=>
  !virtual&&hp===a.when[1]&&raw===a.replace[0]&&a.announce.slice(1).includes(used);
export function decideCell(a:Matrix,row:number,column:number){
  if(!Number.isSafeInteger(row)||!Number.isSafeInteger(column))return;
  return a.cells[row]?.[column];
}
export function branch(cell:Cell,count:number){
  if(cell[0]==="give")return count<cell[2]?cell[5]:cell[4];
  return cell[0]==="damage"?cell[6]:cell[5];
}
export const sources=(hand:number,gear:readonly number[],delay:readonly number[])=>
  [...hand?[0]:[],...gear.map(i=>i+1),...delay.map(i=>i+1)];
export function paymentCount(cell:Cell,owned:number){
  return cell[0]==="give"?(owned<cell[2]?0:cell[2]):cell[0]==="obtain"?Math.min(owned,cell[3]):0;
}
export function deferDraw(skips:number[],seat:number){
  if(!skips.includes(seat))skips.push(seat);
}
export function consumeDraw(skips:number[],seat:number){
  const i=skips.indexOf(seat);
  if(i<0)return false;
  skips.splice(i,1);
  return true;
}
