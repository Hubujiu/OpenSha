import type {Frame} from "../kernel.ts";
import type {Effect} from "../model.ts";
import {invalid} from "./data.ts";
import {eventPrograms} from "./installed.ts";

const receipts=eventPrograms.flatMap(a=>a.closing?[Object.freeze({...a.closing,id:a.id,owner:a.versionKey})]:[]);
export const closingReceipt=(tag:string)=>receipts.find(row=>row.tag===tag);

export function closingSettlement(tag:string,accept:boolean,available:number){
  const row=closingReceipt(tag);
  if(!row||!Number.isSafeInteger(available)||available<0)invalid("closing receipt");
  return [accept?Math.min(row.draw,available):0,accept&&row.flip] as const;
}

export function closingTag(steps:readonly Effect[]){
  const final=steps.at(-1);
  if(final?.kind!=="eventTurnOver")return "";
  const row=receipts.find(a=>a.id===final.id);
  if(!row)throw Error("Unknown end-phase receipt");
  return row.tag;
}

export function closingWindow(s:Frame){
  const row=closingReceipt(s.pilot.tag),p=s.people[s.owner];
  return row&&s.prompt===2&&s.phase===5&&s.owner===s.actor&&s.count===2&&p?.general===row.owner&&p.life===0?
    row:undefined;
}
