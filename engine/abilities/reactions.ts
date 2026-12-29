import {trainingDecisions as account} from "./decisions.ts";
import { enqueueEffects } from "../atomic/stack.ts";
import {suspend} from "../atomic/continuations.ts";
import {hostStatus} from "../atomic/status-boundaries.ts";
import {applyDraw,applyHeal,recoverDiscard} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import { endWeather } from "./weather.ts";
import { invite } from "./masks.ts";
import { stringsPhase } from "./strings.ts";
import { provisionPhase } from "./provisions.ts";
import { legacyPhase } from "./awakening.ts";
import { controlPhase } from "./control.ts";
import type { DamageEffect,Game,Option,Effect,Player,Use,Phase } from "../model.ts";
import { credit } from "./invasion.ts";
import { distance,has,publicName } from "../rules.ts";
import {hostCards} from "../atomic/card-boundaries.ts";
import {pick} from "../zones.ts";
import { rule } from "../vm.ts";
import { isCaptain,printed,spent,spendOnce } from "./filters.ts";
import { announce,discardOne,drawN,each,healOne,job,label,loseOne,offer,omit,others,owned,show,targetOption,wounds } from "./jobs.ts";
import type { TalentJob } from "./jobs.ts";

export function specialPhase(g:Game,p:Player,phase:Phase){
  legacyPhase(g,p,phase);
  if(phase==="play" && has(p,"摧克"))enqueueEffects(g,{kind:"strategy",actor:p.seat,name:"摧克"});
  if(phase==="prepare" && has(p,account.unlock.key))enqueueEffects(g,{kind:"endurance",actor:p.seat,name:account.unlock.key});
  if(phase==="play" && has(p,"龙怒"))enqueueEffects(g,{kind:"chain",actor:p.seat,name:"龙怒"});
  if(phase==="prepare" && has(p,"破势"))enqueueEffects(g,{kind:"slots",actor:p.seat,name:"破势"});
  if(phase==="prepare" && has(p,"鸿举"))enqueueEffects(g,{kind:"honor",actor:p.seat,name:"鸿举"});
  if(phase==="end" && has(p,"明任"))enqueueEffects(g,{kind:"writ",actor:p.seat,name:"易任"});
  controlPhase(g,p,phase);
  provisionPhase(g,p,phase);
  stringsPhase(g,p,phase);
  if(phase==="end" && has(p,"罪论"))enqueueEffects(g,{kind:"inquiry",actor:p.seat,name:"罪论"});
  if(phase==="end"){
    endWeather(g,p);
    if(has(p,"结营"))enqueueEffects(g,{kind:"chain",actor:p.seat,name:"结营"});
    if(has(p,"劫营"))enqueueEffects(g,{kind:"camp",actor:p.seat});
    if(has(p,"崩坏"))enqueueEffects(g,job(p.seat,"崩坏"));
    if(has(p,"据守"))enqueueEffects(g,job(p.seat,"据守"));
  }else if(phase==="prepare" && has(p,"英魂"))enqueueEffects(g,job(p.seat,"英魂"));
}
export function skippedPhase(g:Game,p:Player,phase:Phase) {
  if(phase==="draw")each(g,"截辎",owner=>{
    if(owner!==p)enqueueEffects(g,drawN(owner.seat,1),show(owner.seat,"截辎"));
  });
}
export function wounded(g:Game,e:DamageEffect,damage:number){
  const {source,target}=e, victim=g.players[target];
  credit(g,e,damage);
  if(g.masks)invite(g,victim,damage);
  if(e.slash)each(g,"悲歌",owner=>enqueueEffects(g,{kind:"maneuver",actor:owner.seat,name:"悲歌",target,source}));
  if(has(victim,"归心"))enqueueEffects(g,{kind:"tribute",actor:target,left:damage});
  if(has(victim,"放逐"))enqueueEffects(g,{kind:"economy",actor:target,name:"放逐"});
  if(has(victim,"节命"))enqueueEffects(g,{kind:"ability",name:"节命",actor:target,left:damage});
  if(source===null)return;
  if(source!==target && has(victim,"审时") && victim.yin)
    enqueueEffects(g,{kind:"counsel",name:"察看",actor:target,target:source});
  const dealer=g.players[source];
  if(has(dealer,"烈刃") && e.slash && !e.propagated && dealer!==victim)
    enqueueEffects(g,{kind:"ability",name:"烈刃",actor:source,target});
  if(has(dealer,"狂骨") && distance(g,source,target)<=1)
    enqueueEffects(g,{kind:"ability",name:"狂骨",actor:source,left:damage});
  if(dealer.general?.faction==="群")each(g,"暴虐",owner=>{
    if(dealer!==owner && isCaptain(g,owner))
      enqueueEffects(g,{kind:"ability",name:"暴虐",actor:source,target:owner.seat});
  });
}
export function allowRevival(g:Game,p:Player){
  if(has(p,"涅槃") && !spent(p,"涅槃"))enqueueEffects(g,job(p.seat,"涅槃"));
}
export function lightning(g:Game,p:Player) {
  if(has(p,"雷击"))enqueueEffects(g,job(p.seat,"雷击"));
}

export function transferWound(g:Game,hit:DamageEffect){
  const {target:actor}=hit, p=g.players[actor];
  if(p.life!=="alive" || !has(p,"天香") || !hit.damage)return false;
  const options:Option[]=[];
  for(const card of p.hand)if(printed(g,p,card).suit==="♥")for(const t of others(g,p)){
    const target=t.seat;
    options.push({card,target,label:label(g,card)+" → "+publicName(t),priority:t.team!==p.team?1:-1,
      steps:[show(actor,"天香"),discardOne(actor,card),{kind:"ability",name:"转移",actor,card,target,source:hit.source}]});
  }
  if(!options.length)return false;
  pick(g,actor,"天香 · 转移伤害",[...options,{label:"承受",steps:[suspend.applyDamage(hit,"accepted")]}]);
  return true;
}

export function bow(g:Game,u:Use,t:Player) {
  const p=g.players[u.actor], actor=p.seat;
  if(!has(p,"烈弓") || u.checkedBow || p.life!=="alive")return false;
  const boost=t.hp>=p.hp, lock=t.hand.length<=p.hand.length;
  if(!boost && !lock)return false;
  const next={...u,checkedBow:true};
  pick(g,actor,"烈弓",[{label:[lock?"不可响应":"",boost?"伤害加一":""].filter(Boolean).join(" · "),priority:1,
    steps:[show(actor,"烈弓"),{kind:"target",use:{...next,unanswerable:lock,bonus:(u.bonus??0)+Number(boost)}}]},
    {label:"放弃",steps:[{kind:"target",use:next}]}]);
  return true;
}

function refill(g:Game,t:Player){
  return rule("refill",5,t.maxHp,t.hand.length);
}

export function reaction(g:Game,e:TalentJob) {
  const {actor,name}=e, p=g.players[actor];
  if(p.life==="dead")return;
  switch(e.name) {
    case "消耗":spendOnce(p,e.skill);break;
    case "翻面":
      hostStatus(g,actor,"trainingFlip");
      break;
    case "涅槃":
      if(p.life==="dying" && !spent(p,name))offer(g,actor,name,[job(actor,"复原")]);
      break;
    case "复原":
      if(p.life!=="dying")break;
      spendOnce(p,"涅槃");
      hostCards(g,"trainingRescue",actor);
      hostStatus(g,actor,"trainingRescue");
      applyDraw(g,atom.draw(p.seat,3));
      applyHeal(g,atom.heal(p.seat,rule("refill",3,p.maxHp,p.hp)));
      break;
    case "暴虐":
      if(g.players[e.target].life==="alive" && g.players[e.target].hp<g.players[e.target].maxHp)
        offer(g,actor,name,[{kind:"judgeStart",judge:{actor,source:e.target,reason:"暴虐"}}]);
      break;
    case "雷击":{
      const options=others(g,p).map(t=>targetOption(t,[show(actor,name),
        {kind:"judgeStart",judge:{actor:t.seat,reason:"雷击",source:actor}}],p.team===t.team?-1:1));
      if(options.length)pick(g,actor,name,[...options,omit]);
      break;
    }
    case "转移":{
      const {target,card,source}=e;
      if(g.players[target].life!=="alive")break;
      pick(g,actor,"天香 · 结算",[
        {label:"伤害后补牌",steps:[wounds(source,target),job(target,"息伤")]},
        {label:"失去体力并得牌",steps:[loseOne(target),{kind:"ability",name:"拾取",actor:target,card}]}]);
      break;
    }
    case "拾取":
      recoverDiscard(g,p.seat,e.card);
      break;
    case "息伤":applyDraw(g,atom.draw(p.seat,Math.min(5,p.maxHp-p.hp)));break;
    case "据守":offer(g,actor,name,[drawN(actor,3),job(actor,"翻面")]);break;
    case "崩坏":
      if(!others(g,p).some(t=>p.hp>t.hp))break;
      announce(g,actor,name);
      pick(g,actor,name,[
        {label:"失去一点体力",steps:[loseOne(actor)]},
        {label:"减一点体力上限",priority:p.hp<p.maxHp?1:-1,steps:[atom.loseMaxHp(actor,1)]}]);
      break;
    case "节命":{
      if(e.left>1)enqueueEffects(g,{...e,left:e.left-1});
      const options=g.players.filter(t=>t.life==="alive").map(t=>targetOption(t,[
        show(actor,name),drawN(t.seat,refill(g,t))],t.team===p.team?refill(g,t):-1));
      pick(g,actor,name,[...options,omit]);break;
    }
    case "狂骨":{
      if(e.left>1)enqueueEffects(g,{...e,left:e.left-1});
      const options:Option[]=[{label:"摸一张",priority:1,steps:[show(actor,name),drawN(actor,1)]}];
      if(p.hp<p.maxHp)options.push({label:"回复",priority:2,steps:[show(actor,name),healOne(actor)]});
      pick(g,actor,name,[...options,omit]);break;
    }
    case "英魂":{
      const lost=p.maxHp-p.hp;
      if(lost<1)break;
      const choices:Option[]=[];
      for(const t of others(g,p))for(const n of lost===1?[1]:[lost,1]){
        const left=lost-n+1;
        choices.push(targetOption(t,[show(actor,name),drawN(t.seat,n),{kind:"ability",actor:t.seat,left,name:"强制弃牌"}],
          t.team===p.team?n-left:left-n,publicName(t)+" · 摸"+n+"弃"+left));
      }
      if(choices.length)pick(g,actor,name,[...choices,omit]);break;
    }
    case "强制弃牌":{
      const ids=owned(p);
      if(!ids.length || e.left<=0)break;
      const steps=(card:number):Effect[]=>[discardOne(actor,card),{...e,left:e.left-1}];
      pick(g,actor,"弃牌 · 余"+e.left,ids.map(card=>({label:label(g,card),card,steps:steps(card)})));
      break;
    }
    default:throw Error("Missing reaction "+name);
  }
}
