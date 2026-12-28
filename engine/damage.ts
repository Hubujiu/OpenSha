import {benxiArmor} from "./abilities/h110-cohort.ts";
import {aidWindow} from "./abilities/h108a.ts";
import {xyHit} from "./abilities/xi-yang.ts";
import {dzAfter} from "./abilities/du-zhong.ts";
import { sealRescue } from "./abilities/endurance.ts";
import { releaseChain,linkUp } from "./abilities/chain.ts";
import {qianPrevent} from "./abilities/h2-qian.ts";
import { weatherDamage } from "./abilities/weather.ts";
import { brink } from "./abilities/soul.ts";
import { tryDefiance } from "./abilities/defiance.ts";
import { has,suppressedArmor } from "./abilities/loadout.ts";
import { protect } from "./abilities/provisions.ts";
import { queryEvent, resolveQuery, signal } from "./ruleset/core.ts";
import { dispatch } from "./triggers.ts";
import { statusChange } from "./status.ts";
import { revealDying, contestDamage } from "./contest/events.ts";
import { discard, gear } from "./movement.ts";
import type { Effect, Game, Player } from "./model.ts";
import { seatOrder } from "./rules.ts";
import { emit, trace } from "./zones.ts";
import { fall } from "./identity.ts";
import { rule } from "./vm.ts";
import { updateVitals } from "./health.ts";
import { healedTraits,damageTraits } from "./traits.ts";
import { allowRevival,wounded } from "./abilities/reactions.ts";

export function heal(g: Game, p: Player, value: number) {
  if (p.life === "dead" || p.hp >= p.maxHp) return;
  const amount = rule("recover",p.hp,p.maxHp,value) - p.hp;
  if (!amount) return;
  const rescue = p.life === "dying";
  updateVitals(g,p,"heal",amount);
  if (rescue && p.hp > 0) g.stack = g.stack.filter(e=>e.kind !== "rescue" || e.target !== p.seat);
  emit(g, { type: "heal", actor: p.seat, amount });
  if(g.h108a)aidWindow(g);
  xyHit(g,g.events.at(-1)!);
  if(g.scenario.training){
    if(!p.linked && has(p,"结营"))linkUp(g,p);
    healedTraits(g,p,amount);
    if(rescue && p.hp>0)brink(g,p);
  }
  dispatch(g,{point:"回复体力后",actor:p.seat,amount});
  if(g.scenario.training && has(p,"不屈") && p.fields?.length){
    if(!rescue && p.hp<=0)g.stack.push({kind:"distress",target:p.seat,source:null});
    g.stack.push({kind:"defiance",actor:p.seat,name:"移创"});
  }
}

function dying(g: Game, p: Player, source: number | null) {
  if (p.life !== "dying" || rule("life",p.hp,p.maxHp) !== 1) return;
  if(g.scenario.training && tryDefiance(g,p,source))return;
  distress(g,p,source);
}

export function distress(g:Game,p:Player,source:number|null) {
  if(p.life!=="dying")return;
  emit(g, { type: "dying", actor: p.seat });
  if(g.contest) {
    revealDying(g,p);
    if(p.hp>0) return;
  }
  if(g.scenario.training)sealRescue(g,p);
  g.stack.push({ kind: "rescue", source, target: p.seat, seats: seatOrder(g, g.turn.seat) });
  trace(g, { point: "濒死", actor: p.seat, target:source });
  if(g.scenario.training){allowRevival(g,p);brink(g,p)}
}

export function lose(g: Game, e: Extract<Effect, { kind: "loseHp" | "loseMaxHp" }>) {
  const p = g.players[e.target];
  if (p.life === "dead") return;
  emit(g, { type: e.kind, actor: e.target, amount: e.amount });
  const live = p.life === "alive";
  updateVitals(g,p,e.kind,e.amount);
  if (e.kind === "loseMaxHp") {
    if (rule("life",p.hp,p.maxHp) === 2) fall(g, p, null);
  } else {
    dispatch(g,{point:"体力流失后",actor:p.seat,amount:e.amount});
    if(live)dying(g,p,null);
  }
}

import {remember as rememberWz} from "./abilities/wz.ts";
export function damage(g: Game, e: Extract<Effect, { kind: "damage" }>) {
  const p = g.players[e.target];
  if (p.life !== "alive") return;
  if (e.propagated && p.linked) {
    releaseChain(g,p,e.nature);
  }
  const input = queryEvent("@damage",e.source ?? e.target,e.target,e.damage);
  const event = e.card == null ? input : {...signal(g,{point:"伤害前",actor:input.actor,target:e.target,card:e.card,amount:e.damage}),point:input.point};
  let amount = resolveQuery(g,event,0,255);
  const charged="破阵-"+e.source;
  if(g.contest?.bonus===2 && amount && e.slash && !e.propagated && !g.turn.flags.includes(charged)){
    g.turn.flags.push(charged);
    amount++;
  }
  if(g.sky)amount=weatherDamage(g,p.seat,amount,e.nature);
  if(g.scenario.training && amount>0 && protect(g,p))return;
  if(qianPrevent(g,e,amount))return;
  const absorbed = Math.min(amount, p.shield);
  if (absorbed > 0) {
    statusChange(g,p,"absorb",absorbed);
    amount -= absorbed;
    emit(g, { type: "shield", actor: p.seat, amount: -absorbed });
  }
  const armor = p.equipment.armor;
  if (amount && armor != null && !e.ignoreArmor && !suppressedArmor(g,p) &&
    !(e.source!==null && benxiArmor(g,e.source,p.seat))) {
    const { name, effect: guard, family } = g.scenario.cards[armor];
    if (guard.kind !== "equipment") throw new Error("Invalid armor");
    const old = amount;
    amount = family === "装备" ? rule("armor",amount,Number(name === "藤甲" && e.nature === "fire"),Number(name === "白银狮子"))
      : Math.max(0,amount-guard.value);
    const prevented = Math.max(0,old-amount);
    if (prevented) emit(g, { type: "absorb", actor: p.seat, card: armor, amount: prevented });
    if (guard.consumable) {
      delete p.equipment.armor;
      discard(g,armor,gear(p.seat));
      emit(g, { type: "broken", actor: p.seat, card: armor });
    }
  }
  if (!amount) return;
  updateVitals(g,p,"damage",amount);
  if(g.scenario.identity&&g.players.some(t=>t.general?.versionKey==="msgs-14396-classic")){
    (g.xiaHits??=[]).push({source:e.source,target:p.seat,amount,turn:g.turn.number,index:g.changes[p.seat].length-1});
    if(e.source===g.turn.seat&&g.players[e.source].general?.versionKey==="msgs-14396-classic")g.turn.xiaHarm=(g.turn.xiaHarm??0)+amount;
  }
  let mouTicket:number|undefined;
  if(g.scenario.identity&&g.players.some(t=>t.general?.versionKey==="msgs-4647-classic")){
    const index=g.changes[p.seat].length-1;
    (g.mouDamage??=[]).push({target:p.seat,source:e.source,amount,turn:g.turn.number,index});
    if(p.general?.versionKey==="msgs-4647-classic"){
      mouTicket=g.revision*1024+index;
      const ticket={id:mouTicket,amount,source:e.source,index,cards:(e.materials??(e.card==null?[]:[e.card])).filter(id=>g.resolving.includes(id))};
      g.mouTickets=[...g.mouTickets??[],ticket];(g.mouCreated??=[]).push(ticket);
    }
  }
  if(g.raid && e.card!=null && g.raid.card===e.card && !g.raid.settled)g.raid.hit+=amount;
  if(g.scenario.training)(g.hits??=[]).push({source:e.source,target:p.seat,amount});
  if(g.scenario.training && e.source===g.turn.seat)g.turn.harm=(g.turn.harm??0)+amount;
  const yangSeq=g.scenario.id==="identity-pilot-1-5-msgs-3664-classic"&&p.general?.versionKey==="msgs-3664-classic"?g.sequence+1:undefined;
  if(yangSeq!==undefined)g.yangDamage=[...g.yangDamage??[],{seq:yangSeq,actor:p.seat,source:(e.source??-1)+1,amount,revision:g.revision,index:g.changes[p.seat].length-1}];
  emit(g, { type: "damage", actor: p.seat, source: e.source, amount, nature: e.nature });
  const wzSeq=rememberWz(g);
  xyHit(g,g.events.at(-1)!);
  // The first seat resets immediately. Each remaining seat resets when its
  // own hit resolves, not while somebody else's dying window is open.
  if (e.spread && rule("spreads",Number(e.nature !== "normal"),Number(p.linked),Number(!!e.propagated),amount)) {
    const group = seatOrder(g, g.turn.seat).filter(s => g.players[s].linked);
    releaseChain(g,p,e.nature);
    for (const target of group.reverse()) {
      if (target !== p.seat) g.stack.push({ ...e, target, damage: amount, spread: false, propagated: true, ignoreArmor: false });
    }
  }
  if(e.counsel && e.source!=null && p.hp<=0 && g.players[e.source].general?.versionKey==="msgs-3101-classic")
    g.stack.push({kind:"h4b2",actor:e.source,stage:"reward",target:p.seat});
  if(g.scenario.training && e.counsel && e.source!=null && p.hp<=0)
    g.stack.push({kind:"counsel",actor:e.source,name:"赏功",target:p.seat});
  dzAfter(g,e,amount);
  g.stack.push({ kind: "afterDamage", actor: p.seat, source: e.source, amount, card: e.card, materials: e.materials,...(yangSeq===undefined?{}:{yangSeq}),...(mouTicket===undefined?{}:{mouTicket}),...(wzSeq===undefined?{}:{wzSeq}) });
  if(g.contest) contestDamage(g,p,e.source,amount);
  if(g.scenario.training){damageTraits(g,e,amount);wounded(g,e,amount)}
  trace(g, { point: "扣减体力后", actor: p.seat, target: e.source, card: e.card, amount, nature: e.nature });
  dying(g, p, e.source);
}
