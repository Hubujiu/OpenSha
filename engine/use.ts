import {recordHuomoEffect} from "./abilities/h4c-zhong-huomo-active.ts";
import {queueZhong} from "./abilities/h4c-zhong-zuoding.ts";
import {usedA} from "./abilities/h4a.ts";
import {used14393} from "./abilities/msgs-14393.ts";
import {h4b2Target} from "./abilities/kuai.ts";
import {recordBenxi,benxiArmor} from "./abilities/h110-cohort.ts";
import {markMao} from "./abilities/msgs-2828.ts";
import {fumanUse} from "./abilities/ma-gift.ts";
import {jinTao,wuBan} from "./abilities/h109-binding.ts";
import {captureRaid} from "./abilities/raid-window.ts";
import {ambushLC} from "./abilities/li-cheng.ts";
import {recordCai} from "./abilities/cai-pilot.ts";
import {openSlash,recordTarget} from "./abilities/loyalty-window.ts";
import {recordShizhi} from "./abilities/rong.ts";
import {atlasFree,recordAtlas} from "./abilities/msgs-4367.ts";
import { freeThunder,heartStrike } from "./abilities/filters.ts";
import { dragon } from "./abilities/soul.ts";
import { adviseTogether,wisdom } from "./abilities/slots.ts";
import { recommend } from "./abilities/counsel.ts";
import { afterPledge } from "./abilities/writ.ts";
import { onThreat } from "./abilities/honor.ts";
import { afterUse,beforeEquip,recordFamily } from "./abilities/study.ts";
import { afterStrike } from "./abilities/authority.ts";
import { answer } from "./responses.ts";
import { insist,offerStance,rememberUse,barred } from "./abilities/vows.ts";
import { ward } from "./abilities/inquiry.ts";
import { canTake,counterable as allowsCounter } from "./ruleset/permissions.ts";
import { fervor,indulge,seekAid } from "./abilities/awakening.ts";
import { uponAttack,uponSelection } from "./abilities/control.ts";
import { statusChange } from "./status.ts";
import { isBlack } from "./cards.ts";
import type { Seat } from "./cards.ts";
import { deck, table, delay, move, processCard } from "./movement.ts";
import { spend } from "./usage.ts";
import { adapt,isLord } from "./contest/events.ts";
import { guardTarget } from "./traits.ts";
import { doubleDodge,eligible,printed } from "./abilities/filters.ts";
import { bow } from "./abilities/reactions.ts";
import { heal } from "./damage.ts";
import { useTimings } from "./model.ts";
import type { Effect, Game, Option, Use } from "./model.ts";
import { canDuel, extraSlash, slashBudget, seatOrder, distance, has, item, attackRange, publicName } from "./rules.ts";
import { blocksRaid,openRaid } from "./abilities/invasion.ts";
import { dispatch } from "./triggers.ts";
import { listens,resolveQuery } from "./ruleset/core.ts";
import { def, detach, draw, emit, equip, pick, remove, takeTop, trace } from "./zones.ts";

function targets(g: Game, u: Use) {
  const e = def(g, u).effect;
  const order = seatOrder(g, g.turn.seat);
  if (e.kind === "harvest") return order;
  if (e.kind === "massHeal") return order.filter(i => g.players[i].hp < g.players[i].maxHp);
  if (e.kind === "invasion" || ((e.kind === "attack" || e.kind === "program") && e.aim === "allOthers")) return order.filter(i => i !== u.actor);
  if (e.kind === "borrow") return [u.target!];
  const chosen = [u.target ?? u.actor, ...u.extra ?? []];
  return order.filter(s => chosen.includes(s));
}

/** Schedule one use, with a single cost even when several targets react. */
export function commit(g: Game, input: Use, active = true, payer = input.actor, counted = active, prepaid=false) {
  if(prepaid && (!g.scenario.training || g.oath?.actor!==payer || g.oath.card!==input.card ||
      input.materials || !g.resolving.includes(input.card)))throw Error("Missing declaration cost");
  if(g.scenario.training && insist(g,input,active,payer,counted))return;
  const { actor, card } = input;
  const p = g.players[actor], owner = g.players[payer];
  const { effect: e } = def(g, input);
  const u = { ...input,paymentActor:payer };
  if(g.scenario.training && dragon(g,owner,u))u.bonus=(u.bonus??0)+1;
  if(e.kind==="attack" && e.aim==="other" && listens(g.rules.rules,"@nature")){
    const choices=["normal","fire","thunder"] as const,c=def(g,u);
    u.element=choices[resolveQuery(g,{point:"@nature",actor,target:null,name:c.name,family:c.family??"",
      amount:choices.indexOf(e.nature),card:null},0,2)];
  }
  if (active) g.stack.push({ kind: "resume" });
  if(u.virtual){if(u.huomoToken===undefined||u.materials?.length!==0)throw Error("Invalid Huomo virtual materials");g.stack.push({kind:"huomoClose",token:u.huomoToken});}
  const ask=g.raid && captureRaid(g,u);
  if (e.kind === "wine" && !u.rescuing) {
    if(!u.virtual && g.turn.drank && atlasFree(g,p,card))u.atlasDrink=true;
    else spend(g,"drink",u.virtual?undefined:card);
  }
  const physical = input.materials ?? [card];
  if(g.scenario.training && actor===payer && e.kind==="attack" && e.aim==="other" &&
      !input.materials && heartStrike(g,p,card)){
    u.unanswerable=true;
    counted=false;
    emit(g,{type:"skill",actor,name:"武神"});
  }
  if (e.kind === "attack" && e.limited && g.turn.seat === actor) {
    const price=physical.length>1?physical:physical[0];
    if(g.scenario.training && e.nature==="thunder" && freeThunder(g,p,price))counted=false;
    const budget=slashBudget(g,p,price);
    const over=counted && !budget.unlimited && g.turn.attacks>=budget.limit;
    if(over && (input.target==null || ![input.target,...input.extra??[]].every(t=>
        extraSlash(g,p,def(g,input),t,price))))throw Error("Attack quota exhausted");
    const bonus = spend(g,!counted ? "forced" : over || budget.extended ? "unlimited" : "attack");
    if(g.turn.atlasWine){
      u.bonus=(u.bonus??0)+g.turn.atlasWine;
      g.turn.atlasWine=0;
    }
    if (bonus) u.bonus = (u.bonus??0)+bonus;
    if(g.scenario.contest==="siege" && g.turn.round>=3 && g.turn.attacks===1 && counted)
      u.bonus=(u.bonus??0)+1;
    if(g.scenario.contest==="stratagem" && g.turn.flags.includes("蓄锐") && !g.turn.flags.includes("已蓄锐")) {
      u.empowered=true;
      g.turn.flags.push("已蓄锐");
    }
    if (g.turn.phase === "play") g.turn.flags.push("usedAttack");
  }
  const silver = payer !== g.turn.seat && item(g,owner,"weapon") === "银月枪" && physical.length > 0 &&
    physical.every(id => (prepaid || owner.hand.includes(id)) && isBlack(printed(g,owner,id)));
  if(p.general?.versionKey==="msgs-2828-classic")markMao(g,u);
  for (const id of physical) {
    g.stack.push({ kind: "settle", card: id });
    if(!prepaid)g.resolving.push(id);
  }
  if(g.scenario.training){
    afterPledge(g,p,physical);
    if(recordFamily(g,p,u)){
      u.study=true;
      if(e.kind!=="equipment")afterUse(g,u);
    }
    if(e.kind==="invasion")openRaid(g,u);
    afterStrike(g,p,u);
  }
  const jin=e.kind==="attack" && e.aim==="other" && jinTao(g,u);
  if(g.loyalty && e.kind==="attack" && e.aim==="other")openSlash(g,u);
  if(g.h207)u.h207Id=++g.h207.serial;
  g.stack.push({ kind: "time", point: useTimings[11], use: u });
  if (e.kind === "wine" && !u.rescuing && !u.atlasDrink) g.stack.push({kind:"closeDrink"});
  const selected=targets(g,u);
  const list=g.scenario.training ? selected.filter(t=>eligible(g,u,def(g,u),t)) : selected;
  if(list.length>1 && (g.h207 || g.players.some(t=>t.general?.versionKey==="msgs-4084-classic")))u.chosen=list.slice();
  if(g.scenario.training){
    rememberUse(g,u,list);
  }
  if (e.kind === "harvest") {
    for (const _ of list) {
      const id = takeTop(g);
      if (id === null) break;
      g.market.push(id);
      processCard(g,id,deck);
      g.stack.push({ kind: "settle", card: id });
    }
  }
  if(ask)g.stack.push({kind:"raidAim",use:u,open:true});
  else schedule(g,list.reverse().map(target=>({...u,target})));
  if(g.scenario.training){
    uponSelection(g,p,u,list);
    onThreat(g,p,u,list);
    adviseTogether(g,u,list);
    wisdom(g,p,u);
    fervor(g,p,u,list);
    if(e.kind==="attack" && e.aim==="other")seekAid(g,owner);
  }
  if (silver) g.stack.push({ kind: "silver", actor: payer });
  for (const point of useTimings.slice(0, 2).reverse()) g.stack.push({ kind: "time", point, use: u });
  if(g.contest)adapt(g,owner,physical);
  if(g.scenario.training && has(owner,"急袭") && u.as==="顺手牵羊" && owner.fields?.includes(card))
    emit(g,{type:"skill",actor,name:"急袭"});
  if(!prepaid)for (const id of physical) move(g,id,detach(g,owner,id,id===physical[0]),table);
  if(u.virtual)emit(g,{type:"virtualPlay",actor,name:u.virtual.name,target:u.target??u.actor,sourceId:u.virtual.source});
  else emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });
  usedA(g);
  used14393(g,u);
  recordBenxi(g,actor);
  if(g.h109c)fumanUse(g);
  ambushLC(g);
  if(jin)emit(g,{type:"skill",actor,name:"进讨",origin:{
    versionKey:wuBan,skillId:"sk-13408",sourceId:"printed",branchId:"base"}});
  recordCai(g,actor);
  if(actor===payer&&!u.virtual)recordShizhi(g,p,card,u.as,input.materials);
  recordAtlas(g,p,physical);
}

function schedule(g:Game,reversed:Use[]){
  for (const use of reversed) g.stack.push({ kind: "target", use });
  // Each chosen player gets a distinct target lifecycle. A trigger can
  // remove one player without losing the other targets or paying again.
  for (const point of useTimings.slice(2, 6).reverse()) {
    if(point===useTimings[4])queueZhong(g,reversed);
    for (const use of reversed) g.stack.push({ kind: "time", point, use });
  }
}

export function scheduleRaid(g:Game,u:Use,added:{seat:number;victim?:number}[]){
  const list=targets(g,u);
  const uses:Use[]=[];
  for(const target of seatOrder(g,g.turn.seat)){
    const aim=added.find(a=>a.seat===target);
    if(aim || list.includes(target))uses.push({...u,target,...(aim?.victim==null?{}:{extra:[aim.victim]})});
  }
  schedule(g,uses.reverse());
}

export function beginTarget(g: Game, use: Use) {
  const { actor, card, target } = use;
  const t = g.players[target!];
  if (!t || t.life === "dead") return;
  const { effect: e } = def(g, use);
  const slash = e.kind === "attack" && e.aim === "other";
  if(h4b2Target(g,use,t))return;
  if(g.scenario.training && recommend(g,use,t))return;
  if(g.scenario.training && e.kind==="equipment" && beforeEquip(g,use))return;
  if(g.scenario.training && ward(g,g.players[actor],t,use))return;
  if(slash && g.scenario.training && offerStance(g,g.players[actor],t,use))return;
  if(slash && g.scenario.training && uponAttack(g,g.players[actor],use,t))return;
  if(slash && g.scenario.training && bow(g,use,t))return;
  if(slash && g.scenario.training && guardTarget(g,use,t))return;
  if (slash && !use.checkedRedirect && has(t, "流离")) {
    const options: Option[] = [];
    const next = { ...use, checkedRedirect: true };
    for (const cost of [...t.hand,...Object.values(t.equipment)]) {
      const range = attackRange(g,t,cost);
      for (const other of g.players) {
        if (other.seat === actor || other === t || !canDuel(other) || use.extra?.includes(other.seat)) continue;
        if(g.scenario.training && use.chosen?.includes(other.seat))continue;
        if(g.scenario.training && barred(g,actor,other.seat) && !use.insist)continue;
        const dist = distance(g,t.seat,other.seat,cost);
        if (dist > range) continue;
        options.push({ label: g.scenario.cards[cost].name + " → " + publicName(other), card: cost, target: other.seat, priority: 1,
          steps: [{ kind: "logSkill", actor: t.seat, name: "流离" }, { kind: "discard", actor: t.seat, card: cost },
            { kind: "target", use: { ...next, target: other.seat } }] });
      }
    }
    if (options.length) {
      pick(g, t.seat, "流离 · 弃牌改换目标", [...options, { label: "放弃", steps: [{ kind: "target", use: next }] }]);
      return;
    }
  }
  if(slash && g.scenario.training && indulge(g,use,t))return;
  if (slash && !use.checkedWeapon && !t.concealed && !g.players[actor].concealed && item(g,g.players[actor],"weapon") === "雌雄双股剑" &&
    t.general?.gender !== g.players[actor].general?.gender && g.players[actor].life === "alive") {
    g.stack.push({ kind: "target", use: { ...use, checkedRedirect: true, checkedWeapon: true } });
    pick(g, actor, "雌雄双股剑", [{ label: "发动", priority: 1, steps: [{ kind: "twin", source: actor, target: t.seat }] },
      { label: "放弃", steps: [] }]);
    return;
  }
  g.stack.push({ kind: "time", point: useTimings[10], use }, { kind: "validate", use },
    { kind: "time", point: useTimings[6], use });
}

export function validateTarget(g: Game, use: Use) {
  const { actor, card, target } = use;
  const t = g.players[target!];
  if (t.life === "dead") return;
  const { effect: e, counterable } = def(g, use);
  const slash = e.kind === "attack" && e.aim === "other";
  if(g.loyalty && slash)recordTarget(g,use);
  const armor = (slash && item(g, g.players[actor], "weapon") === "青釭剑") || benxiArmor(g,actor,t.seat) ? null : item(g, t, "armor");
  const material = use.materials ?? [card];
  if ((g.scenario.training && e.kind==="invasion" && blocksRaid(t)) ||
      (armor === "仁王盾" && slash && material.length > 0 && material.every(id => isBlack(printed(g,g.players[actor],id)))) ||
      (armor === "藤甲" && (e.kind === "invasion" || (e.kind === "attack" && (use.element??e.nature) === "normal")))) {
    if(use.virtual)emit(g,{type:"virtualImmune",actor:t.seat,name:use.virtual.name,target:use.target,sourceId:use.virtual.source});
    else emit(g, { type: "immune", actor: t.seat, card, as: use.as });
    return;
  }
  if (!use.insist && (counterable || use.judging) && allowsCounter(g,actor,target,def(g,use),use.judging)) {
    const seats = seatOrder(g, g.turn.seat).filter(s => g.scenario.identity || g.contest || s !== actor);
    g.stack.push({ kind: "counter", use, cancelled: false, seats });
  } else g.stack.push({ kind: "perform", use });
  g.stack.push({ kind: "time", point: useTimings[7], use });
}

export function zoneOptions(g: Game, actor: Seat, target: Seat, obtain: boolean, includeDelays = true): Option[] {
  const t = g.players[target];
  const option = (card: number | null, label: string, priority: number): Option => ({
    label, priority, steps: [{ kind: "take", actor, target, card, obtain }],
  });
  const options: Option[] = [];
  // Obtaining a card puts it in the receiver's hand. Its current hand
  // cannot also be the source, even after self-inflicted damage.
  const eligible=(id:number|null)=>canTake(g,actor,target,obtain,id);
  if (t.hand.length && (!obtain || actor !== target) && eligible(null)) options.push(option(null, "随机手牌", 3));
  for (const id of Object.values(t.equipment)) if(eligible(id)) options.push(option(id, g.scenario.cards[id].name, 4));
  if (includeDelays) for (const d of t.delays) if(eligible(d.card)) options.push(option(d.card, "判定 · " + def(g, d).name, 1));
  return options;
}

export function perform(g: Game, use: Use) {
  if (g.players[use.target!].life === "dead") return;
  g.stack.push({ kind: "time", point: useTimings[9], use }, { kind: "apply", use },
    { kind: "time", point: useTimings[8], use });
}

export function applyCard(g: Game, u: Use) {
  const { actor, card, target } = u;
  const p = g.players[actor];
  const t = g.players[target!];
  const e = def(g, u).effect;
  if (t.life === "dead") return;
  if (u.rescuing) {
    const bonus = isLord(g,t) && has(t,"救援") && t !== p && !p.concealed && p.general?.faction === "吴";
    const hp=t.hp,index=g.changes[t.seat].length;
    if (t.life === "dying") heal(g,t,(e.kind === "recover" ? e.amount + (u.bonus??0) : 1) + Number(bonus));
    if(u.virtual)recordHuomoEffect(g,u,t.seat,"heal",Math.max(0,t.hp-hp),index);
    return;
  }
  if (u.judging) {
    g.stack.push({ kind: "judgeStart", judge: { actor: t.seat, reason: "delay", use: u } });
    return;
  }
  switch (e.kind) {
    case "attack": {
      const slash = e.aim === "other";
      const weapon = item(g, p, "weapon");
      const bonus = (u.bonus ?? 0) + Number(slash && weapon === "古锭刀" && !t.hand.length)
        + Number(slash && g.turn.seat === actor && g.turn.flags.includes("裸衣"));
      const strike: Effect = { kind: "attack", source: actor, target: t.seat, card, damage: e.amount + bonus,
        ...(u.h207Id?{h207Id:u.h207Id}:{}),
        nature: u.element??e.nature, ignoreArmor: (slash && weapon === "青釭剑") || benxiArmor(g,actor,t.seat),
        needed: (slash && (has(p,"无双") || (g.scenario.training && doubleDodge(p,t))) ? 2 : 1)+Number(!!u.empowered),
        as: u.as, materials: u.materials,...(u.virtual?{virtual:u.virtual,huomoToken:u.huomoToken}:{}) };
      if(u.insist || slash && u.unanswerable)g.stack.push({kind:"hit",attack:strike});
      else if (slash && has(p, "铁骑")) {
        pick(g, actor, "铁骑", [
          { label: "判定", priority: 2, steps: [{ kind: "judgeStart", judge: { actor, reason: "铁骑", attack: strike } }] },
          { label: "放弃", steps: [strike] },
        ]);
      } else g.stack.push(strike);
      break;
    }
    case "recover": {
      const hp=t.hp,index=g.changes[t.seat].length;
      heal(g,t,e.amount+(u.bonus??0));
      if(u.virtual)recordHuomoEffect(g,u,t.seat,"heal",Math.max(0,t.hp-hp),index);
      break;
    }
    case "wine":
      if(u.atlasDrink)g.turn.atlasWine=(g.turn.atlasWine??0)+1;
      else {const index=g.modes.length;spend(g,"resolve");if(u.virtual)recordHuomoEffect(g,u,t.seat,"wine",1,index);}
      break;
    case "program": trace(g,{point:"卡牌效果",actor,card,target,as:u.as}); break;
    case "draw": draw(g, t, e.amount); break;
    case "invasion":
    case "challenge":
      if(u.insist)answer(g,{kind:"duel",actor:t.seat,source:actor,card,invasion:e.kind==="invasion"},null);
      else g.stack.push({ kind: "duel", source: actor, target: t.seat, card, invasion: e.kind === "invasion",
        needed: e.kind === "challenge" && has(p, "无双") ? 2 : 1 });
      break;
    case "massHeal": heal(g, t, 1); break;
    case "harvest":
      pick(g, t.seat, "五谷丰登", g.market.map(id => ({
        label: g.scenario.cards[id].name, card: id, priority: g.scenario.cards[id].name === "桃" ? 5 : 1,
        steps: [{ kind: "market", actor: t.seat, card: id }],
      })));
      break;
    case "remove": pick(g, actor, def(g, u).name, zoneOptions(g, actor, t.seat, e.obtain)); break;
    case "fireAttack":
      pick(g, t.seat, "火攻 · 展示手牌", t.hand.map(id => ({ label: g.scenario.cards[id].name, card: id,
        steps: [{ kind: "show", actor: t.seat, source: actor, card: id, cause: card }] })));
      break;
    case "borrow": {
      const request={kind:"borrow" as const,actor:t.seat,source:actor,target:u.extra![0]};
      if(u.insist)answer(g,request,null);
      else g.stack.push(request);
      break;
    }
    case "status":
      if(g.scenario.training && e.flag==="linked" && t.linked && has(t,"结营")){
        emit(g,{type:"skill",actor:t.seat,name:"结营"});break;
      }
      if(g.scenario.training && e.flag==="linked" && !t.linked && has(t,"谦节")){
        emit(g,{type:"skill",actor:t.seat,name:"谦节"});break;
      }
      if (e.flag === "linked") statusChange(g,t,"chain",card);
      else t.faceDown = !t.faceDown;
      emit(g, { type: e.flag === "linked" ? "link" : "flip", actor: t.seat, active: t[e.flag] });
      break;
    case "delay":
      remove(g.resolving, card);
      move(g,card,table,delay(t.seat));
      t.delays.push({ card, source: actor, as: u.as });
      dispatch(g,{point:"置入判定区后",actor:t.seat,target:actor,card,as:u.as});
      break;
    case "equipment": equip(g, p, e.slot, card); break;
    case "counter":
    case "evade": throw new Error("Cannot play a response");
    default: e satisfies never;
  }
}
