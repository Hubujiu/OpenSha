import type {TransferPlan} from "./transfers.ts";
import {transferPrograms} from "./installed.ts";
type Stage=TransferPlan["trigger"];
export type Flow<T extends Stage>=TransferPlan&{trigger:T};
const byId=new Map(transferPrograms.map(a=>[a.id,a]));
const byStage=new Map(transferPrograms.map(a=>[a.trigger+"/"+a.versionKey,a]));
export function transferAt<T extends Stage>(stage:T,version?:string){
  return version?byStage.get(stage+"/"+version) as Flow<T>|undefined:undefined;
}
export function transferById<T extends Stage>(stage:T,id:number){
  const a=byId.get(id);
  if(!a||a.trigger!==stage)throw Error("Invalid transfer continuation");
  return a as Flow<T>;
}

export type CaptureFacts=Readonly<{
  actor:number;targets:readonly number[];live:readonly number[];
  use:readonly number[];reply:readonly number[];answered:boolean;
}>;
export type Allocation=Readonly<{index:number;recipient:number}>;
export function allocations(a:TransferPlan,f:CaptureFacts):Allocation[]{
  const choices:Allocation[]=[];
  const matches=a.branches.map(b=>(b.when==="always"||(b.when==="answered")===f.answered)&&
    b.body.every(op=>op[0]!=="moveSet"||f[op[1]].length>0));
  a.branches.forEach((b,index)=>{
    if(matches[index]&&b.recipient==="owner")choices.push({index,recipient:f.actor});
  });
  for(const recipient of f.live){
    if(f.targets.includes(recipient))continue;
    a.branches.forEach((b,index)=>{
      if(matches[index]&&(b.recipient==="exceptResponder"||b.recipient==="outsideTargets"&&recipient!==f.actor))
        choices.push({index,recipient});
    });
  }
  return choices;
}

export function allocationMoves(a:TransferPlan,f:CaptureFacts,c:Allocation){
  const b=a.branches[c.index];
  const moved=b.body.flatMap(op=>op[0]==="moveSet"?f[op[1]].map(card=>({
    card,actor:op[2]==="owner"?f.actor:c.recipient,from:op[1],
  })):[]);
  const cards=moved.map(x=>x.card);
  if(!cards.length||new Set(cards).size!==cards.length)throw Error("Duplicate or empty transfer");
  return moved;
}
