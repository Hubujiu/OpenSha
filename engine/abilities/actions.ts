import { enqueueEffects } from "../atomic/stack.ts";
import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import { wonClash } from "./seizure.ts";
import { tactics } from "./endurance.ts";
import { cost,payment } from "./payment.ts";
import { rageOptions,chooseRage } from "./rage.ts";
import { slotOptions } from "./slots.ts";
import { canAdvise } from "./counsel.ts";
import { canClear } from "./honor.ts";
import { canPledge } from "./writ.ts";
import { canKindle } from "./strategy.ts";
import { canRaid } from "./provisions.ts";
import { challengeLord } from "./awakening.ts";
import { controls } from "./control.ts";
import type { Game,Player,Option,Effect,Use } from "../model.ts";
import type { Seat } from "../cards.ts";
import { isCaptain,spent,printed } from "./filters.ts";
import { canDuel,distance,has,publicName,threatens,responses,seatOrder } from "../rules.ts";
import { emit,pick } from "../zones.ts";
import { rule } from "../vm.ts";
import { zoneOptions } from "../use.ts";
import { canExchange } from "./economy.ts";
import { reaction } from "./reactions.ts";
import { discardOne,flag,job,label,loseOne,mark,omit,others,owned,show,targetOption,wounds } from "./jobs.ts";
import type { RankSkill,TalentJob } from "./jobs.ts";

const legalDuel=(p:Player,t:Player,name:RankSkill)=>p.hand.length && t.hand.length && !has(t,"谦节") &&
  (name!=="驱虎" || p.hp<t.hp);
const charged=(g:Game,t:Player)=>g.turn.flags.includes("强袭-"+t.seat);
const offerings=(g:Game,p:Player)=>p.hand.filter(id=>["闪","闪电"].includes(g.scenario.cards[id].name));
function recipient(g:Game,p:Player){
  if(p.general?.faction!=="群")return;
  return others(g,p).find(q=>isCaptain(g,q) && has(q,"黄天"));
}

export function activeTalents(g:Game,p:Player,out:string[]) {
  if(p.rage)rageOptions(g,p,out);
  controls(g,p,out);
  tactics(g,p,out);
  slotOptions(g,p,out);
  if(canAdvise(g,p))out.push("审时");
  if(canPledge(g,p))out.push("贞良");
  if(canClear(g,p))out.push("清侧");
  if(canRaid(g,p))out.push("飞军");
  if(canKindle(g,p))out.push("绽火");
  if(challengeLord(g,p))out.push("制霸");
  const ready=(name:string)=>has(p,name) && !spent(p,name) && !g.turn.flags.includes(name);
  for(const name of ["驱虎","天义"] as const)if(ready(name) && others(g,p).some(t=>legalDuel(p,t,name)))out.push(name);
  if(ready("强袭") && g.turn.flags.filter(f=>f.startsWith("强袭-")).length<2 && others(g,p).some(t=>!charged(g,t)))out.push("强袭");
  if(canExchange(g,p))out.push("缔盟");
  if(ready("攻心") && others(g,p).some(t=>t.hand.length))out.push("攻心");
  if(ready("业炎"))out.push("业炎");
  if(ready("魄袭") && others(g,p).some(t=>t.hand.length))out.push("魄袭");
  if(ready("成略"))out.push("成略");
  if(ready("奇谋") && p.hp>0)out.push("奇谋");
  if(ready("乱武") && others(g,p).length)out.push("乱武");
  if(!g.turn.flags.includes("黄天") && recipient(g,p) && offerings(g,p).length)out.push("黄天");
}
export function startTalent(g:Game,actor:number,name:string) {
  switch(name){
    case "无前":case "神愤":chooseRage(g,g.players[actor],name);return true;
    case "极略 · 制衡":enqueueEffects(g,{kind:"endurance",name:"制衡",actor,cards:[]});return true;
    case "极略 · 完杀":enqueueEffects(g,{kind:"endurance",name:"完杀",actor});return true;
    case "雄乱":case "决堰":case "踞襄":enqueueEffects(g,{kind:"slots",name,actor});return true;
    case "业炎":case "魄袭":enqueueEffects(g,{kind:"four",actor,name});return true;
    case "审时":enqueueEffects(g,{kind:"counsel",actor,name});return true;
    case "贞良":enqueueEffects(g,{kind:"writ",actor,name});return true;
    case "清侧":enqueueEffects(g,{kind:"honor",actor,name});return true;
    case "攻心":enqueueEffects(g,{kind:"inspection",actor,name});return true;
    case "成略":enqueueEffects(g,{kind:"study",actor,name});return true;
    case "绽火":enqueueEffects(g,{kind:"strategy",actor,name,chosen:[]});return true;
    case "飞军":enqueueEffects(g,{kind:"provision",actor,name});return true;
    case "制霸":{
      const t=challengeLord(g,g.players[actor]);
      if(!t)throw Error("Missing captain");
      enqueueEffects(g,{kind:"legacy",actor,name,target:t.seat},flag(name),show(actor,name));
      return true;
    }
    case "直谏":case "挑衅":enqueueEffects(g,{kind:"control",actor,name});return true;
    case "缔盟":enqueueEffects(g,{kind:"economy",actor,name});return true;
    case "强袭":case "黄天":case "奇谋":case "乱武":enqueueEffects(g,job(actor,name));return true;
    case "天义":case "驱虎":enqueueEffects(g,{kind:"ability",actor,name});return true;
    default:return false;
  }
}

type Faceoff=Extract<TalentJob,{name:"比点"}>;
function compareCards(g:Game,e:Faceoff) {
  const {actor,target,skill,card,other}=e;
  const p=g.players[actor], t=g.players[target];
  if(p.life!=="alive" || t.life!=="alive" || has(t,"谦节") || !p.hand.length || !t.hand.length)return;
  if(card===undefined || other===undefined) {
    const who=card===undefined?p:t;
    const options:Option[]=who.hand.map(id=>({label:label(g,id),card:id,priority:printed(g,who,id).rank,
      steps:[card===undefined?{...e,card:id}:{...e,other:id}]}));
    // The first choice is sealed in the private continuation. No event,
    // discard or hand size change reveals it before the second answer.
    pick(g,who.seat,skill+" · 拼点",options);
    return;
  }
  if(!p.hand.includes(card) || !t.hand.includes(other))throw Error("Missing comparison card");
  emit(g,{type:"reveal",actor,card});
  emit(g,{type:"reveal",actor:target,card:other});
  const left=printed(g,p,card).rank,right=printed(g,t,other).rank;
  const won=rule("rankWin",left,right);
  if(won)wonClash(g,actor,target,[card,other]);
  else if(right>left)wonClash(g,target,actor,[other,card]);
  if(skill==="天义")enqueueEffects(g,flag(won?"天义胜":"天义败"));
  if(skill==="驱虎")enqueueEffects(g,won?{kind:"ability",name:"引虎",actor,target}:wounds(target,actor));
  if(skill==="制霸" && !won)enqueueEffects(g,{kind:"legacy",name:"纳牌",actor:target,cards:[card,other]});
  if(skill==="烈刃" && won)enqueueEffects(g,{kind:"ability",name:"夺牌",actor,target});
  // Both players have committed. Resolve both moves before dispatching
  // any reaction originating from the revealed cards.
  payment(g,cost(actor,skill,[card]));
  payment(g,cost(target,skill,[other]));
}

function forceSlash(g:Game,actor:Seat) {
  const p=g.players[actor], candidates=others(g,p);
  const shortest=Math.min(...candidates.map(t=>distance(g,actor,t.seat)));
  const options:Option[]=[];
  for(const t of candidates) {
    if(!canDuel(t) || distance(g,actor,t.seat)!==shortest)continue;
    const target=t.seat;
    for(const reply of responses(g,{kind:"borrow",actor,source:actor,target}))if(reply.type==="respond") {
      const {card,as,materials}=reply;
      if(!threatens(g,p,target,card))continue;
      const use:Use={actor,target,card,as,materials};
      options.push({label:label(g,card)+" → "+publicName(t),card,target,priority:p.team===t.team?-1:1,steps:[{kind:"launch",use}]});
    }
  }
  if(!options.length)enqueueEffects(g,loseOne(actor));
  else pick(g,actor,"乱武 · 攻击近邻",[...options,{label:"失去体力",steps:[loseOne(actor)]}]);
}

export function runTalent(g:Game,e:TalentJob) {
  const {actor,name}=e,p=g.players[actor];
  if(p.life==="dead")return;
  switch(e.name){
    case "天义":case "驱虎":case "烈刃":{
      const options:Option[]=[];
      for(const t of others(g,p))if((e.target===undefined || e.target===t.seat) && legalDuel(p,t,e.name))
        options.push(targetOption(t,[show(actor,name),...(e.name==="烈刃"?[]:[flag(name)]),
          {kind:"ability",name:"比点",actor,target:t.seat,skill:e.name}]));
      if(options.length)pick(g,actor,name,[...options,omit]);
      break;
    }
    case "比点":compareCards(g,e);break;
    case "夺牌":{
      const opts=zoneOptions(g,actor,e.target,true,false);
      if(opts.length)pick(g,actor,"烈刃 · 获得牌",opts);
      break;
    }
    case "引虎":{
      const t=g.players[e.target];
      if(t.life!=="alive")break;
      const options=others(g,t).filter(q=>threatens(g,t,q.seat))
        .map(q=>targetOption(q,[wounds(t.seat,q.seat)],q.team===p.team?-1:1));
      if(options.length)pick(g,actor,"驱虎 · 指定受伤者",options);
      break;
    }
    case "乱武":{
      const jobs=seatOrder(g,actor+1).filter(s=>s!==actor).map((s):TalentJob=>({kind:"ability",name:"近攻",actor:s,target:actor}));
      pick(g,actor,name,[{label:"发动",priority:1,steps:[show(actor,name),mark(actor,name),...jobs]},omit]);
      break;
    }
    case "近攻":forceSlash(g,actor);break;
    case "奇谋":{
      const options:Option[]=[];
      for(let points=1;points<=p.hp;points++)if(rule("maySpend",p.hp,points,Number(spent(p,name)))) {
        options.push({label:"失去"+points+"点体力",priority:points<p.hp?1:-1,steps:[show(actor,name),mark(actor,name),
          atom.loseHp(actor,points),{kind:"ability",name:"负伤",actor,points}]});
      }
      pick(g,actor,name,[...options,omit]);
      break;
    }
    case "负伤":
      if(g.turn.seat===actor)for(let i=0;i<e.points;i++)applyFlag(g,atom.flag("奇谋"));
      break;
    case "强袭":{
      const options:Option[]=[];
      const weapons=owned(p).filter(id=>{
        const face=g.scenario.cards[id].effect;
        return face.kind==="equipment" && face.slot==="weapon";
      });
      for(const t of others(g,p))if(!charged(g,t)) {
        const steps=(cost:Effect)=>[show(actor,name),flag(name+"-"+t.seat),cost,wounds(actor,t.seat)];
        for(const card of weapons)options.push({card,target:t.seat,label:label(g,card)+" → "+publicName(t),priority:2,
          steps:steps(discardOne(actor,card))});
        options.push(targetOption(t,steps(loseOne(actor)),p.hp>1?1:-1,"失去体力 → "+publicName(t)));
      }
      if(options.length)pick(g,actor,name,[...options,omit]);
      break;
    }
    case "黄天":{
      const t=recipient(g,p);
      if(!t)break;
      const opts=offerings(g,p).map((card):Option=>({card,label:label(g,card),target:t.seat,priority:1,
        steps:[show(actor,name),flag(name),atom.gift(actor,t.seat,[card])]}));
      if(opts.length)pick(g,actor,name,[...opts,omit]);break;
    }
    default:reaction(g,e);
  }
}
