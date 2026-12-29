import { enqueueEffects } from "../atomic/stack.ts";
import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat } from "../cards.ts";
import type { DamageEffect,Game,Player,Use,Option,Effect } from "../model.ts";
import { isCaptain } from "./filters.ts";
import { has,publicName,seatOrder,threatens,turnLimit } from "../rules.ts";
import { pick,def } from "../zones.ts";
import { zoneOptions } from "../use.ts";
import { announce,drawN,flag,label,offer,omit,others,show,targetOption,wounds } from "./jobs.ts";
import { rule } from "../vm.ts";

export type Authority={kind:"authority";actor:Seat} & (
  {name:"伪帝";left:number;used:readonly Seat[]} |
  {name:"溃诛";n:number} |
  {name:"点选";mode:"draw"|"damage";left:number;chosen:readonly Seat[]} |
  {name:"立军";cards:readonly number[];lord:Seat} |
  {name:"增援";target:Seat}
);

/** Each weight can be used once. Descending order is essential. Budgets
 * are bounded by the physical deck. An impossible sum costs no prompts. */
export function canCover(weights:readonly number[],amount:number) {
  // Treat each negative seat as selected by default. Paying its absolute
  // weight then removes that seat. The same bounded DP handles both signs.
  if(!Number.isSafeInteger(amount) || !weights.every(Number.isSafeInteger))return false;
  let capacity=0;
  for(const hp of weights){
    if(hp<0)amount-=hp;
    capacity+=Math.abs(hp);
  }
  if(amount<0 || amount>capacity)return false;
  const reachable=new Uint8Array(amount+1);
  reachable[0]=1;
  for(const hp of weights){
    const n=Math.abs(hp);
    for(let left=amount;left>=n;--left)if(reachable[left-n])reachable[left]=1;
  }
  return !!reachable[amount];
}

function outside(g:Game,p:Player,t:Player) {
  return p!==t && t.life==="alive" && !threatens(g,t,p.seat);
}

export function preventedByRange(g:Game,e:DamageEffect){
  if(e.source!==g.turn.seat || g.turn.phase!=="play")return false;
  const p=g.players[e.source];
  if(!has(p,"掣政") || !outside(g,p,g.players[e.target]))return false;
  announce(g,p.seat,"掣政");
  return true;
}

export function afterPlay(g:Game,p:Player){
  const actor=p.seat;
  if(has(p,"庸肆")){
    const harm=g.turn.harm??0;
    if(!harm){
      const n=rule("refill",p.hp,p.maxHp,p.hand.length);
      if(n)enqueueEffects(g,drawN(actor,n),show(actor,"庸肆"));
    }else if(harm>1){
      applyFlag(g,atom.flag("庸肆"));
      announce(g,actor,"庸肆");
    }
  }
  if(has(p,"掣政")){
    const distant=others(g,p).filter(t=>outside(g,p,t));
    if((g.turn.played??0)>=distant.length)return;
    const options=distant.flatMap(t=>zoneOptions(g,actor,t.seat,false,false).map(o=>({
      ...o,target:t.seat,label:publicName(t)+" · "+o.label,priority:t.team===p.team?-1:1,
      steps:[show(actor,"掣政"),...o.steps],
    })));
    if(options.length)pick(g,actor,"掣政",options);
  }
}
export function beforeDiscard(g:Game,p:Player){
  if(!has(p,"伪帝") || !isCaptain(g,p))return;
  const left=Math.max(0,p.hand.length-turnLimit(g,p));
  if(left)enqueueEffects(g,{kind:"authority",actor:p.seat,name:"伪帝",left,used:[]});
}
export function afterPaymentPhase(g:Game,p:Player){
  const n=g.turn.scraps?.length??0;
  if((g.turn.compulsory??0)>=2 && has(p,"琴音"))enqueueEffects(g,{kind:"four",actor:p.seat,name:"琴音"});
  if(n && has(p,"溃诛"))enqueueEffects(g,{kind:"authority",actor:p.seat,name:"溃诛",n});
}
export function afterStrike(g:Game,p:Player,u:Use){
  if(p.seat!==g.turn.seat || g.turn.phase!=="play" || p.general?.faction!=="吴" ||
      g.turn.flags.includes("立军"))return;
  const e=def(g,u).effect;
  if(e.kind!=="attack" || e.aim!=="other")return;
  const lord=others(g,p).find(t=>isCaptain(g,t) && has(t,"立军"));
  if(lord)enqueueEffects(g,{kind:"authority",name:"立军",actor:p.seat,lord:lord.seat,cards:u.materials??[u.card]});
}

function group(g:Game,p:Player,mode:"draw"|"damage",left:number,chosen:readonly Seat[]){
  const actor=p.seat;
  const pool=g.players.filter(t=>t.life==="alive" && !chosen.includes(t.seat));
  const finish=():Effect[]=>[show(actor,"溃诛"),...seatOrder(g,actor).filter(t=>chosen.includes(t))
    .map(t=>mode==="draw"?drawN(t,1):wounds(actor,t))];
  if(mode==="draw" && (!left || !pool.length)){
    enqueueEffects(g,...finish().reverse());
    return;
  }
  const opts:Option[]=[];
  for(const t of pool){
    const rest=left-(mode==="draw"?1:t.hp);
    if(mode==="damage" && (rest<0 || !canCover(pool.filter(q=>q!==t).map(q=>q.hp),rest)))continue;
    opts.push(targetOption(t,[{kind:"authority",actor,name:"点选",mode,left:rest,chosen:[...chosen,t.seat]}],
      (mode==="draw")===(p.team===t.team)?2:-1));
  }
  if(!left && !opts.length){enqueueEffects(g,...finish().reverse());return}
  if((!left || mode==="draw") && chosen.length)opts.push({label:"确定",steps:finish()});
  if(!chosen.length)opts.push(omit);
  if(!opts.length)throw Error("Unpayable selection");
  pick(g,actor,"溃诛 · "+(mode==="draw"?"还可选 ":"剩余体力 ")+left,opts);
}

export function authority(g:Game,e:Authority){
  const {actor,name}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "伪帝":{
      const opts:Option[]=[];
      if(!e.left || !has(p,e.name))return;
      for(const t of others(g,p)){
        if(t.general?.faction!=="群" || e.used.includes(t.seat))continue;
        for(const card of p.hand)opts.push({
          label:label(g,card)+" → "+publicName(t),target:t.seat,card,priority:t.team===p.team?1:-1,
          steps:[show(actor,name),atom.gift(actor,t.seat,[card]),
            {...e,left:e.left-1,used:[...e.used,t.seat]}],
        });
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    }
    case "溃诛":{
      const opts:Option[]=[{label:"摸牌",priority:1,steps:[
        {kind:"authority",actor,name:"点选",mode:"draw",left:e.n,chosen:[]}]}];
      if(canCover(g.players.filter(t=>t.life==="alive").map(t=>t.hp),e.n))
        opts.push({label:"伤害",priority:1,steps:[
          {kind:"authority",actor,name:"点选",mode:"damage",left:e.n,chosen:[]}]});
      pick(g,actor,name,[...opts,omit]);
      break;
    }
    case "点选":group(g,p,e.mode,e.left,e.chosen);break;
    case "立军":{
      const t=g.players[e.lord],cards=e.cards.filter(id=>g.resolving.includes(id));
      if(!cards.length || t.life!=="alive" || !has(t,e.name) || g.turn.flags.includes(name))return;
      offer(g,actor,name,[flag(name),...cards.map((card):Effect=>atom.claim(e.lord,card)),
        {kind:"authority",actor:t.seat,name:"增援",target:actor}],p.team===t.team?1:-1);
      break;
    }
    case "增援":
      if(g.players[e.target].life==="alive")
        pick(g,actor,"立军 · 增援",[{label:"摸一张并增加出杀次数",priority:1,steps:[flag("增援"),drawN(e.target,1)]},omit]);
      break;
  }
}
