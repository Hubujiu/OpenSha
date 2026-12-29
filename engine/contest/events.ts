import {hostStatus} from "../atomic/status-boundaries.ts";
import {talents} from "../abilities/acquisition.ts";
import {announceSkill,applyDraw,applyFlag,applyHeal} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import {fieldQuota} from "../skill-dsl/field-book.ts";
import { muted } from "../abilities/loadout.ts";
import { cost } from "../abilities/payment.ts";
import { nourished } from "../abilities/provisions.ts";
import { canGift } from "../ruleset/permissions.ts";
import { queryEvent,resolveQuery } from "../ruleset/core.ts";
import type {DamageEffect,Game,Option,Player,Use} from "../model.ts";
import type { Seat } from "../cards.ts";
import type { ContestEffect } from "./types.ts";
import { planFor } from "./types.ts";
import {emit,pick,shuffle,clearZones,def} from "../zones.ts";
import { zoneOptions } from "../use.ts";
import { deck, hand, move, receive, table, trash } from "../movement.ts";
import { coordinate, gridDistance, reachable } from "./grid.ts";
export { coordinate, gridDistance, reachable } from "./grid.ts";
import { raid } from "./verdict.ts";
import { extendedAttack } from "../abilities/filters.ts";
import { rule } from "../vm.ts";

const skip:Option={label:"放弃",steps:[]};
const nameOf=(g:Game,s:number)=>g.players[s].concealed ? (s+1)+"号位" : g.players[s].general?.name;
const log=(g:Game,actor:number,name:string)=>announceSkill(g,atom.announce(actor,name));

export function isLord(g:Game,p:Player) {
  if(g.scenario.training)return g.scenario.training.captain===p.seat;
  return p.role==="主公" && (!g.contest || g.contest.visible[p.seat]);
}
export function isHost(g:Game,s:Seat) {
  const k=g.scenario.contest;
  return (k==="landlord" || k==="allies" || k==="auction") && g.first===s;
}
export function exhausted(g:Game) {
  return g.scenario.contest==="pact" && g.turn.round>=11;
}
export function adapt(g:Game,p:Player,materials:readonly number[]) {
  const flag="应变-"+p.seat;
  if(g.scenario.contest!=="adaptive" || !p.hand.length || !p.hand.every(id=>materials.includes(id)) ||
    g.turn.flags.includes(flag))return;
  applyFlag(g,atom.flag(flag));
  g.stack.push(atom.draw(p.seat,1),atom.announce(p.seat,"应变"));
}
export function attackBudget(g:Game) {
  const extra=g.contest && g.first===g.turn.seat?planFor(g.scenario.contest!).hostAttack:0;
  return fieldQuota(g.turn.flags,g.turn.phase==="play",g.scenario.attackLimit+extra+Number(g.scenario.contest==="surge")+
    (g.scenario.training?extendedAttack(g):0));
}
export function openingDraw(g:Game) {
  const k=g.scenario.contest;
  if(g.scenario.training){
    const p=g.players[g.turn.seat];
    return g.scenario.drawCount+Number(g.camp?.holder===p.seat)+Number(nourished(g,p))+Number(!muted(p) && !!p.spent?.includes("魂姿"));
  }
  return g.scenario.drawCount-Number(g.turn.number===1 && k!==undefined && planFor(k).slowStart);
}

/** The printed cap is three. A modifier applies once per gain, before
 * committing the public counter. No recursive event can grow it. */
function charge(g:Game,seat:Seat,n:number) {
  const cap=resolveQuery(g,queryEvent("@maxCharge",seat,null,3),0,255);
  const c=g.contest!;
  c.rage[seat]=Math.min(cap,c.rage[seat]+n);
}
export function beginContestTurn(g:Game,p:Player) {
  const c=g.contest!, key=g.scenario.contest!, s=p.seat;
  if(key==="stratagem")charge(g,s,1);
  if(planFor(key).hidden && !c.visible[s]) {
    c.visible[s]=true;
    p.concealed=false;
    log(g,s,"亮将");
  }
}
export function contestPhase(g:Game,p:Player) {
  const c=g.contest!, actor=p.seat, plan=planFor(g.scenario.contest!);
  if(g.turn.phase==="prepare") {
    if(g.first===actor && plan.hostDraw) {log(g,actor,isHost(g,actor)?"跋扈":"备战");applyDraw(g,atom.draw(p.seat,plan.hostDraw));}
    if(g.scenario.contest==="surge") {
      applyDraw(g,atom.draw(p.seat,1));
      if(c.bonus===4) for(const kind of ["基本","锦囊"]) {
        const match=(id:number)=>g.scenario.cards[id].family===kind;
        const stock=g.drawPile.some(match)?g.drawPile:g.discardPile;
        const i=stock.findLastIndex(match);
        if(i===-1)continue;
        const [id]=stock.splice(i,1);
        if(stock===g.discardPile)move(g,id,trash,deck);
        receive(g,p,id,deck);
        emit(g,{type:"draw",actor,amount:1});
      }
    }
    if(g.scenario.contest==="stratagem" && g.turn.round>=3 && p.role==="主公" && !c.visible[actor])
      g.stack.push({kind:"unveil",actor});
  }
  if(g.turn.phase==="judge" && isHost(g,actor) && p.hand.length>=2 && p.delays.length)
    g.stack.push({kind:"clearDelay",actor,cards:[]});
  if(g.turn.phase==="end") {
    if(plan.quietRounds) {
      const amount=rule("fatigue",g.turn.round,c.lastDeployment,plan.quietRounds);
      if(amount) {
        log(g,actor,"久战 · "+amount);
        g.stack.push(atom.loseHp(actor,amount));
      }
    }
    if(c.bonus===1)for(const q of g.players) if(q.life==="alive")applyDraw(g,atom.draw(q.seat,1));
    if(g.scenario.contest==="siege" && g.turn.round>=15)
      g.stack.push(atom.loseHp(actor,1));
  }
}

/** Decline leaves the exact pending hit, including propagation and armor,
 * intact. Loss of life and loss of maximum health never enter this hook. */
export function blockHit(g:Game,e:DamageEffect) {
  const c=g.contest!, p=g.players[e.target], s=e.source;
  if(!c.bonds || p.life!=="alive" || !e.damage)return false;
  if(g.scenario.contest==="siege" && s!==null && s!==p.seat && g.players[s].team===p.team) {
    c.bonds--;
    log(g,p.seat,"同袍 · 余"+c.bonds);
    return true;
  }
  if(g.scenario.contest==="pact" && g.first===p.seat) {
    pick(g,p.seat,"守契 · 抵挡本次伤害",[
      {label:"消耗守契",priority:e.damage>1 || p.hp<=2 ? 2 : -1,steps:[{kind:"ward",actor:p.seat}]},
      {label:"承受",steps:[{kind:"applyDamage",hit:e,accepted:true}]}]);
    return true;
  }
  return false;
}

/** In a pact the ally can support one actively played attack or heal.
 * Resolve the choice before computing the targets so every target sees
 * the same bonus and only one copy of the ally's card is paid. */
export function askSupport(g:Game,u:Use) {
  const owner=g.players[u.actor], other=g.players.find(p=>p!==owner && p.team===owner.team && p.life==="alive");
  if(!other)return false;
  const face=def(g,u), attack=face.effect.kind==="attack" && face.effect.aim==="other";
  if(!attack && face.name!=="桃")return false;
  const actor=other.seat;
  const options:Option[]=other.hand.filter(id=>g.scenario.cards[id].name===face.name).map(card=>({
    label:face.name,card,priority:attack && u.target!==actor ? 2 : -1,
    steps:[atom.announce(actor,"同契"),atom.discard(actor,card),
      {kind:"commitPlay",use:attack?{...u,bonus:1}:u},...(!attack?[atom.draw(u.actor,2)]:[])]}));
  if(!options.length)return false;
  pick(g,actor,"同契 · 弃"+face.name+(attack?"助攻增伤":"令同伴摸两张"),[
    ...options,{label:"放弃",steps:[{kind:"commitPlay",use:u}]}]);
  return true;
}

export function contestDamage(g:Game,p:Player,source:Seat|null,amount:number) {
  const c=g.contest!, actor=p.seat, attacker=source===null ? undefined : g.players[source];
  switch(g.scenario.contest) {
    case "race":
      if(attacker) raid(g,p,attacker);
      break;
    case "surge":{
      c.damage+=amount;
      while(c.stage<2 && c.damage>=(c.stage===0?3:8)) {
        c.stage++;
        for(const s of c.order.slice().reverse()) g.stack.push({kind:"mission",actor:s});
      }
      break;
    }
    case "stratagem":
      charge(g,actor,amount);
      if(attacker && source!==actor && c.rage[attacker.seat] && !c.visible[actor] && !c.intel[attacker.seat][actor])
        g.stack.push({kind:"recon",actor:attacker.seat,target:actor});
      break;
  }
}

/** Handle the one-time reveal before soliciting other players' peaches. */
export function revealDying(g:Game,p:Player) {
  if(g.scenario.contest!=="stratagem") return;
  const c=g.contest!, actor=p.seat;
  if(p.role==="主公" && !c.visible[actor]) contestEffect(g,{kind:"unveil",actor});
  else if(c.disguise===actor && !c.spared) {
    c.spared=true;
    if(c.rage[actor]>=2 && g.players.every(q=>q.life!=="dead")) {
      clearZones(g,p);
      hostStatus(g,actor,"contestRescue");
      applyHeal(g,atom.heal(p.seat,2-p.hp));
      applyDraw(g,atom.draw(p.seat,3));
      log(g,actor,"脱身");
    }
  }
}

export function contestActions(g:Game,p:Player) {
  const c=g.contest!, actor=p.seat;
  const ready=(key:string)=>!g.turn.flags.includes(key);
  if(planFor(g.scenario.contest!).grid)return ready("行军") && reachable(g,actor).length ? ["行军"] : [];
  switch(g.scenario.contest) {
    case "stratagem":return ready("蓄锐") && g.turn.round>=2 && c.rage[actor]>0 ? ["蓄锐"] : [];
    case "allies":if(p.seat===g.first) return tradePartners(g,p).length ? ["强易"] : [];
      return ready("协力") && p.hand.some(id=>canGift(g,actor,id)) &&
      g.players.some(t=>t!==p && t.team===p.team && t.life==="alive") ? ["协力"] : [];
    default:return [];
  }
}

export function contestActivation(g:Game,actor:Seat,name:string):boolean {
  if(name==="行军") g.stack.push({kind:"march",actor});
  else if(name==="强易") g.stack.push({kind:"trade",actor});
  else if(name==="蓄锐") g.stack.push({kind:"charge",actor});
  else if(name==="协力") {
    const t=g.players.find(p=>p.seat!==actor && p.team===g.players[actor].team && p.life==="alive");
    if(!t) return false;
    g.stack.push({kind:"supply",actor,target:t.seat});
  } else return false;
  return true;
}

function tradePartners(g:Game,owner:Player) {
  return g.players.filter(q=>q!==owner && q.life==="alive" && !g.contest!.exchanges.includes(q.seat)
    && (q.hand.length || Object.keys(q.equipment).length));
}

function trade(g:Game,e:Extract<ContestEffect,{kind:"trade"}>) {
  const {actor,target,count,taken=0,returns=[]}=e, owner=g.players[actor];
  const options:Option[]=[];
  if(target===undefined) {
    for(const q of tradePartners(g,owner)) {
      const max=Math.min(2,q.hand.length+Object.keys(q.equipment).length);
      for(let i=1;i<=max;i++) options.push({label:nameOf(g,q.seat)+" · "+i+" 张",target:q.seat,priority:i,
        steps:[{...e,target:q.seat,count:i}]});
    }
    return pick(g,actor,"强易 · 与谁交换",[...options,skip]);
  }
  if(!taken) {
    g.contest!.exchanges.push(target);
    log(g,actor,"强易");
  }
  const choices=zoneOptions(g,actor,target,true,false);
  if(taken<count! && choices.length) {
    for(const o of choices)options.push({...o,steps:[...o.steps,{...e,taken:taken+1}]});
    return pick(g,actor,"强易 · 获得 "+(taken+1)+"/"+count,options);
  }
  for(const card of owner.hand)if(!returns.includes(card)){
    const cards=[...returns,card];
    const priority=["闪","桃","无懈可击"].includes(g.scenario.cards[card].name)?-1:1;
    options.push({label:g.scenario.cards[card].name,card,priority,
      steps:cards.length<Math.min(taken,owner.hand.length)?[{...e,returns:cards}]:[atom.gift(actor,target,cards)]});
  }
  if(options.length)pick(g,actor,"强易 · 交还 "+(returns.length+1)+"/"+taken,options);
}

export function contestEffect(g:Game,e:ContestEffect) {
  const c=g.contest!, {actor}=e,p=g.players[actor];
  if(p.life==="dead") return;
  switch(e.kind) {
    case "trade":return trade(g,e);
    case "ward":
      c.bonds--;
      log(g,actor,"守契");
      break;
    case "redraw":{
      if(!e.agreed) {
        const weak=!p.hand.some(id=>["杀","闪","桃"].includes(g.scenario.cards[id].name));
        pick(g,actor,"置换起手牌",[{label:"保留",steps:[]},
          {label:"全部换一次",priority:weak?1:-1,steps:[{...e,agreed:true}]}]);
        break;
      }
      const old=p.hand;
      p.hand=[];
      for(const id of old) move(g,id,hand(actor),table);
      applyDraw(g,atom.draw(p.seat,old.length));
      for(const id of old) {
        move(g,id,table,deck);
        g.drawPile.push(id);
      }
      shuffle(g,g.drawPile);
      log(g,actor,"换牌");
      break;
    }
    case "support":{
      const options:Option[]=[{label:"摸"+e.amount+"张牌",priority:1,steps:[atom.draw(actor,e.amount)]}];
      if(e.recover && p.hp<p.maxHp) options.push({label:"回复一点体力",priority:p.hp<=1?3:0,steps:[atom.heal(actor,1)]});
      pick(g,actor,"同伴阵亡",[...options,skip]);
      break;
    }
    case "clearDelay":{
      const costs=e.cards;
      if(costs.length<2) {
        const options:Option[]=p.hand.filter(id=>!costs.includes(id)).map(card=>({
          label:g.scenario.cards[card].name,card,priority:1,steps:[{...e,cards:[...costs,card]}]}));
        pick(g,actor,"飞扬 · 选两张手牌（"+costs.length+"/2）",[...options,skip]);
      } else {
        const options:Option[]=p.delays.map(({card,as})=>({
          label:as??g.scenario.cards[card].name,card,priority:1,
          steps:[atom.announce(actor,"飞扬"),cost(actor,"飞扬",costs),atom.discard(actor,card)]}));
        pick(g,actor,"飞扬 · 弃置判定牌",[...options,skip]);
      }
      break;
    }
    case "mission":{
      const available=talents.filter(t=>!p.general?.skills.includes(t) && !e.choices?.includes(t));
      shuffle(g,available);
      const choices=available.slice(0,3);
      const options:Option[]=choices.map(name=>({label:name,priority:1,steps:[{kind:"talent",actor,name}]}));
      if(!e.refreshed && !c.rage[actor]) options.push({label:"重选一次",steps:[{...e,choices,refreshed:true}]});
      if(e.refreshed)c.rage[actor]=1;
      pick(g,actor,"烽火 · 择技并摸两张牌",options);
      break;
    }
    case "talent":
      if(!p.general||!talents.includes(e.name)||p.general.skills.includes(e.name))
        throw Error("Unbound contest talent");
      p.general={...p.general!,skills:[...p.general!.skills,e.name]};
      log(g,actor,"领悟 · "+e.name);
      applyDraw(g,atom.draw(p.seat,2));
      break;
    case "unveil":
      if(!c.visible[actor]) {
        c.visible[actor]=true;
        log(g,actor,"亮明主公");
        applyHeal(g,atom.heal(p.seat,1));
        applyDraw(g,atom.draw(p.seat,1));
      }
      break;
    case "recon":{
      const q=g.players[e.target];
      if(!c.rage[actor] || c.visible[q.seat] || c.intel[actor][q.seat]) break;
      if(!e.agreed) {
        pick(g,actor,"查探 · "+nameOf(g,q.seat),[{label:"消耗一点怒气",priority:1,steps:[{...e,agreed:true}]},skip]);
        break;
      }
      c.rage[actor]--;
      c.intel[actor][q.seat]=p.role==="内奸" ? q.role! : q.seat===c.disguise ? "敌方" :
        q.role==="内奸" || p.team===q.team ? "同伴" : "敌方";
      log(g,actor,"查探");
      break;
    }
    case "charge":
      c.rage[actor]--;
      applyFlag(g,atom.flag("蓄锐"));
      log(g,actor,"蓄锐");
      break;
    case "march":{
      if(e.cell!=null) {
        c.cells[actor]=e.cell;
        applyFlag(g,atom.flag("行军"));
        log(g,actor,"行军至 "+coordinate(e.cell));
        break;
      }
      const enemies=g.players.filter(q=>q.team!==p.team && q.life==="alive");
      const options:Option[]=reachable(g,actor).map(cell=>({
        cell,label:coordinate(cell),
        // All enemies can be waiting to deploy. Keep passing preferable and the score JSON-safe.
        priority:enemies.length ? 10-Math.min(...enemies.map(q=>gridDistance(cell,c.cells[q.seat]))) : -1,
        steps:[{...e,cell}]}));
      pick(g,actor,"行军 · 选择目的地",[...options,skip]);
      break;
    }
    case "supply":{
      const options:Option[]=p.hand.filter(id=>canGift(g,actor,id)).map(card=>({label:g.scenario.cards[card].name,card,priority:1,
        steps:[atom.flag("协力"),atom.announce(actor,"协力"),atom.gift(actor,e.target,[card])]}));
      pick(g,actor,"协力 · 交给"+nameOf(g,e.target),[...options,skip]);
      break;
    }
  }
}
