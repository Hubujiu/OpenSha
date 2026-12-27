import {deathKey,options2200,outcome2200,pang} from "./msgs-2200.ts";
import {discardOne,label,omit,owned} from "./jobs.ts";
import {canDuel,has,publicName,threatens} from "../rules.ts";
import {emit,pick} from "../zones.ts";
import {commit} from "../use.ts";
import type {Game,Player,Option} from "../model.ts";

export type DeathChoice={kind:"deathChoice";actor:number;cost:number;target?:number;paid?:boolean;reply?:number};

export function pangOptions(g:Game,p:Player){
  if(p.general?.versionKey!==pang || !g.scenario.identity || !has(p,deathKey))return [];
  return options2200({version:pang,mode:"identity",revealed:!p.concealed,alive:p.life==="alive",
    actor:p.seat,phase:g.turn.phase,owner:g.turn.seat,revision:g.revision,
    hand:p.hand.map(id=>({id,name:g.scenario.cards[id].name})),
    others:g.players.map(t=>({seat:t.seat,alive:t.life==="alive",range:threatens(g,p,t.seat),cards:owned(t).length}))});
}
export function pangMenu(g:Game,actor:number){
  const costs=[...new Set(pangOptions(g,g.players[actor]).map(a=>a.cost))];
  const options:Option[]=costs.map(cost=>({card:cost,label:label(g,cost),steps:[{kind:"deathChoice",actor,cost}]}));
  pick(g,actor,"决死 · 弃置杀",[...options,omit]);
}
export function resolvePang(g:Game,e:DeathChoice){
  const {actor,cost,target,reply}=e,p=g.players[actor];
  if(!e.paid){
    const choices=pangOptions(g,p).filter(a=>a.cost===cost);
    if(target===undefined){
      const options:Option[]=choices.map(a=>({target:a.target,label:publicName(g.players[a.target]),
        steps:[{...e,target:a.target}]}));
      return pick(g,actor,"决死 · 选择目标",[...options,omit]);
    }
    if(!choices.some(a=>a.target===target))throw Error("Invalid 决死 target");
    g.stack.push({...e,paid:true},discardOne(actor,cost));
    return;
  }
  const t=g.players[target!];
  if(reply===undefined){
    const options:Option[]=owned(t).map(id=>({card:id,label:label(g,id),steps:[discardOne(t.seat,id),{...e,reply:id}]}));
    if(options.length)return pick(g,t.seat,"决死 · 必须弃置一张牌",options);
  }
  const branchId=reply===undefined?"blocked":outcome2200(g.scenario.cards[reply].name,p.hp,t.hp,
    p.life==="alive" && canDuel(t));
  emit(g,{type:"skill",actor,name:"决死",origin:{versionKey:pang,skillId:"sk-2202",sourceId:"printed",branchId}});
  // No physical material. Only reference the already public cost as the display anchor.
  if(branchId==="duel")commit(g,{actor,target:t.seat,card:cost,as:"决斗",materials:[]},false);
}
