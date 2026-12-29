import {refundPrograms} from "./installed.ts";
const owners=new Map(refundPrograms.map(a=>[a.versionKey,a]));
export const refundFor=(v?:string)=>owners.get(v??"");
export const refundById=(id:number)=>refundPrograms.find(a=>a.id===id);
