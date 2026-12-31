import { enqueueEffects } from "../atomic/stack.ts";
import { muted } from "./loadout.ts";
import type { Seat } from "../cards.ts";
import type { Game,Option,Player,Phase } from "../model.ts";
import { has,seatOrder } from "../rules.ts";
import { pick } from "../zones.ts";
import { allowed } from "../ruleset/permissions.ts";
import { deposit,reclaim } from "./deposits.ts";
import { pay } from "./payment.ts";
import { commit } from "../use.ts";
import { announce,drawN,healOne,label,loseOne,omit,others,owned,show,targetOption } from "./jobs.ts";

export type Strings={kind:"strings";actor:Seat} & (
  {name:"箜声"|"取回"|"托奏"} |
  {name:"储存"|"确认";cards:readonly number[]} |
  {name:"装备";target:Seat} |
  {name:"使用";target:Seat;card:number} |
  {name:"良姻";out:boolean} |
  {name:"回复";target:Seat}
);
const equipment=(g:Game,id:number)=>g.scenario.cards[id].effect.kind==="equipment";

export function stringsPhase(g:Game,p:Player,phase:Phase){
  if(!has(p,"箜声"))return;
  if(phase==="prepare")enqueueEffects(g,{kind:"strings",actor:p.seat,name:"箜声"});
  if(phase==="end")enqueueEffects(g,{kind:"strings",actor:p.seat,name:"取回"});
}

function chooseCards(g:Game,p:Player,cards:readonly number[]){
  const actor=p.seat;
  const opts:Option[]=owned(p).filter(id=>!cards.includes(id)).map(card=>({
    card,label:label(g,card),priority:!cards.length && !equipment(g,card) && p.hand.length>1?1:-1,
    steps:[{kind:"strings",name:"储存",actor,cards:[...cards,card]}],
  }));
  if(cards.length)opts.push({label:"确定",steps:[show(actor,"箜声"),{kind:"strings",actor,name:"确认",cards}]});
  if(opts.length)pick(g,actor,"箜声 · 已选 "+cards.length,[...opts,omit]);
}

export function strings(g:Game,e:Strings){
  const {actor,name}=e,p=g.players[actor];
  if(p.life!=="alive" || muted(p))return;
  switch(e.name){
    case "箜声":chooseCards(g,p,[]);break;
    case "储存":chooseCards(g,p,e.cards);break;
    case "确认":
      deposit(g,p,p,e.cards);
      break;
    case "取回":{
      const restore=p.fields?.filter(id=>!equipment(g,id));
      if(!restore?.length)return;
      announce(g,actor,"箜声");
      enqueueEffects(g,{kind:"strings",actor,name:"托奏"});
      for(const card of restore)reclaim(g,p,card);
      break;
    }
    case "托奏":{
      if(!p.fields?.length)return;
      const options=seatOrder(g,actor).map(i=>targetOption(g.players[i],[
        {kind:"strings",actor,name:"装备",target:i}],g.players[i].team===p.team?-1:1));
      pick(g,actor,"箜声 · 指定使用者",options);
      break;
    }
    case "装备":{
      const target=e.target,t=g.players[target];
      if(t.life!=="alive")break;
      const available=(p.fields??[]).filter(id=>{
        const c=g.scenario.cards[id],effect=c.effect;
        if(effect.kind!=="equipment" || t.disabled?.includes(effect.slot))return false;
        const old=t.equipment[effect.slot];
        return allowed(g,target,"@canUse",c) && (old==null || allowed(g,target,"@canReplace",g.scenario.cards[old]));
      });
      const next=(card:number):Strings=>({kind:"strings",actor,target,name:"使用",card});
      if(!available.length)enqueueEffects(g,loseOne(target));
      else if(available.length===1)enqueueEffects(g,next(available[0]));
      else pick(g,target,"箜声 · 依次装备",available.map(card=>({card,label:label(g,card),steps:[next(card)]})));
      break;
    }
    case "使用":
      enqueueEffects(g,{kind:"strings",actor,name:"装备",target:e.target});
      commit(g,{actor:e.target,target:null,card:e.card},false,actor);
      break;
    case "良姻":{
      if(!e.out && !owned(p).length)return;
      const options=others(g,p).filter(t=>e.out || owned(t).length).map(t=>targetOption(t,[
        show(actor,name),e.out?drawN(actor,1):pay(actor,name,1),e.out?drawN(t.seat,1):pay(t.seat,name,1),
        {kind:"strings",actor,name:"回复",target:t.seat}],(p.team===t.team)===e.out?2:-1));
      if(options.length)pick(g,actor,e.out?"良姻 · 各摸一张":"良姻 · 各弃一张",[...options,omit]);
      break;
    }
    case "回复":{
      const n=p.fields?.length??0;
      const opts=[p,g.players[e.target]].filter(t=>t.life==="alive" && t.hp<t.maxHp && t.hand.length===n)
        .map(t=>targetOption(t,[healOne(t.seat)],p.team===t.team?2:-1));
      if(opts.length)pick(g,actor,"良姻 · 回复",[...opts,omit]);
      break;
    }
  }
}
