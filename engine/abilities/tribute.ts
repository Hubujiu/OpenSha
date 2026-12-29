import { enqueueEffects } from "../atomic/stack.ts";
import {areas,hasArea,sampleArea} from "../atomic/sampling.ts";
import {atom} from "../atomic/commands.ts";
import type { Game } from "../model.ts";
import type { Seat } from "../cards.ts";
import { seatOrder } from "../rules.ts";
import { pick } from "../zones.ts";
import { has } from "./loadout.ts";
import { job,omit,show } from "./jobs.ts";

type Area=typeof areas[number];
export type Tribute={kind:"tribute";actor:Seat} & (
  {left:number} | {target:Seat;first:Area}
);

// Re-evaluate availability after every earlier loss. A hand is a single
// opaque choice. Its random index is consumed by the normal take effect.
export function tribute(g:Game,e:Tribute){
  const {actor}=e,p=g.players[actor];
  if(p.life!=="alive" || !has(p,"归心"))return;
  if("target" in e){
    const t=g.players[e.target];
    if(t.life!=="alive")return;
    const card=sampleArea(g,actor,t.seat,e.first);
    if(card!==undefined)enqueueEffects(g,atom.take(actor,t.seat,card,true));
    return;
  }
  const targets=seatOrder(g,g.turn.seat).filter(i=>i!==actor && g.players[i].life==="alive");
  if(!targets.some(i=>hasArea(g,actor,i,"手牌区")))return;
  if(e.left>1)enqueueEffects(g,{...e,left:e.left-1});
  pick(g,actor,"归心 · 优先区域",[
    ...areas.map(first=>({
      label:first,priority:first==="装备区"?2:1,
      steps:[show(actor,"归心"),...targets.map((target):Tribute=>({kind:"tribute",actor,target,first})),job(actor,"翻面")],
    })),
    omit,
  ]);
}
