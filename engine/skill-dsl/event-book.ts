import {eventPrograms} from "./installed.ts";

const eventsById=new Map(eventPrograms.map(row=>[row.id,row]));
export const eventAt=(id:number)=>eventsById.get(id);
