import {counterPrograms} from "./installed.ts";
const owners=new Map(counterPrograms.map(a=>[a.versionKey,a]));
export const counterFor=(v?:string)=>owners.get(v??"");
export const counterById=(id:number)=>counterPrograms.find(a=>a.id===id);
