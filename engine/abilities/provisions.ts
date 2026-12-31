import { enqueueEffects } from "../atomic/stack.ts";
import {atom} from "../atomic/commands.ts";
import { noteFruit } from "./tokens.ts";
import type { Seat } from "../cards.ts";
import type { Effect,Game,Option,Phase,Player } from "../model.ts";
import { has,publicName } from "../rules.ts";
import { pick } from "../zones.ts";
import { rule } from "../vm.ts";
import { announce,discardOne,drawN,flag,label,loseOne,omit,others,owned,show,targetOption } from "./jobs.ts";
import { pay } from "./payment.ts";

export type Provision={kind:"provision";actor:Seat} & (
  {name:"飞军"|"遗礼"|"镇骨"} |
  {name:"索取";target:Seat;equipment:boolean} |
  {name:"兵略"|"授橘"|"移橘"|"捐橘"|"结约"|"均手";target:Seat} |
  {name:"整论"}
);
const equipped=(p:Player)=>Object.values(p.equipment);

function targets(g:Game,p:Player,card:number) {
  const hand=p.hand.includes(card),gear=equipped(p).length;
  const options:{target:Seat;equipment:boolean}[]=[];
  for(const q of others(g,p)){
    if(rule("outnumbered",p.hand.length,+hand,q.hand.length))
      options.push({target:q.seat,equipment:false});
    if(rule("outnumbered",gear,+!hand,equipped(q).length))
      options.push({target:q.seat,equipment:true});
  }
  return options;
}
export function canRaid(g:Game,p:Player){
  return has(p,"飞军") && !g.turn.flags.includes("飞军") && owned(p).some(id=>targets(g,p,id).length);
}

export function nourished(g:Game,p:Player) {
  return !!p.oranges && g.players.some(q=>q.life!=="dead" && has(q,"怀橘"));
}
export function protect(g:Game,p:Player){
  if(!nourished(g,p))return false;
  noteFruit(g,p,0);
  p.oranges=p.oranges!-1;
  announce(g,p.seat,"怀橘");
  return true;
}
export function skipForFruit(g:Game,p:Player){
  if(!has(p,"整论") || p.oranges)return false;
  const actor=p.seat,next:Effect={kind:"phase",phase:"draw",checked:true};
  pick(g,actor,"整论",[
    {label:"跳过摸牌并获得橘",priority:p.hp===1?2:-1,steps:[show(actor,"整论"),
      {kind:"skip",phase:"draw"},{kind:"provision",actor,name:"整论"},next]},
    {label:"正常摸牌",steps:[next]},
  ]);
  return true;
}
export function provisionPhase(g:Game,p:Player,phase:Phase){
  const actor=p.seat;
  if(phase==="play" && has(p,"遗礼"))enqueueEffects(g,{kind:"provision",actor,name:"遗礼"});
  if(phase==="end" && has(p,"镇骨"))enqueueEffects(g,{kind:"provision",actor,name:"镇骨"});
}

/** Resolve at the end of the issuer's current turn and of the recipient's
 * next turn. A skipped turn still has one closing boundary. */
export function finishOrders(g:Game,actor:Seat){
  for(const p of g.players){
    for(const order of p.orders??[])if(p.seat===actor && order.turn===g.turn.number || order.target===actor){
      enqueueEffects(g,{kind:"provision",actor:p.seat,name:"均手",target:order.target});
    }
  }
}

export function provision(g:Game,e:Provision){
  const {actor,name}=e,p=g.players[actor],opts:Option[]=[];
  if(e.name==="授橘"){
    const t=g.players[e.target];
    if(p.life==="alive" && t.life==="alive"){
      noteFruit(g,p,3,e.target);
      t.oranges=(t.oranges??0)+1;
    }else noteFruit(g,p,5,e.target);
    return;
  }
  if(p.life!=="alive")return;
  switch(e.name){
    case "飞军":
      for(const card of owned(p))for(const {target,equipment} of targets(g,p,card)){
        const t=g.players[target];
        opts.push({label:label(g,card)+" → "+publicName(t)+(equipment?" 弃装备":" 交牌"),card,target,
          priority:t.team===p.team?-1:1+Number(!p.raided?.includes(target)),
          steps:[show(actor,name),flag(name),discardOne(actor,card),
            {kind:"provision",actor,name:"索取",target,equipment},
            {kind:"provision",actor,name:"兵略",target}]});
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    case "索取":{
      const {target,equipment}=e,t=g.players[target];
      if(t.life!=="alive")break;
      const pool=equipment?equipped(t):owned(t);
      if(!pool.length)break;
      for(const card of pool)opts.push({label:label(g,card),card,steps:[
        equipment?discardOne(target,card):atom.gift(target,actor,[card])]});
      pick(g,target,equipment?"飞军 · 弃置装备":"飞军 · 交给"+publicName(p),opts);
      break;
    }
    case "兵略":
      if(!p.raided?.includes(e.target)){
        p.raided=[...p.raided??[],e.target];
        if(has(p,e.name)){announce(g,actor,name);enqueueEffects(g,drawN(actor,2))}
      }
      break;
    case "遗礼":
      for(const t of others(g,p)){
        const target=t.seat;
        if(p.oranges)opts.push(targetOption(t,[show(actor,name),{kind:"provision",actor,name:"移橘",target}],
          t.team===p.team?2:-2,"移橘给"+publicName(t)));
        opts.push(targetOption(t,[show(actor,name),{kind:"provision",actor,name:"捐橘",target}],
          t.team===p.team && p.hp>2?1:-3,"失去体力 · "+publicName(t)));
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    case "整论":
      noteFruit(g,p,1);
      p.oranges=1;
      break;
    case "捐橘":
      noteFruit(g,p,2,e.target);
      enqueueEffects(g,{kind:"provision",actor,name:"授橘",target:e.target},loseOne(actor));
      break;
    case "移橘":{
      const t=g.players[e.target];
      if(t.life==="alive" && p.oranges){
        noteFruit(g,p,4,t.seat);
        p.oranges--;
        t.oranges=(t.oranges??0)+1;
      }
      break;
    }
    case "镇骨":
      for(const t of others(g,p)){
        const delta=rule("equalize",5,p.hand.length,t.hand.length);
        opts.push(targetOption(t,[show(actor,name),{kind:"provision",name:"结约",actor,target:t.seat}],
          t.team===p.team?delta:-delta));
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    case "结约":
      p.orders=[...(p.orders??[]).filter(x=>x.target!==e.target),{target:e.target,turn:g.turn.number}];break;
    case "均手":{
      const order=p.orders?.find(x=>x.target===e.target);
      if(!order)break;
      const t=g.players[order.target];
      if(g.turn.seat===t.seat || t.life!=="alive")p.orders=p.orders!.filter(x=>x!==order);
      if(t.life!=="alive" || !has(p,"镇骨"))break;
      const n=rule("equalize",5,p.hand.length,t.hand.length);
      if(n)enqueueEffects(g,n>0?drawN(t.seat,n):pay(t.seat,"镇骨",-n,[],false));
      break;
    }
  }
}
