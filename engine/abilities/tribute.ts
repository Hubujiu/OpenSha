import {atom} from "../atomic/commands.ts";
import type { Game,Player } from "../model.ts";
import type { Seat } from "../cards.ts";
import { seatOrder } from "../rules.ts";
import { pick,randomIndex } from "../zones.ts";
import { canTake } from "../ruleset/permissions.ts";
import { has } from "./loadout.ts";
import { job,omit,show } from "./jobs.ts";

const areas=["手牌区","装备区","判定区"] as const;
type Area=typeof areas[number];
export type Tribute={kind:"tribute";actor:Seat} & (
  {left:number} | {target:Seat;first:Area}
);

function available(g:Game,actor:number,p:Player,first:Area) {
  for(const zone of [first,...areas]){
    if(zone==="手牌区"){
      if(p.hand.length && canTake(g,actor,p.seat,true,null))return [null];
    }else{
      const ids=zone==="装备区"?Object.values(p.equipment):p.delays.map(d=>d.card);
      const allowed=ids.filter(id=>canTake(g,actor,p.seat,true,id));
      if(allowed.length)return allowed;
    }
  }
  return [];
}

// Re-evaluate availability after every earlier loss. A hand is a single
// opaque choice. Its random index is consumed by the normal take effect.
export function tribute(g:Game,e:Tribute){
  const {actor}=e,p=g.players[actor];
  if(p.life!=="alive" || !has(p,"归心"))return;
  if("target" in e){
    const t=g.players[e.target];
    if(t.life!=="alive")return;
    const ids=available(g,actor,t,e.first);
    if(ids.length)g.stack.push(atom.take(actor,t.seat,ids.length===1?ids[0]:ids[randomIndex(g,ids.length)],true));
    return;
  }
  const targets=seatOrder(g,g.turn.seat).filter(i=>i!==actor && g.players[i].life==="alive");
  if(!targets.some(i=>available(g,actor,g.players[i],"手牌区").length))return;
  if(e.left>1)g.stack.push({...e,left:e.left-1});
  pick(g,actor,"归心 · 优先区域",[
    ...areas.map(first=>({
      label:first,priority:first==="装备区"?2:1,
      steps:[show(actor,"归心"),...targets.map((target):Tribute=>({kind:"tribute",actor,target,first})),job(actor,"翻面")],
    })),
    omit,
  ]);
}
