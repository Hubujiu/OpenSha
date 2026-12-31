import { enqueueEffects } from "../atomic/stack.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat } from "../cards.ts";
import type { Game,Option,Player,Use } from "../model.ts";
import { has,publicName } from "../rules.ts";
import {selectField} from "../atomic/attachments.ts";
import { def,pick } from "../zones.ts";
import { learned } from "./loadout.ts";
import { spent } from "./filters.ts";
import { announce,label,omit,owned,show } from "./jobs.ts";
import { deposit,reclaim,matchCards } from "./deposits.ts";
import { pay } from "./payment.ts";
import { rule } from "../vm.ts";

export type Honor={kind:"honor";actor:Seat} & (
  {name:"征荣";seats:readonly Seat[]} |
  {name:"取荣";target:Seat;card:number|null} |
  {name:"鸿举"|"清侧"|"除牌"} |
  {name:"收荣";card:number}
);

function onBoard(p:Player){
  return [...Object.values(p.equipment),...p.delays.map(d=>d.card)];
}
export function canClear(g:Game,p:Player){
  return learned(p,"清侧") && p.fields?.length &&
    g.players.some(t=>t.life==="alive" && onBoard(t).length);
}

export function onThreat(g:Game,p:Player,u:Use,seats:readonly Seat[]){
  if(!has(p,"征荣"))return;
  const e=def(g,u).effect;
  if(["attack","challenge","invasion","fireAttack"].includes(e.kind))
    enqueueEffects(g,{kind:"honor",name:"征荣",actor:p.seat,seats:seats.slice()});
}
export function honor(g:Game,e:Honor){
  const {actor,name}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  const opts:Option[]=[];
  switch(e.name){
    case "征荣":{
      if(!has(p,e.name))return;
      for(const target of e.seats){
        const t=g.players[target];
        if(t.life!=="alive" || t.hand.length<p.hand.length || !owned(t).length)continue;
        const add=(card:number|null)=>opts.push({
          label:publicName(t)+" · "+(card==null?"随机手牌":label(g,card)),target,card:card??undefined,
          priority:t.team===p.team?-1:card==null?1:2,steps:[show(actor,name),{kind:"honor",actor,name:"取荣",card,target}],
        });
        if(t===p)t.hand.forEach(add);
        else if(t.hand.length)add(null);
        Object.values(t.equipment).forEach(add);
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    }
    case "取荣":{
      const t=g.players[e.target];
      const card=selectField(g,actor,t.seat,"boardChoice",e.card);
      deposit(g,t,p,[card]);
      break;
    }
    case "鸿举":
      if(has(p,e.name) && rule("unlock",2,+spent(p,name),p.fields?.length??0,0)){
        enqueueEffects(g,matchCards(actor,"鸿举"));
        announce(g,actor,name);
      }
      break;
    case "清侧":
      for(const card of p.fields??[])opts.push({label:label(g,card),card,priority:1,
        steps:[show(actor,name),{kind:"honor",actor,name:"收荣",card}]});
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    case "收荣":
      enqueueEffects(g,pay(actor,"清侧",1,[{kind:"honor",actor,name:"除牌"}],false));
      reclaim(g,p,e.card);
      break;
    case "除牌":
      for(const t of g.players)for(const card of onBoard(t)){
        const target=t.seat;
        const bad=t.delays.some(d=>d.card===card);
        opts.push({label:publicName(t)+" · "+label(g,card),card,target,priority:(p.team===t.team)===bad?1:-1,
          steps:[atom.take(actor,target,card,false)]});
      }
      if(opts.length)pick(g,actor,"清侧 · 弃置场上的牌",opts);
      break;
  }
}
