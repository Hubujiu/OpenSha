import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Game,Option,Player,Use } from "../model.ts";
import { deck,processCard } from "../movement.ts";
import { rule } from "../vm.ts";
import { has } from "./loadout.ts";
import { def,emit,pick,takeTop } from "../zones.ts";
import { announce,label,loseOne,offer,others,targetOption } from "./jobs.ts";

export type Inquiry={kind:"inquiry";actor:number} & (
  {name:"罪论"|"察看"|"自责"} |
  {name:"选牌";cards:number[];kept:number[];count:number;penalty:boolean}
);

/** Mark the *first* relevant target even when the hand test fails.
 * A resumed weapon or redirection must not offer a second immunity. */
export function ward(g:Game,p:Player,t:Player,u:Use) {
  if(p===t || !has(t,"父荫"))return false;
  const e=def(g,u).effect;
  if(e.kind!=="challenge" && !(e.kind==="attack" && e.aim==="other"))return false;
  const key="父荫-"+t.seat,seen=g.turn.flags.includes(key);
  if(!seen)applyFlag(g,atom.flag(key));
  if(!rule("firstWard",+seen,t.hand.length,p.hand.length))return false;
  announce(g,t.seat,"父荫");
  emit(g,{type:"immune",actor:t.seat,card:u.card,as:u.as});
  return true;
}

export function inquiry(g:Game,e:Inquiry) {
  const actor=e.actor,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "罪论":
      if(has(p,e.name))offer(g,actor,e.name,[{...e,name:"察看"}]);
      break;
    case "察看":{
      const cards:number[]=[];
      while(cards.length<3){
        const id=takeTop(g);
        if(id==null)break;
        processCard(g,id,deck);
        cards.push(id);
      }
      const small=others(g,p).every(t=>t.hand.length>=p.hand.length);
      const damaged=(g.turn.harm??0)>0,clean=!g.turn.threw;
      const count=rule("investigate",cards.length,+damaged,+clean,+small);
      g.stack.push({kind:"inquiry",actor,name:"选牌",cards,kept:[],count,penalty:!small && !damaged && !clean});
      break;
    }
    case "选牌":{
      if(e.kept.length<e.count && e.cards.length>e.count-e.kept.length){
        const choices=e.cards.map((card):Option=>({card,label:label(g,card),
          priority:g.scenario.cards[card].name==="桃"?2:1,
          steps:[{...e,cards:e.cards.filter(id=>id!==card),kept:[...e.kept,card]}]}));
        pick(g,actor,"罪论 · 保留 "+(e.count-e.kept.length)+" 张",choices);
        break;
      }
      const all=e.kept.length<e.count;
      const kept=all?[...e.kept,...e.cards]:e.kept;
      if(e.penalty)g.stack.push({kind:"inquiry",actor,name:"自责"});
      for(const card of kept.slice().reverse())g.stack.push(atom.claim(actor,card));
      if(!all && e.cards.length)g.stack.push({kind:"stars",actor,title:"罪论",remaining:e.cards,
        top:[],bottom:[],keep:e.cards.length});
      break;
    }
    case "自责":{
      const choices=others(g,p).map(t=>targetOption(t,[loseOne(actor),loseOne(t.seat)],t.team===p.team?-1:1));
      if(choices.length)pick(g,actor,"罪论 · 各失去一点体力",choices);
      break;
    }
  }
}
