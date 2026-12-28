import type {Offer,OfferGuard} from "./offers.ts";
import {offerPrograms} from "./installed.ts";

const ids=new Map(offerPrograms.map(p=>[p.id,p]));
const keys=new Map(offerPrograms.map(p=>[p.key,p]));
const routes=new Map(offerPrograms.filter(p=>p.when!=="action").map(p=>[p.when+"/"+p.versionKey,p]));
const actions=new Map<string,readonly Offer[]>();
for(const a of offerPrograms)if(a.when==="action")actions.set(a.versionKey,[...(actions.get(a.versionKey)??[]),a]);
export const offerFor=(key:string)=>keys.get(key);
export const offersFor=(version?:string)=>actions.get(version??"")??[];
export const offerAt=(when:Exclude<Offer["when"],"action">,version?:string)=>routes.get(when+"/"+version);
export function offerById(id:number){const a=ids.get(id);if(!a)throw Error("Unknown offer");return a;}
export const temporaryRange=(version?:string)=>offersFor(version).some(a=>a.cases.some(([, ...ops])=>ops.some(op=>op[0]==="distanceOne")));
export const rangeFlag=(from:number,to:number,turn:number)=>"feint/"+from+"/"+to+"/"+turn;
export function inspected(actor:number,viewer:number,live:boolean,hand:readonly number[]){
  return live&&actor===viewer?hand.slice():[];
}
export const attackName=(name:string)=>["杀","火杀","雷杀"].includes(name);
export const distinctFamily=(spent:readonly number[],reply:number)=>{
  const group=(n:number)=>n===2?1:n;
  return spent.every(n=>group(n)!==group(reply));
};
export type Facts=Readonly<Record<Exclude<OfferGuard,"always">,boolean>>;
export function branchOf(a:Offer,facts:Facts){
  const index=a.cases.findIndex(([guard])=>guard==="always"||facts[guard]);
  if(index<0)throw Error("Missing total offer branch");
  return index;
}
