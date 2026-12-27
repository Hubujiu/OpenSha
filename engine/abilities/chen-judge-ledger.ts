import type {Game,Judge} from "../model.ts";
import {deck,hand} from "../movement.ts";

export type ChenDingState={owner:number;target:number;paid:number;card:number};
export type ChenReward=ChenDingState&{wanted:number};
export type ChenDingEntry=ChenDingState&{kind:0|1|2|3;old:number;actor:number;draw:number;start:number;end:number};
function record(g:Game,e:ChenDingEntry){g.chenJournal=[...g.chenJournal??[],e];}
export function beginChenDing(g:Game,owner:number,target:number,paid:number){
  if(g.chenDing)throw Error("Dingpin judgment already pending");
  g.chenDing={owner,target,paid,card:0};
}
export function chenJudgeStart(g:Game,j:Judge,revealed:number|null){
  if(j.reason!=="定品")return;
  const pending=g.chenDing;
  if(!pending||pending.owner!==j.source||pending.target!==j.actor||pending.card!==0||revealed===null)
    throw Error("Invalid Dingpin initial judgment");
  const next={...pending,card:revealed+1};
  g.chenDing=next;
  record(g,{...next,kind:0,old:0,actor:pending.owner,draw:0,start:g.transfers.length,end:g.transfers.length+1});
}
export function chenJudgeSwap(g:Game,old:number,replacement:number,actor:number){
  const pending=g.chenDing;
  if(!pending||pending.card!==old+1)return;
  const next={...pending,card:replacement+1};
  g.chenDing=next;
  record(g,{...next,kind:1,old:old+1,actor,draw:0,start:g.transfers.length-2,end:g.transfers.length});
}
export function finishChenDing(g:Game,owner:number,target:number,revealed:number,draw:number){
  const pending=g.chenDing;
  if(!pending||pending.owner!==owner||pending.target!==target||pending.card!==revealed+1)
    throw Error("Invalid Dingpin final judgment");
  record(g,{...pending,kind:2,old:pending.card,actor:owner,draw,start:g.transfers.length,end:g.transfers.length});
  if(draw>0){if(g.chenReward)throw Error("Dingpin reward already pending");g.chenReward={...pending,wanted:draw};}
  delete g.chenDing;
}

export function finishChenReward(g:Game,target:number,wanted:number,start:number){
  const pending=g.chenReward;
  if(!pending||pending.target!==target||pending.wanted!==wanted)throw Error("Invalid Dingpin reward");
  const actual=g.transfers.slice(start).filter(m=>m.src===deck&&m.dst===hand(target)).length;
  record(g,{owner:pending.owner,target:pending.target,paid:pending.paid,card:pending.card,kind:3,old:pending.card,actor:target,draw:actual,start,end:g.transfers.length});
  delete g.chenReward;
}
