import {eventPrograms} from "./installed.ts";
import type {CompiledEvent} from "./events.ts";
import type {RecordChoice,Evidence,RecordOp} from "./records.ts";

export type Program=CompiledEvent&{record:RecordChoice;title:string};
export const plans=Object.freeze(eventPrograms.filter((a):a is Program=>!!a.record&&!!a.title));
export const byId=(id:number)=>plans.find(a=>a.id===id);
const byEvidence=new Map(plans.map(a=>[a.record[1],a]));
export const recordFor=(event:Evidence)=>byEvidence.get(event);
export const evidenceOf=(id:number)=>byId(id)?.record[1];
export const scheduleOp=(a:Program)=>a.record[6].find((op):op is Extract<RecordOp,readonly ["schedule",...unknown[]]>=>op[0]==="schedule");
export const shieldAmount=(a:Program)=>a.record[6].find((op):op is Extract<RecordOp,readonly ["shield",...unknown[]]>=>op[0]==="shield")?.[2];
