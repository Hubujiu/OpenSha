import { activeName, activeRules, distanceQuery, snapshot } from "./ruleset/core.ts";
import type { Card, Scenario, Seat, Slot } from "./cards.ts";
import { isBlack } from "./cards.ts";
import { def } from "./zones.ts";
import { rule } from "./vm.ts";
import type { Action, Game, Player, Prompt, Request } from "./model.ts";

export const handLimit = (p: Pick<Player, "hp">) => rule("handLimit", p.hp);
export const has = (p: Player, skill: string) => !!p.general?.skills.includes(skill);
export function canDuel(p: Player) {
  return p.life === "alive" && (p.hand.length > 0 || !has(p, "空城"));
}

export function canInstigate(g: Game, owner: Seat, attacker: Seat, target: Seat) {
  return owner !== attacker && target !== owner && attacker !== target &&
    g.players[attacker].life === "alive" && g.players[attacker].general?.gender === "男" &&
    g.players[target].general?.gender === "男" && canDuel(g.players[target]);
}
export function item(g: Game, p: Player, slot: Slot) {
  const id = p.equipment[slot];
  return id == null ? undefined : g.scenario.cards[id].name;
}

export function reach(s: Scenario, p: Pick<Player, "equipment">) {
  const id = p.equipment.weapon;
  const effect = id == null ? null : s.cards[id].effect;
  return effect?.kind === "equipment" ? effect.value : s.baseRange;
}

// Seat numbers increase counterclockwise. Seat 1 is to the right of 0
// on the board. Everyone, including a dying player, keeps a seat until death.
export function seatOrder(g: Game, first: Seat): Seat[] {
  const start = first % g.players.length;
  const all = g.players.map(p => p.seat);
  return all.slice(start).concat(all.slice(0,start)).filter(s => g.players[s].life !== "dead");
}

// Flipped seats still participate in distance calculations, dead ones do not.
export function distance(g: Game, from: Seat, to: Seat, cost?: number): number {
  const seats = seatOrder(g, from);
  const i = seats.indexOf(to);
  if (i < 0 || seats[0] !== from) return Infinity;
  if (!i) return 0;
  const base = rule("distance", i, seats.length - i, Number(g.players[to].equipment.defensive != null),
    Number(g.players[from].equipment.offensive != null && g.players[from].equipment.offensive !== cost));
  return g.rules.rules.some(r=>r.point === "@distance") ? distanceQuery(g.rules.rules,snapshot(g),from,to,base) : base;
}

function targets(g: Game, p: Player, card: Card, cost?: number): (Seat | null)[] {
  const e = card.effect;
  const spendsWeapon = cost != null && p.equipment.weapon === cost;
  switch (e.kind) {
    case "counter":
    case "evade": return [];
    case "recover": return p.hp < p.maxHp ? [null] : [];
    case "wine": return g.turn.drank ? [] : [null];
    case "program":
      if (e.aim === "self" || e.aim === "allOthers") return [null];
      break;
    case "harvest":
    case "invasion":
    case "massHeal":
    case "draw":
    case "equipment": return [null];
    case "attack":
      if (e.limited && !rule("canAttack", g.turn.attacks, g.scenario.attackLimit,
          Number(has(p, "咆哮") || (!spendsWeapon && item(g,p,"weapon") === "诸葛连弩")))) return [];
      if (e.aim === "allOthers") return [null];
      break;
  }
  return g.players.filter(t => {
    if (t.life !== "alive") return false;
    if (e.kind === "fireAttack") return t.hand.length > Number(t === p && cost != null && p.hand.includes(cost));
    if (e.kind === "delay" && e.lightning) return t === p && !p.delays.some(d => g.scenario.cards[d.card].name === card.name);
    if (t.seat === p.seat && !((e.kind === "status" || e.kind === "program") && e.aim === "any")) return false;
    if (e.kind === "remove" && !t.hand.length && !t.delays.length && !Object.keys(t.equipment).length) return false;
    if (e.kind === "borrow" && t.equipment.weapon == null) return false;
    if ((e.kind === "attack" || e.kind === "challenge") && has(t, "空城") && !t.hand.length) return false;
    if ((card.name === "顺手牵羊" || card.name === "乐不思蜀") && has(t, "谦逊")) return false;
    if ((e.kind === "delay" || e.kind === "remove") && e.distance && !has(p, "奇才") &&
      distance(g, p.seat, t.seat,cost) > e.distance) return false;
    if (e.kind === "attack" && e.ranged && distance(g, p.seat, t.seat,cost) >
      (spendsWeapon ? g.scenario.baseRange : reach(g.scenario, p))) return false;
    if (e.kind === "delay" && t.delays.some(d => def(g, d).name === card.name)) return false;
    return true;
  }).map(t => t.seat);
}

export function canRespond(q: Prompt, card: Card): boolean {
  const e = card.effect;
  switch (q.kind) {
    case "evade": return e.kind === "evade";
    case "assist": return q.request.kind === "evade" ? e.kind === "evade" : e.kind === "attack" && e.aim === "other";
    case "borrow":
    case "duel": return e.kind === "attack" && e.aim === "other";
    case "counter": return e.kind === "counter";
    case "rescue": return (e.kind === "recover" && (!e.selfOnly || q.actor === q.target))
      || (e.kind === "wine" && q.actor === q.target);
    default: return false;
  }
}

export function assistants(g: Game, request: Request) {
  const p = g.players[request.actor];
  const defend = request.kind === "evade";
  if (p.role !== "主公" || !has(p, defend ? "护驾" : "激将") || ("called" in request && request.called)) return [];
  return seatOrder(g, g.turn.seat).filter(i => i !== p.seat && g.players[i].general?.faction === (defend ? "魏" : "蜀"));
}

export function lordTargets(g: Game, p: Player): Seat[] {
  const slash = g.scenario.cards.find(c => c.name === "杀");
  return slash ? targets(g, p, slash).filter((i): i is number => i !== null) : [];
}

function conversions(g: Game, p: Player, id: number, q: Prompt): string[] {
  const card = g.scenario.cards[id];
  const names: string[] = [];
  if (has(p, "武圣") && !isBlack(card)) names.push("杀");
  if (has(p, "龙胆")) {
    if (card.name === "闪") names.push("杀");
    if (card.effect.kind === "attack" && card.effect.aim === "other") names.push("闪");
  }
  if (has(p, "倾国") && isBlack(card) && (p.hand.includes(id) || p.storage.includes(id))) names.push("闪");
  if (has(p, "奇袭") && isBlack(card)) names.push("过河拆桥");
  if (has(p, "国色") && card.suit === "♦") names.push("乐不思蜀");
  if (has(p, "急救") && g.turn.seat !== p.seat && !isBlack(card) && q.kind === "rescue") names.push("桃");
  if (item(g, p, "weapon") === "朱雀羽扇" && card.name === "杀") names.push("火杀");
  return names.filter(name => name !== card.name);
}

function materials(g: Game, p: Player, q: Prompt) {
  const list: { card: number; as?: string; materials?: number[] }[] = [];
  const ids = [...p.hand, ...p.storage];
  for (const card of ids) list.push({ card });
  for (const card of [...ids, ...Object.values(p.equipment)]) {
    for (const as of conversions(g, p, card, q)) list.push({ card, as });
  }
  if (item(g, p, "weapon") === "丈八蛇矛") {
    for (let i = 0; i < ids.length; i++) {
      for (const other of ids.slice(i + 1)) list.push({ card: ids[i], as: "杀", materials: [ids[i], other] });
    }
  }
  return list;
}

export function responses(g: Game, q: Prompt): Action[] {
  return materials(g, g.players[q.actor], q).filter(m => canRespond(q, def(g, m)))
    .map(m => ({ actor: q.actor, at: g.revision, type: "respond", ...m }));
}

function activeSkills(g: Game, p: Player) {
  const out: string[] = [];
  const others = g.players.filter(t => p !== t && t.life === "alive");
  const males = others.filter(t => t.general?.gender === "男");
  const own = p.hand.length + Object.keys(p.equipment).length;
  const ready = (name: string) => has(p, name) && !g.turn.flags.includes(name);
  if (ready("苦肉")) out.push("苦肉");
  if (own && ready("制衡")) out.push("制衡");
  if (p.hand.length && ready("仁德")) out.push("仁德");
  if (p.hand.length && ready("反间")) out.push("反间");
  if (p.hand.length && ready("青囊") && g.players.some(t => t.life === "alive" && t.hp < t.maxHp)) out.push("青囊");
  if (p.hand.length >= 2 && ready("结姻") && males.some(t => t.hp < t.maxHp)) out.push("结姻");
  if (own && ready("离间") && males.some(a => males.some(t => canInstigate(g, p.seat, a.seat, t.seat)))) out.push("离间");
  if (p.hand.length && item(g, p, "treasure") === "木牛流马" && !g.turn.flags.includes("木牛流马")) out.push("木牛流马");
  if (p.role === "主公" && has(p, "激将") && lordTargets(g,p).length &&
    assistants(g,{ kind: "lordAttack", actor: p.seat, target: p.seat }).length) out.push("激将");
  return out;
}

/** A concrete witness to Kernel.progress. It is never selected automatically. */
export function fallback(g: Game): Action | null {
  const q = g.prompt;
  if (!q || g.result !== null) return null;
  const stamp = { actor:q.actor, at:g.revision };
  switch (q.kind) {
    case "draft":
    case "pick": return { ...stamp, type:"choose", index:0 };
    case "play": return { ...stamp, type:"end" };
    case "discard": return { ...stamp, type:"discard", card:g.players[q.actor].hand[0] };
    default: return { ...stamp, type:"pass" };
  }
}

/** Sole source of legal choices for all callers, including replays. */
export function legalActions(g: Game): Action[] {
  const q = g.prompt;
  if (!q || g.result !== null) return [];
  const p = g.players[q.actor];
  const stamp = { actor: q.actor, at: g.revision };
  const list: Action[] = [];
  if (q.kind === "draft") {
    g.draft!.pool[q.actor].forEach((_, index) => list.push({ ...stamp, type: "choose", index }));
  } else if (q.kind === "pick") {
    q.options.forEach((_, index) => list.push({ ...stamp, type: "choose", index }));
  } else if (q.kind === "play") {
    for (const material of materials(g, p, q)) {
      const { card } = material;
      const definition = def(g, material);
      const e = definition.effect;
      const valid = targets(g, p, definition, card);
      const play = { ...stamp, type: "play" as const, ...material };
      if (e.kind === "status" && e.recast) list.push({ ...stamp, type: "recast", card });
      const halberd = e.kind === "attack" && e.aim === "other" && p.hand.length === 1 &&
        p.hand.includes(card) && item(g, p, "weapon") === "方天画戟";
      for (const target of valid) {
        if (e.kind === "borrow" && target !== null) {
          for (const other of g.players) {
            if (other.seat === target || !canDuel(other) ||
              (other === p && has(p,"空城") && p.hand.length === 1 && p.hand.includes(card))) continue;
            if (distance(g, target, other.seat) <= reach(g.scenario, g.players[target])) {
              list.push({ ...play, target, extra: [other.seat] });
            }
          }
          continue;
        }
        list.push({ ...play, target });
        if (target !== null && (halberd || (e.kind === "status" && e.recast))) {
          for (const b of valid) {
            if (b === null || b <= target) continue;
            list.push({ ...play, target, extra: [b] });
            if (halberd) for (const c of valid) {
              if (c !== null && c > b) list.push({ ...play, target, extra: [b, c] });
            }
          }
        }
      }
    }
    for (const r of activeRules(g,p.seat)) list.push({...stamp,type:"activate",name:activeName(r.id)});
    for (const name of activeSkills(g, p)) list.push({ ...stamp, type: "activate", name });
    list.push({ ...stamp, type: "end" });
  } else if (q.kind === "discard") {
    for (const card of p.hand) list.push({ ...stamp, type: "discard", card });
  } else {
    list.push(...responses(g, q));
    if ((q.kind === "duel" || q.kind === "evade" || q.kind === "borrow") && assistants(g, q).length) {
      list.push({ ...stamp, type: "activate", name: q.kind === "evade" ? "护驾" : "激将" });
    }
    list.push({ ...stamp, type: "pass" });
  }
  return list;
}

export function sameAction(a: Action, b: Action): boolean {
  if (a.at !== b.at || a.actor !== b.actor || a.type !== b.type) return false;
  if (a.type === "choose" && b.type === "choose") return a.index === b.index;
  if (a.type === "activate" && b.type === "activate") return a.name === b.name;
  if ((a.type === "play" || a.type === "respond") && (b.type === "play" || b.type === "respond") &&
    (a.as !== b.as || JSON.stringify(a.materials) !== JSON.stringify(b.materials))) return false;
  if (a.type === "play" && b.type === "play" && JSON.stringify(a.extra) !== JSON.stringify(b.extra)) return false;
  if (("card" in a) !== ("card" in b) || ("target" in a) !== ("target" in b)) return false;
  return (!("card" in a) || ("card" in b && a.card === b.card)) &&
    (a.type !== "play" || (b.type === "play" && a.target === b.target));
}
