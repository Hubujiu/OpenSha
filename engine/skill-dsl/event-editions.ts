import {legacyEvents} from "../../content/legacy-events.ts";
import {eventPrograms} from "./installed.ts";
import {compileEvents} from "./events.ts";
import type {CompiledEvent} from "./events.ts";

const byId=new Map(eventPrograms.map(row=>[row.id,row]));
const previous=new Map<number,CompiledEvent>();
for(const row of compileEvents(legacyEvents)){
  const current=byId.get(row.id);
  if(!current||current.versionKey!==row.versionKey||current.key!==row.key||
      current.point!==row.point||current.title!==row.title||
      current.record?.[1]!==row.record?.[1]||!["recorded","injured"].includes(row.point))
    throw Error("Unbound legacy event program");
  previous.set(row.id,row);
}

export function eventAt(id:number,edition:0|1){
  return (edition===0?previous.get(id):undefined)??byId.get(id);
}

export function recordPass(id:number,edition:0|1):string|null{
  const plan=eventAt(id,edition);
  if(!plan?.record)throw Error("Missing choice record");
  return plan.record[5];
}
