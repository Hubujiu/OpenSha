import { enqueueEffects } from "../atomic/stack.ts";
import {atom} from "../atomic/commands.ts";
/** The spent log is append-only. Derived skills can be reconstructed from
 * it and the initial loadout, without a second mutable set of powers. */
import type { Seat } from "../cards.ts";
import { isBlack } from "../cards.ts";
import type { Game, Player, Effect, Use, Option, Phase } from "../model.ts";
import { learned } from "./loadout.ts";
import { learnedWindows } from "../../content/training-ledgers.ts";
import { freezeData } from "../skill-dsl/data.ts";
import { recruitment } from "../atomic/queries.ts";

import { has, publicName } from "../rules.ts";
import { emit, pick, def } from "../zones.ts";
import { rule } from "../vm.ts";
import { threshold } from "./deposits.ts";
import { grow } from "../health.ts";
import { printed, isCaptain, spent, spendOnce } from "./filters.ts";
import { announce, discardOne, drawN, flag, healOne, job, label, offer, omit, others, show } from "./jobs.ts";

const {repeat,support}=freezeData(learnedWindows);

export type Legacy = {kind:"legacy";actor:Seat} & (
  {name:"屯田"|"志继"|"魂姿"|"若愚"|typeof repeat.key|"激昂"|"放权"|"凿险"} |
  {name:"制霸"|typeof support.key;target:Seat} |
  {name:"纳牌";cards:readonly number[]}
);

const lower=(target:Seat):Effect=>atom.loseMaxHp(target,1);
function eligible(p:Player,name:string,kind:number,n:number,bound=0) {
  return has(p,name) && rule("unlock",kind,Number(spent(p,name)),n,bound);
}
export function legacyPhase(g:Game,p:Player,phase:Phase){
  const actor=p.seat;
  if(phase==="prepare"){
    if(eligible(p,"志继",0,p.hand.length))enqueueEffects(g,{kind:"legacy",actor,name:"志继"});
    if(eligible(p,"魂姿",1,p.hp))enqueueEffects(g,{kind:"legacy",actor,name:"魂姿"});
    if(eligible(p,"凿险",2,p.fields?.length??0))enqueueEffects(g,{kind:"legacy",actor,name:"凿险"});
    if(isCaptain(g,p) && eligible(p,"若愚",3,p.hp,Math.min(...others(g,p).map(t=>t.hp))))
      enqueueEffects(g,{kind:"legacy",actor,name:"若愚"});
  }
  if(phase===repeat.point && g.turn.flags.includes(repeat.flag) && learned(p,repeat.key))
    enqueueEffects(g,{kind:"legacy",actor,name:repeat.key});
}

export function challengeLord(g:Game,p:Player){
  if(!p.hand.length || p.general?.faction!=="吴" || g.turn.flags.includes("制霸"))return;
  return others(g,p).find(q=>isCaptain(g,q) && has(q,"制霸") && q.hand.length);
}
export function skipPlay(g:Game,p:Player){
  if(!has(p,"放权") || g.turn.skipped.includes("play"))return false;
  const actor=p.seat;
  pick(g,actor,"放权 · 跳过出牌阶段",[
    {label:"发动",steps:[show(actor,"放权"),flag("放权"),{kind:"skip",phase:"play"},{kind:"phase",phase:"play",checked:true}]},
    {label:"正常出牌",priority:1,steps:[{kind:"phase",phase:"play",checked:true}]},
  ]);
  return true;
}

export function fervor(g:Game,p:Player,u:Use,targets:readonly Seat[]) {
  if(!targets.length)return;
  const face=def(g,u),cost=u.materials??[u.card];
  if(face.effect.kind!=="challenge" && !(face.effect.kind==="attack" && face.effect.aim==="other" &&
      cost.length && cost.every(id=>!isBlack(printed(g,p,id)))))return;
  for(const target of targets)if(target!==u.actor && has(g.players[target],"激昂"))
    enqueueEffects(g,{kind:"legacy",actor:target,name:"激昂"});
  if(has(p,"激昂"))enqueueEffects(g,{kind:"legacy",actor:u.actor,name:"激昂"});
}

export function seekAid(g:Game,p:Player) {
  if(p.seat===g.turn.seat || g.turn.flags.includes(support.flag))return;
  const t=others(g,p).find(q=>isCaptain(g,q) && learned(q,support.key) &&
    recruitment(q,true,"slash")?.value===p.general?.faction);
  if(t)enqueueEffects(g,{kind:"legacy",actor:p.seat,name:support.key,target:t.seat});
}
export function indulge(g:Game,u:Use,t:Player){
  const p=g.players[u.actor];
  if(!has(t,"享乐") || u.taxed || p.life!=="alive")return false;
  announce(g,t.seat,"享乐");
  const cost=[...p.hand,...Object.values(p.equipment)].filter(id=>g.scenario.cards[id].family==="基本");
  const opts=cost.map((card):Option=>({card,label:label(g,card),priority:1,
    steps:[discardOne(p.seat,card),{kind:"target",use:{...u,taxed:true}}]}));
  const cancel:Effect={kind:"time",point:"使用结算结束时",use:u};
  if(opts.length)pick(g,p.seat,"享乐 · 追加基本牌",[...opts,{label:"此杀无效",steps:[cancel]}]);
  else enqueueEffects(g,cancel);
  return true;
}

export function legacy(g:Game,e:Legacy) {
  const {actor,name}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "屯田":offer(g,actor,name,[{kind:"judgeStart",judge:{actor,reason:"屯田"}}]);break;
    case "志继":{
      if(!eligible(p,name,0,p.hand.length))break;
      announce(g,actor,name);
      spendOnce(p,name);
      const rewards:Option[]=[{label:"摸两张",priority:1,steps:[drawN(actor,2),lower(actor)]}];
      if(p.hp<p.maxHp)rewards.push({label:"回复",priority:p.hp<=2?2:0,steps:[healOne(actor),lower(actor)]});
      pick(g,actor,name,rewards);
      break;
    }
    case "魂姿":
      if(eligible(p,name,1,p.hp)){
        announce(g,actor,name);spendOnce(p,name);
        enqueueEffects(g,job(actor,"英魂"),lower(actor));
      }
      break;
    case "凿险":
      if(eligible(p,name,2,p.fields?.length??0)){
        announce(g,actor,name);threshold(g,p,"凿险");
      }
      break;
    case "若愚":
      if(isCaptain(g,p) && eligible(p,name,3,p.hp,Math.min(...others(g,p).map(t=>t.hp)))){
        announce(g,actor,name);spendOnce(p,name);
        grow(g,p);
        emit(g,{type:"gainMaxHp",actor,amount:1});
        enqueueEffects(g,healOne(actor));
      }
      break;
    case repeat.key:
      if(learned(p,e.name))enqueueEffects(g,{kind:"skill",actor,name});
      break;
    case "激昂":offer(g,actor,name,[drawN(actor,1)]);break;
    case "放权":{
      if(!g.turn.flags.includes(name) || !p.hand.length)break;
      const opts:Option[]=[];
      for(const card of p.hand)for(const t of others(g,p))opts.push({card,target:t.seat,
        label:label(g,card)+" → "+publicName(t),priority:t.team===p.team?2:-1,
        steps:[discardOne(actor,card),atom.extraTurn(t.seat)]});
      if(opts.length)pick(g,actor,"放权 · 指定额外回合",[...opts,omit]);
      break;
    }
    case support.key:
      if(!g.turn.flags.includes(support.flag) && g.players[e.target].life==="alive")
        offer(g,actor,support.key,[flag(support.flag),drawN(e.target,support.draw)],p.team===g.players[e.target].team?1:-1);
      break;
    case "制霸":{
      const t=g.players[e.target];
      if(!p.hand.length || !t.hand.length || t.life!=="alive" || !isCaptain(g,t))break;
      const duel:Effect={kind:"ability",actor,target:t.seat,name:"比点",skill:"制霸"};
      if(spent(t,"魂姿"))pick(g,t.seat,"制霸 · 应战",[
        {label:"拼点",priority:1,steps:[duel]},{label:"拒绝",steps:[]},
      ]);
      else enqueueEffects(g,duel);
      break;
    }
    case "纳牌":{
      const available=e.cards.filter(card=>g.discardPile.includes(card));
      if(available.length)offer(g,actor,"制霸",available.map(card=>({kind:"ability",name:"拾取",actor,card})));
      break;
    }
    default:e satisfies never;
  }
}
