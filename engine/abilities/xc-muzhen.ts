import type {Game} from "../model.ts";
import {receive,processCard} from "../movement.ts";
import {canGift,canTake} from "../ruleset/permissions.ts";
import {detach,emit,equip,randomIndex} from "../zones.ts";
import {owned} from "./jobs.ts";
import {relocate} from "./maneuvers.ts";
import {active,announce} from "./xc.ts";

// msgs-2890-classic / sk-2903 @26734. A hidden hand card is never
// supplied by the caller. Both modes spend their own play-phase quota.
export type MuzhenChoice =
  | {kind:1,target:number,give:number[],take:number}
  | {kind:2,target:number,card:number};

export function muzhen(g:Game,actor:number,seq:number,choice:MuzhenChoice|null):boolean{
  if(!choice || !Number.isSafeInteger(choice.target) || actor===choice.target ||
     g.sequence!==seq || g.turn.seat!==actor || g.turn.phase!=="play" ||
     g.prompt?.kind!=="play" || g.prompt.actor!==actor)return false;
  const state=active(g,actor),p=g.players[actor],t=g.players[choice.target];
  if(!state || p.withheld==="睦阵" || p.pressure || p.life!=="alive" || t?.life!=="alive")return false;
  const phase=g.events.findLast(e=>e.type==="phase" && e.phase==="play" &&
    e.actor===actor && e.turn===g.turn.number)?.seq;
  if(phase===undefined)return false;
  const used=state.phase===phase ? state.used??[] : [];
  if(used.includes(choice.kind))return false;
  const cards=owned(p);
  function spend(kind:1|2){
    state!.phase=phase;
    state!.used=[...used,kind];
    announce(g,actor,2903,kind===1?"give":"place");
  }
  if(choice.kind===1){
    const {give,take}=choice;
    if(!Array.isArray(give) || give.length!==2 || give[0]===give[1] ||
       ![give[0],give[1]].every(id=>cards.includes(id) && canGift(g,actor,id)) ||
       !Object.values(t.equipment).includes(take) || !canTake(g,actor,t.seat,true,take))return false;
    spend(1);
    for(const [i,id] of give.entries())receive(g,t,id,detach(g,p,id,i===0));
    receive(g,p,take,detach(g,t,take));
    return true;
  }
  if(choice.kind!==2 || !cards.includes(choice.card))return false;
  const card=choice.card,e=g.scenario.cards[card].effect;
  if(e.kind!=="equipment" || t.disabled?.includes(e.slot) || t.equipment[e.slot]!=null ||
     (!p.hand.includes(card) && p.equipment[e.slot]!==card))return false;
  spend(2);
  if(p.hand.includes(card)){
    processCard(g,card,detach(g,p,card));
    equip(g,t,e.slot,card);
    emit(g,{type:"reveal",actor:t.seat,card});
  }else relocate(g,p,t,card);
  if(t.hand.length && canTake(g,actor,t.seat,true,null)){
    const id=t.hand[randomIndex(g,t.hand.length)];
    receive(g,p,id,detach(g,t,id));
  }
  return true;
}
