import { enqueueEffects, replaceEffect } from "../atomic/stack.ts";
import {atom} from "../atomic/commands.ts";
import type { DamageEffect,Game,Player,Use } from "../model.ts";
import { has } from "../rules.ts";
import { isCaptain } from "./filters.ts";
import { drawN,show } from "./jobs.ts";
import { rule } from "../vm.ts";

/** One in-flight card use owns one tally. Update its continuation by
 * replacement only. Never derive damage totals from the truncated UI log. */
export type Invasion = {kind:"invasionEnd";user:number;card:number;ids:number[];
  source:number;dealt:number;victims:number[]};

export function openRaid(g:Game,u:Use) {
  const p=g.players.find(x=>x.life==="alive"&&has(x,"祸首"));
  enqueueEffects(g,{kind:"invasionEnd",user:u.actor,card:u.card,ids:u.materials??[u.card],
    source:p?.seat??u.actor,dealt:0,victims:[]});
}
export const blocksRaid=(p:Player)=>has(p,"祸首") || has(p,"巨象");

export function dealer(g:Game,user:number,card?:number) {
  for(let i=g.stack.length-1;i>=0;i--){
    const e=g.stack[i];
    if(e.kind==="invasionEnd" && e.card===card)return e.source;
  }
  return user;
}

export function credit(g:Game,hit:DamageEffect,amount:number){
  if(!hit.invasion)return;
  for(let i=g.stack.length-1;i>=0;i--){
    const e=g.stack[i];
    if(e.kind==="invasionEnd" && e.card===hit.card) {
      replaceEffect(g,i,{...e,dealt:e.dealt+amount,victims:[...e.victims,hit.target]});
      return;
    }
  }
}

export function closeRaid(g:Game,e:Invasion) {
  const owner=g.players.find(p=>p.life==="alive"&&has(p,"酋首")&&isCaptain(g,p));
  if(owner && rule("levy",e.dealt,e.victims.filter(i=>g.players[i].life==="dead").length)){
    for(const p of g.players.slice().reverse())if(p.life==="alive" &&
        (p.general?.faction==="蜀"||p.general?.faction==="群"))enqueueEffects(g,drawN(p.seat,1));
    enqueueEffects(g,show(owner.seat,"酋首"));
  }
  const p=g.players.find(p=>p.seat!==e.user && p.life==="alive"&&has(p,"巨象"));
  if(!p)return;
  const cards=e.ids.filter(id=>g.resolving.includes(id));
  if(!cards.length)return;
  for(const card of cards.reverse())enqueueEffects(g,atom.claim(p.seat,card));
  enqueueEffects(g,show(p.seat,"巨象"));
}
