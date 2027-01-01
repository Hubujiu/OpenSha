import { enqueueEffects } from "./atomic/stack.ts";
import {suspend} from "./atomic/continuations.ts";
import {reserveUse,payReservedUse} from "./atomic/materials.ts";
import {hostStatus} from "./atomic/status-boundaries.ts";
import {announceSkill,applyDraw,applyFlag,applyHeal} from "./atomic/apply.ts";
import {atom} from "./atomic/commands.ts";
import {eventRules,startEvent,turnBonus} from "./atomic/events.ts";
import {gudingBonus,recoveryBonus,responseCount} from "./atomic/queries.ts";
import {fieldAfterUse,observeCard} from "./atomic/fields.ts";
import {trackMaterials} from "./atomic/stocks.ts";
import {onTargeted,onCommit} from "./atomic/reserves.ts";
import {recordSuit} from "./atomic/reactions.ts";
import {reactionFor} from "./skill-dsl/reaction-book.ts";
import {followGifts} from "./atomic/gifts.ts";
import {editCommitted,publishCommitted,observeUse,ignoresArmor} from "./atomic/history.ts";
import {expandUse} from "./atomic/staged.ts";
import {recordName} from "./atomic/sequences.ts";
import {openCapture,recordTarget} from "./atomic/transfers.ts";
import {recordFace} from "./atomic/decisions.ts";
import {rankFree,recordRank} from "./atomic/sets.ts";
import { freeThunder,heartStrike } from "./abilities/filters.ts";
import { dragon } from "./abilities/soul.ts";
import { adviseTogether,wisdom } from "./abilities/slots.ts";
import { recommend } from "./abilities/counsel.ts";
import { afterPledge } from "./abilities/writ.ts";
import { onThreat } from "./abilities/honor.ts";
import { afterUse,beforeEquip,recordFamily } from "./abilities/study.ts";
import { afterStrike } from "./abilities/authority.ts";
import { answer } from "./responses.ts";
import { insist,offerStance,rememberUse } from "./abilities/vows.ts";
import { ward } from "./abilities/inquiry.ts";
import { canTake,counterable as allowsCounter } from "./ruleset/permissions.ts";
import { fervor,indulge,seekAid } from "./abilities/awakening.ts";
import { uponAttack,uponSelection } from "./abilities/control.ts";
import { statusChange } from "./status.ts";
import { isBlack } from "./cards.ts";
import type { Seat } from "./cards.ts";
import {reservePile} from "./atomic/pile.ts";
import { spend } from "./usage.ts";
import { adapt,isLord } from "./contest/events.ts";
import { guardTarget } from "./traits.ts";
import { doubleDodge,eligible,printed } from "./abilities/filters.ts";
import { bow } from "./abilities/reactions.ts";
import { useTimings } from "./model.ts";
import type { Effect, Game, Option, Use } from "./model.ts";
import { extraSlash, slashBudget, seatOrder, has, item } from "./rules.ts";
import { blocksRaid,openRaid } from "./abilities/invasion.ts";
import {installEquipment,placeDelay} from "./atomic/board.ts";
import { listens,resolveQuery } from "./ruleset/core.ts";
import {def,emit,pick,trace} from "./zones.ts";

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
export function commit(g: Game, input: Use & {convertedBy?:readonly string[]}, active = true, payer = input.actor, counted = active, prepaid=false) {
  if(prepaid && (!g.scenario.training || g.oath?.actor!==payer || g.oath.card!==input.card ||
      input.materials || !g.resolving.includes(input.card)))throw Error("Missing declaration cost");
  if(g.scenario.training && insist(g,input,active,payer,counted))return;
  const { actor, card } = input;
  const p = g.players[actor], owner = g.players[payer];
  const { effect: e } = def(g, input);
  const {convertedBy,...u} = input;
  if(g.scenario.training && dragon(g,owner,u))u.bonus=(u.bonus??0)+1;
  if(e.kind==="attack" && e.aim==="other" && listens(g.rules.rules,"@nature")){
    const choices=["normal","fire","thunder"] as const,c=def(g,u);
    u.element=choices[resolveQuery(g,{point:"@nature",actor,target:null,name:c.name,family:c.family??"",
      amount:choices.indexOf(e.nature),card:null},0,2)];
  }
  if (active) enqueueEffects(g,{ kind: "resume" });
  const ask=g.expansion && expandUse(g,u);
  if (e.kind === "wine" && !u.rescuing) {
    if(g.turn.drank && rankFree(g,p,card))u.extraDrink=true;
    else spend(g,"drink",card);
  }
  const physical = input.materials ?? [card];
  if(g.scenario.training && actor===payer && e.kind==="attack" && e.aim==="other" &&
      !input.materials && heartStrike(g,p,card)){
    u.unanswerable=true;
    counted=false;
    announceSkill(g,atom.announce(actor,"武神"));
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
      applyFlag(g,atom.flag("已蓄锐"));
    }
    if (g.turn.phase === "play") applyFlag(g,atom.flag("usedAttack"));
  }
  const silver = payer !== g.turn.seat && item(g,owner,"weapon") === "银月枪" && physical.length > 0 &&
    physical.every(id => (prepaid || owner.hand.includes(id)) && isBlack(printed(g,owner,id)));
  const release=recordSuit(g,u);
  if(release)enqueueEffects(g,release);
  const reservation=prepaid?null:reserveUse(g,payer,physical);
  for(const id of physical)enqueueEffects(g,suspend.settle(id));
  if(g.scenario.training){
    afterPledge(g,p,physical);
    if(recordFamily(g,p,u)){
      u.study=true;
      if(e.kind!=="equipment")afterUse(g,u);
    }
    if(e.kind==="invasion")openRaid(g,u);
    afterStrike(g,p,u);
  }
  const changed=editCommitted(g,u,e.kind==="attack"&&e.aim==="other");
  if(g.useRecord && e.kind==="attack" && e.aim==="other")openCapture(g,u);
  if(g.strikes)u.strikeId=++g.strikes.serial;
  const useStart=g.stack.length;
  enqueueEffects(g,{ kind: "time", point: useTimings[11], use: u });
  if (e.kind === "wine" && !u.rescuing && !u.extraDrink) enqueueEffects(g,{kind:"closeDrink"});
  const selected=targets(g,u);
  const list=g.scenario.training ? selected.filter(t=>eligible(g,u,def(g,u),t)) : selected;
  if(list.length>1 && (g.strikes || g.players.some(t=>reactionFor("targeted",t.general?.versionKey))))u.chosen=list.slice();
  if(g.scenario.training){
    rememberUse(g,u,list);
  }
  if (e.kind === "harvest") {
    for (const _ of list) {
      const [id]=reservePile(g,"market");
      if(id===undefined)break;
      enqueueEffects(g,suspend.settle(id));
    }
  }
  fieldAfterUse(g,p,list);
  if(ask)enqueueEffects(g,ask);
  else schedule(g,list.reverse().map(target=>({...u,target})));
  if(g.scenario.training){
    uponSelection(g,p,u,list);
    onThreat(g,p,u,list);
    adviseTogether(g,u,list);
    wisdom(g,p,u);
    fervor(g,p,u,list);
    if(e.kind==="attack" && e.aim==="other")seekAid(g,owner);
  }
  if (silver) enqueueEffects(g,{ kind: "silver", actor: payer });
  for (const point of useTimings.slice(0, 2).reverse()) enqueueEffects(g,{ kind: "time", point, use: u });
  if(g.contest)adapt(g,owner,physical);
  if(g.scenario.training && has(owner,"急袭") && u.as==="顺手牵羊" && owner.fields?.includes(card))
    announceSkill(g,atom.announce(actor,"急袭"));
  if(reservation)payReservedUse(g,reservation);
  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra, ...(convertedBy?{convertedBy}:{}) });
  recordName(g,actor);
  observeCard(g);
  trackMaterials(g,u);
  observeUse(g,actor);
  // Bind the rank to this play before a gift reward publishes a draw
  // and changes the current event. Its queued effect still runs later.
  const interrupt=onCommit(g,u,useStart);
  recordRank(g,p,physical,!!interrupt);
  if(g.giftMarks?.length)followGifts(g);
  interrupt?.();
  publishCommitted(g,actor,changed);
  if(actor===payer)recordFace(g,p,card,u.as,input.materials);
}

function schedule(g:Game,reversed:Use[]){
  for (const use of reversed) enqueueEffects(g,{ kind: "target", use });
  // Each chosen player gets a distinct target lifecycle. A trigger can
  // remove one player without losing the other targets or paying again.
  for (const point of useTimings.slice(2, 6).reverse()) {
    for (const use of reversed) enqueueEffects(g,{ kind: "time", point, use });
  }
}

export function scheduleExtended(g:Game,u:Use,added:{seat:number;victim?:number}[]){
  const list=targets(g,u);
  const uses:Use[]=[];
  for(const target of seatOrder(g,g.turn.seat)){
    const aim=added.find(a=>a.seat===target);
    if(aim || list.includes(target))uses.push({...u,target,...(aim?.victim==null?{}:{extra:[aim.victim]})});
  }
  schedule(g,uses.reverse());
}

export function beginTarget(g: Game, use: Use) {
  const { actor, target } = use;
  const t = g.players[target!];
  if (!t || t.life === "dead") return;
  const { effect: e } = def(g, use);
  const slash = e.kind === "attack" && e.aim === "other";
  if(onTargeted(g,use,t))return;
  if(g.scenario.training && recommend(g,use,t))return;
  if(g.scenario.training && e.kind==="equipment" && beforeEquip(g,use))return;
  if(g.scenario.training && ward(g,g.players[actor],t,use))return;
  if(slash && g.scenario.training && offerStance(g,g.players[actor],t,use))return;
  if(slash && g.scenario.training && uponAttack(g,g.players[actor],use,t))return;
  if(slash && g.scenario.training && bow(g,use,t))return;
  if(slash && g.scenario.training && guardTarget(g,use,t))return;
  const redirect=slash && !use.checkedRedirect && eventRules(t,"targeted")[0];
  if(redirect){
    startEvent(g,{id:redirect.id,actor:t.seat,use});
    return;
  }
  if(slash && g.scenario.training && indulge(g,use,t))return;
  if (slash && !use.checkedWeapon && !t.concealed && !g.players[actor].concealed && item(g,g.players[actor],"weapon") === "雌雄双股剑" &&
    t.general?.gender !== g.players[actor].general?.gender && g.players[actor].life === "alive") {
    enqueueEffects(g,{ kind: "target", use: { ...use, checkedRedirect: true, checkedWeapon: true } });
    pick(g, actor, "雌雄双股剑", [{ label: "发动", priority: 1, steps: [{ kind: "twin", source: actor, target: t.seat }] },
      { label: "放弃", steps: [] }]);
    return;
  }
  enqueueEffects(g,{ kind: "time", point: useTimings[10], use }, { kind: "validate", use },
    { kind: "time", point: useTimings[6], use });
}

export function validateTarget(g: Game, use: Use) {
  const { actor, card, target } = use;
  const t = g.players[target!];
  if (t.life === "dead") return;
  const { effect: e, counterable } = def(g, use);
  const slash = e.kind === "attack" && e.aim === "other";
  if(g.useRecord && slash)recordTarget(g,use);
  const armor = (slash && item(g, g.players[actor], "weapon") === "青釭剑") || ignoresArmor(g,actor,t.seat) ? null : item(g, t, "armor");
  const material = use.materials ?? [card];
  if ((g.scenario.training && e.kind==="invasion" && blocksRaid(t)) ||
      (armor === "仁王盾" && slash && material.length > 0 && material.every(id => isBlack(printed(g,g.players[actor],id)))) ||
      (armor === "藤甲" && (e.kind === "invasion" || (e.kind === "attack" && (use.element??e.nature) === "normal")))) {
    emit(g, { type: "immune", actor: t.seat, card, as: use.as });
    return;
  }
  if (!use.insist && (counterable || use.judging) && allowsCounter(g,actor,target,def(g,use),use.judging)) {
    const seats = seatOrder(g, g.turn.seat).filter(s => g.scenario.identity || g.contest || s !== actor);
    enqueueEffects(g,{ kind: "counter", use, cancelled: false, seats });
  } else enqueueEffects(g,{ kind: "perform", use });
  enqueueEffects(g,{ kind: "time", point: useTimings[7], use });
}

export function zoneOptions(g: Game, actor: Seat, target: Seat, obtain: boolean, includeDelays = true): Option[] {
  return zoneSelections(g,actor,target,obtain,includeDelays).map(({card,label,priority})=>({
    label,priority,steps:[atom.take(actor,target,card,obtain)],
  }));
}

export function zoneSelections(g:Game,actor:Seat,target:Seat,obtain:boolean,includeDelays:boolean){
  const t=g.players[target];
  const option=(card:number|null,label:string,priority:number)=>({card,label,priority});
  const options:ReturnType<typeof option>[]=[];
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
  enqueueEffects(g,{ kind: "time", point: useTimings[9], use }, { kind: "apply", use },
    { kind: "time", point: useTimings[8], use });
}

export function applyCard(g: Game, u: Use) {
  const { actor, card, target } = u;
  const p = g.players[actor];
  const t = g.players[target!];
  const e = def(g, u).effect;
  if (t.life === "dead") return;
  if (u.rescuing) {
    const bonus = recoveryBonus(t,p,isLord(g,t));
    if (t.life === "dying") applyHeal(g,atom.heal(t.seat,(e.kind === "recover" ? e.amount + (u.bonus??0) : 1) + Number(bonus)));
    return;
  }
  if (u.judging) {
    enqueueEffects(g,{ kind: "judgeStart", judge: { actor: t.seat, reason: "delay", use: u } });
    return;
  }
  switch (e.kind) {
    case "attack": {
      const slash = e.aim === "other";
      const weapon = item(g, p, "weapon");
      const bonus = (u.bonus ?? 0) + (slash ? gudingBonus(weapon,t.hand.length,g.scenario.identity?.reviewed,"attack") : 0)
        + (slash && g.turn.seat===actor?turnBonus(g.turn.flags,"slash"):0);
      const strike: Effect = { kind: "attack", source: actor, target: t.seat, card, damage: e.amount + bonus,
        ...(u.strikeId?{strikeId:u.strikeId}:{}),
        nature: u.element??e.nature, ignoreArmor: (slash && weapon === "青釭剑") || ignoresArmor(g,actor,t.seat),
        needed: (slash?Math.max(responseCount(p,"evade"),g.scenario.training&&doubleDodge(p,t)?2:1):1)+Number(!!u.empowered),
        as: u.as, materials: u.materials };
      if(u.insist || slash && u.unanswerable)enqueueEffects(g,{kind:"hit",attack:strike});
      else {
        const intercept=slash && eventRules(p,"beforeEvasion")[0];
        if(intercept)startEvent(g,{id:intercept.id,actor,strike});
        else enqueueEffects(g,strike);
      }
      break;
    }
    case "recover": applyHeal(g,atom.heal(t.seat,e.amount+(u.bonus??0))); break;
    case "wine":
      if(u.extraDrink)g.turn.atlasWine=(g.turn.atlasWine??0)+1;
      else spend(g,"resolve");
      break;
    case "program": trace(g,{point:"卡牌效果",actor,card,target,as:u.as}); break;
    case "draw": applyDraw(g,atom.draw(t.seat,e.amount)); break;
    case "invasion":
    case "challenge":
      if(u.insist)answer(g,{kind:"duel",actor:t.seat,source:actor,card,invasion:e.kind==="invasion"},null);
      else enqueueEffects(g,atom.duel(actor,t.seat,e.kind==="challenge"?responseCount(p,"duel"):1,
        ["card",card,e.kind==="invasion"]));
      break;
    case "massHeal": applyHeal(g,atom.heal(t.seat,1)); break;
    case "harvest":
      pick(g, t.seat, "五谷丰登", g.market.map(id => ({
        label: g.scenario.cards[id].name, card: id, priority: g.scenario.cards[id].name === "桃" ? 5 : 1,
        steps: [suspend.market(t.seat,id)],
      })));
      break;
    case "remove": pick(g, actor, def(g, u).name, zoneOptions(g, actor, t.seat, e.obtain)); break;
    case "fireAttack":
      pick(g, t.seat, "火攻 · 展示手牌", t.hand.map(id => ({ label: g.scenario.cards[id].name, card: id,
        steps: [suspend.show(t.seat,actor,id,card)] })));
      break;
    case "borrow": {
      const request={kind:"borrow" as const,actor:t.seat,source:actor,target:u.extra![0]};
      if(u.insist)answer(g,request,null);
      else enqueueEffects(g,request);
      break;
    }
    case "status":
      if(g.scenario.training && e.flag==="linked" && t.linked && has(t,"结营")){
        announceSkill(g,atom.announce(t.seat,"结营"));break;
      }
      if(g.scenario.training && e.flag==="linked" && !t.linked && has(t,"谦节")){
        announceSkill(g,atom.announce(t.seat,"谦节"));break;
      }
      if (e.flag === "linked") statusChange(g,t.seat,"chain",card,u.as??null);
      else hostStatus(g,t.seat,"cardFlip",card);
      break;
    case "delay":
      placeDelay(g,t.seat,{card,source:actor,as:u.as});
      break;
    case "equipment": installEquipment(g,p.seat,card,e.slot,"use"); break;
    case "counter":
    case "evade": throw new Error("Cannot play a response");
    default: e satisfies never;
  }
}
