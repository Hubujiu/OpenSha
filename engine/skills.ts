import {responseCount} from "./atomic/queries.ts";
import {qingceMenu} from "./abilities/guan.ts";
import {activateShixia} from "./abilities/h2-qian.ts";
import {offerYangBorrow} from "./abilities/h2-yang-borrow.ts";
import {activateHannan} from "./abilities/h2-yang-compare.ts";
import {activateChen} from "./abilities/h4b-chen.ts";
import {activateSunLiu} from "./abilities/h4c-sun-liu.ts";
import {startJun} from "./abilities/h4a.ts";
import {xiaDamage} from "./abilities/xia-closing-pilot.ts";
import {h4b2Menu,h4b2Damage} from "./abilities/kuai.ts";
import {aidMenu,aidKey} from "./abilities/mi-gift.ts";
import {giftMenu,fumanKey} from "./abilities/ma-gift.ts";
import {h4Damage,h4Menu} from "./abilities/h4-pilot.ts";
import {guoMenu} from "./abilities/guo-pilot.ts";
import {bique} from "./abilities/guo-binding.ts";
import {musterSkill} from "./abilities/pilot-contract.ts";
import {mouCaoAfter} from "./abilities/h4b-mou-cao.ts";
import {startChun} from "./abilities/h4b-chun.ts";
import {chunSkill} from "./abilities/h4b-chun-binding.ts";
import {musterMenu} from "./abilities/pilot-windows.ts";
import {dzActivate} from "./abilities/du-zhong.ts";
import {expel} from "./abilities/h3-third.ts";
import {feintMenu} from "./abilities/cao-pilot.ts";
import {feint} from "./abilities/cao-binding.ts";
import {pangMenu} from "./abilities/pang-pilot.ts";
import {deathKey,pang} from "./abilities/msgs-2200.ts";
import {qu} from "./abilities/msgs-3602.ts";
import {offerQu} from "./abilities/sima-pilot.ts";
import {rongKey} from "./abilities/rong-binding.ts";
import {rongMenu} from "./abilities/rong.ts";
import {grantKey} from "./abilities/atlas-binding.ts";
import {grantMenu} from "./abilities/msgs-4367.ts";
import { fleetMenu } from "./abilities/msgs-4743.ts";
import { afterInjury } from "./abilities/seizure.ts";
import { earnStrategy } from "./abilities/strategy.ts";
import { creditWound } from "./abilities/endurance.ts";
import { markDream } from "./abilities/sentence.ts";
import { gainRage } from "./abilities/rage.ts";
import { cost } from "./abilities/payment.ts";
import { canGift } from "./ruleset/permissions.ts";
import { printed } from "./abilities/filters.ts";
import { learned } from "./abilities/loadout.ts";
import { drawCount } from "./ruleset/core.ts";
import { rule } from "./vm.ts";
import { deck, table, move, processCard, receive } from "./movement.ts";
import { pip } from "./cards.ts";
import type { CardId, Seat } from "./cards.ts";
import type { Effect, Game, Option } from "./model.ts";
import { assistants, canInstigate, seatOrder, has, lordTargets, publicName, shownGeneral } from "./rules.ts";
import { zoneOptions } from "./use.ts";
import { detach, emit, pick, randomIndex, remove, takeTop, trace } from "./zones.ts";

const decline: Option = { label: "放弃", steps: [] };
const log = (actor: Seat, name: string): Effect => ({ kind: "logSkill", actor, name });
const face = (g: Game, id: number) => pip(g.scenario.cards[id]) + " " + g.scenario.cards[id].name;
const who = (g: Game, seat: Seat) => publicName(g.players[seat]);

export function skill(g: Game, actor: Seat, name: string) {
  const p = g.players[actor];
  if (p.life === "dead") return;
  const count = ["突袭","裸衣"].includes(name) ? drawCount(g) : g.scenario.drawCount;
  const normal: Option = { label: "正常摸牌", steps: [{ kind: "draw", actor, count }] };
  const options: Option[] = [];
  switch (name) {
    case "突袭": {
      const ids = seatOrder(g, actor).filter(i => i !== actor && g.players[i].hand.length);
      const take = (target: Seat): Effect => ({ kind: "take", actor, target, card: null, obtain: true });
      for (let i = 0; i < ids.length; i++) {
        const a = ids[i];
        options.push({ label: who(g, a), priority: -1, steps: [log(actor, name), take(a)] });
        for (const b of ids.slice(i + 1)) options.push({ label: who(g, a) + "、" + who(g, b),
          priority: 1, steps: [log(actor, name), take(a), take(b)] });
      }
      if (!options.length) { g.stack.push(...normal.steps); return; }
      options.push(normal);
      break;
    }
    case "裸衣":
      options.push({ label: "发动" + name, priority: -1, steps: [
        log(actor, name), { kind: "flag", name }, { kind: "draw", actor, count: Math.max(0, count - 1) },
      ] }, normal);
      break;
    case "洛神":
      options.push({ label: "判定", priority: 1, steps: [log(actor, name), { kind: "judgeStart", judge: { actor, reason: "洛神" } }] }, decline);
      break;
    case "观星":{
      const trained=learned(g.players[actor],name);
      options.push({ label: "观看牌堆顶", priority: 1, steps: [log(actor, name),
        { kind: "stars", actor, remaining: [], top: [], bottom: [],
          ...(trained?{look:rule("survey",seatOrder(g,actor).length),repeat:g.turn.phase==="prepare"}:{}) }] }, decline);
      break;
    }
  }
  pick(g, actor, name, options);
}

export function stars(g: Game, e: Extract<Effect, { kind: "stars" }>) {
  const { actor, top, bottom } = e;
  const remaining = [...e.remaining];
  if (!remaining.length && !top.length && !bottom.length) {
    const n = e.look ?? Math.min(seatOrder(g, actor).length, 5);
    for (let i = 0; i < n; i++) {
      const card = takeTop(g);
      if (card === null) break;
      remaining.push(card);
      processCard(g,card,deck);
    }
  }
  if (!remaining.length) {
    if(e.repeat && !top.length && bottom.length)g.turn.flags.push("尽置底");
    for (const card of [...top].reverse()) {
      remove(g.resolving,card);
      move(g,card,table,deck);
      g.drawPile.push(card);
    }
    for (const card of bottom) {
      remove(g.resolving,card);
      move(g,card,table,deck,true);
      g.drawPile.unshift(card);
    }
    return;
  }
  const options: Option[] = [];
  const total=remaining.length+top.length+bottom.length;
  const fixed=e.keep==null?null:Math.min(total,e.keep);
  for (const id of remaining) {
    const rest = remaining.filter(x => x !== id);
    if(fixed===null || rule("room",top.length,fixed))options.push({ label: "顶 · " + face(g, id), priority: g.scenario.cards[id].name === "桃" ? 2 : 1,
      steps: [{ ...e, remaining: rest, top: [...top, id] }] });
    if(fixed===null || rule("room",bottom.length,total-fixed))options.push({ label: "底 · " + face(g, id), steps: [{ ...e, remaining: rest, bottom: [...bottom, id] }] });
  }
  pick(g, actor, (e.title??"观星")+" · 依次放置", options);
}

export function afterDamage(g: Game, e: Extract<Effect, { kind: "afterDamage" }>) {
  const { actor, source, card, amount } = e;
  const p = g.players[actor];
  if(!e.reaction) {
    if(g.scenario.training){
      const hit={source,target:actor,amount};
      (g.settledHits??=[]).push(hit);
      afterInjury(g,hit);
      markDream(g,p,source,amount);
      earnStrategy(g,actor,amount);
      if(source!=null)earnStrategy(g,source,amount);
      gainRage(g,p,amount);
      if(source!=null)gainRage(g,g.players[source],amount);
      creditWound(g,p,amount);
    }
    trace(g, { point: "伤害后", actor, target: source, amount, card });
    h4b2Damage(g,p,source,amount);
    xiaDamage(g,p,source,amount);
    h4Damage(g,actor,amount);
    mouCaoAfter(g,p,e.mouTicket);
    // Each prompt suspends the resolver. Re-evaluate the next reaction
    // only after the previous choice (and all its consequences) settles.
    for(const reaction of ["刚烈","反馈","遗计","奸雄"] as const)
      if(has(p,reaction))g.stack.push({...e,reaction});
    offerYangBorrow(g,e);
    return;
  }
  if (p.life !== "alive") return;
  const costs = (e.materials ?? (card == null ? [] : [card])).filter(id => g.resolving.includes(id));
  if (e.reaction==="奸雄" && costs.length) {
    pick(g, actor, "奸雄", [{ label: "获得" + costs.map(id => face(g,id)).join("、"), priority: 1,
      steps: [log(actor, "奸雄"), ...costs.map((card): Effect => ({ kind: "gain", actor, card }))] }, decline]);
  }
  if (e.reaction==="遗计") g.stack.push({ kind: "bequeath", actor, left: amount });
  if (source === null || g.players[source].life === "dead") return;
  if (e.reaction==="反馈") {
    const options = zoneOptions(g, actor, source, true, false);
    if (options.length) pick(g, actor, "反馈", [...options, decline]);
  }
  if (e.reaction==="刚烈") {
    pick(g, actor, "刚烈", [{ label: "判定", priority: 1,
      steps: [log(actor, "刚烈"), { kind: "judgeStart", judge: { actor, reason: "刚烈", source } }] }, decline]);
  }
}

export function bequeath(g: Game, e: Extract<Effect, { kind: "bequeath" }>) {
  const { actor, left } = e;
  if (left <= 0 || g.players[actor].life === "dead") return;
  if (!e.ids) {
    pick(g, actor, "遗计", [{ label: "分配两张牌", priority: 1,
      steps: [log(actor, "遗计"), { ...e, ids: [] }] }, decline]);
    return;
  }
  const ids = [...e.ids];
  if (!ids.length) {
    for (let i = 0; i < 2; i++) {
      const card = takeTop(g);
      if (card !== null) { ids.push(card); processCard(g,card,deck); }
    }
  }
  const card = ids[0];
  if (card == null) return;
  pick(g, actor, "遗计 · " + face(g, card), seatOrder(g, actor).map(s => ({
    label: who(g, s), target: s, priority: s === actor ? 2 : 0, steps: [
      { kind: "gain", actor: s, card },
      ids.length > 1 ? { ...e, ids: ids.slice(1) } : { kind: "bequeath", actor, left: left - 1 },
    ],
  })));
}

export function retaliate(g: Game, actor: Seat, target: Seat) {
  const t = g.players[target];
  if (t.life === "dead") return;
  const options: Option[] = [];
  for (let i = 0; i < t.hand.length; i++) for (const b of t.hand.slice(i + 1)) {
    const a = t.hand[i];
    options.push({ label: face(g, a) + "＋" + face(g, b), priority: 1, steps: [cost(target,"刚烈",[a,b])] });
  }
  const damage: Effect = { kind: "damage", source: actor, target, damage: 1, nature: "normal", spread: false };
  if (options.length) pick(g, target, "刚烈 · 弃两张手牌", [...options, { label: "受到伤害", steps: [damage] }]);
  else g.stack.push(damage);
}

export function guess(g: Game, e: Extract<Effect, { kind: "guess" }>) {
  const { actor, target, suit } = e;
  if (!suit) {
    pick(g, target, "反间 · 猜花色", (["♠", "♥", "♣", "♦"] as const).map(s => ({ label: s, steps: [{ ...e, suit: s }] })));
    return;
  }
  const p = g.players[actor];
  if (!p.hand.length) return;
  const card = p.hand[randomIndex(g, p.hand.length)];
  receive(g,g.players[target],card,detach(g,p,card));
  emit(g, { type: "reveal", actor: target, card });
  if (printed(g,g.players[target],card).suit !== suit) {
    g.stack.push({ kind: "damage", source: actor, target, damage: 1, nature: "normal", spread: false });
  }
}

export function selectSkill(g: Game, e: Extract<Effect, { kind: "selectSkill" }>) {
  const { actor, name, cards, targets } = e;
  if(activateSunLiu(g,g.players[actor],name))return;
  if(name==="msgs-3338-classic/sk-3339"){activateChen(g,g.players[actor]);return;}
  if(name==="msgs-3664-classic/sk-3668"){activateHannan(g,g.players[actor]);return;}
  if(name==="msgs-12848-classic/sk-12853"){activateShixia(g,g.players[actor]);return;}
  if(name==="msgs-3300-classic/sk-3301"){startJun(g,actor);return;}
  if(qingceMenu(g,actor,name))return;
  if(h4b2Menu(g,actor,name))return;
  if(h4Menu(g,actor,name))return;
  const p = g.players[actor];
  if(name===aidKey)return aidMenu(g,e);
  if(name===fumanKey)return giftMenu(g,e);
  if(name===chunSkill.key)return startChun(g,actor);
  if(name===musterSkill.key)return musterMenu(g,actor);
  if(name===expel){dzActivate(g,p);return;}
  if(name===deathKey && p.general?.versionKey===pang)return pangMenu(g,actor);
  if(name===bique)return guoMenu(g,actor);
  if(name===qu.key)return offerQu(g,actor);
  if(name===feint.key)return feintMenu(g,actor);
  if(name===rongKey)return rongMenu(g,actor);
  if(name===grantKey)return grantMenu(g,e);
  if(p.general?.versionKey && fleetMenu(g,e))return;
  if (name === "激将") {
    const choices: Option[] = lordTargets(g,p).map(target => {
      const request = { kind: "lordAttack" as const, actor, target };
      return { target, label: who(g, target), steps: [log(actor, name), { kind: "request", request, seats: assistants(g, request) }] };
    });
    pick(g, actor, "激将 · 选择杀的目标", [...choices,decline]);
    return;
  }
  const options: Option[] = [];
  const any = name === "制衡" || name === "离间";
  const min = name === "反间" || name === "苦肉" ? 0 : name === "结姻" ? 2 : 1;
  const multi = name === "制衡" || name === "仁德";
  const max = multi ? Infinity : min;
  const seats = name === "制衡" || name === "苦肉" ? 0 : name === "离间" ? 2 : 1;
  if (!targets.length && cards.length < max) {
    for (const card of [...p.hand, ...any ? Object.values(p.equipment) : []]) {
      if (cards.includes(card) || name==="仁德" && !canGift(g,actor,card)) continue;
      options.push({ label: face(g, card), card, priority: cards.length >= min ? -1 : 1,
        steps: [{ ...e, cards: [...cards, card] }] });
    }
  }
  if (cards.length >= min && targets.length < seats) {
    for (const t of g.players) {
      if (t.life !== "alive" || targets.includes(t.seat)) continue;
      if (t === p && name !== "青囊" && name !== "木牛流马") continue;
      if (name === "木牛流马" && t !== p && (t.equipment.treasure != null || t.disabled?.includes("treasure"))) continue;
      if ((name === "青囊" || name === "结姻") && t.hp >= t.maxHp) continue;
      if ((name === "结姻" || name === "离间") && shownGeneral(t)?.gender !== "男") continue;
      if (name === "离间" && !(targets.length ? canInstigate(g, actor, targets[0], t.seat)
        : g.players.some(b => canInstigate(g, actor, t.seat, b.seat)))) continue;
      options.push({ label: t === p ? "自己" : who(g, t.seat), target: t.seat, priority: t === p ? 5 : 2,
        steps: [{ ...e, targets: [...targets, t.seat] }] });
    }
  }
  if (cards.length >= min && targets.length === seats) {
    const target = targets[0];
    const steps: Effect[] = [log(actor, name)];
    if (name !== "苦肉" && name!=="仁德") steps.push({ kind: "flag", name });
    if (name === "苦肉") steps.push({ kind: "loseHp", target: actor, amount: 1 }, { kind: "draw", actor, count: 2 });
    else if (name === "木牛流马") steps.push({ kind: "store", actor, card: cards[0], target });
    else if (name === "反间") steps.push({ kind: "guess", actor, target });
    else if (name === "仁德") {
      steps.push({ kind: "gift", actor, target, cards });
      const sent=g.turn.flags.includes("仁德·二")?2:g.turn.flags.includes("仁德·一")?1:0;
      if(rule("cross",sent,cards.length,2))
        steps.push({kind:"flag",name:"仁德·二"},{ kind: "heal", actor, amount: 1 });
      else if(!sent)steps.push({kind:"flag",name:"仁德·一"});
    } else {
      steps.push(cost(actor,name,cards));
      if (name === "制衡") steps.push({ kind: "draw", actor, count: cards.length });
      if (name === "结姻") steps.push({ kind: "heal", actor, amount: 1 });
      if (name === "青囊" || name === "结姻") steps.push({ kind: "heal", actor: target, amount: 1 });
      if (name === "离间") steps.push({ kind: "duel", source: target, target: targets[1],
        needed: responseCount(g.players[target],"duel") });
    }
    options.push({ label: "发动" + name, priority: 4, steps });
  }
  pick(g, actor, name + (cards.length ? " · 已选 " + cards.length + " 张" : ""), [...options, { label: "取消", priority: -2, steps: [] }]);
}
