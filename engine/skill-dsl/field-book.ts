import type {Collection,Threshold} from "./fields.ts";
import {fieldPrograms} from "./installed.ts";

const stores=new Map<string,Collection>();
const thresholds=new Map<string,Threshold>();
const indexes=new Map(fieldPrograms.map(p=>[p.id,p]));
const grants=new Map<string,Threshold>();
const penalties:(readonly [string,number])[]=[];
for(const a of fieldPrograms){
  if(a.form==="collect"){
    stores.set(a.versionKey,a);
    if(a.release?.[0]==="otherPlay")penalties.push([a.release[4][1],a.release[4][2]]);
  }else{
    thresholds.set(a.versionKey,a);
    grants.set(a.grant.key,a);
  }
}
export const collection=(v?:string)=>stores.get(v??"");
export const thresholdFor=(v?:string)=>thresholds.get(v??"");
export const grantFor=(key:string)=>grants.get(key);
export function fieldById(id:number){
  const a=indexes.get(id);
  if(!a)throw Error("Unrecognized field program");
  return a;
}
export const privateStore=(v?:string)=>collection(v)?.deposit[1]==="private";
export const fieldLimit=(v:string|undefined,n:number)=>collection(v)?.handBonus?n:0;
export function fieldQuota(flags:readonly string[],playing:boolean,base:number){
  if(!playing)return base;
  return Math.max(0,base-penalties.reduce((n,[flag,amount])=>n+(flags.includes(flag)?amount:0),0));
}
export function fieldBonus(v:string|undefined,flags:readonly string[]){
  const r=collection(v)?.release;
  return r?.[0]==="prepare"?flags.filter(f=>f===r[4][1]).length*r[4][2]:undefined;
}
export const readyThreshold=(a:Threshold,n:number,dead:number)=>n>=a.require[1]&&dead>=a.require[2];
export const allowedGrant=(a:Threshold,fields:number,spent:boolean,flags:readonly string[],board:boolean)=>
  spent&&fields>0&&(a.grant.limit==="free"||!flags.includes(a.grant.key))&&(a.grant.seats==="alive"||board);
export const uniqueCards=(ids:readonly number[])=>ids.length===new Set(ids).size;
export function canSwap(fields:readonly number[],hand:readonly number[],given:readonly number[],taken:readonly number[]){
  return given.length===taken.length&&uniqueCards([...given,...taken])&&given.every(id=>hand.includes(id))&&taken.every(id=>fields.includes(id));
}
