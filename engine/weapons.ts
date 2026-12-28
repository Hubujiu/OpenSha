import type { Attack, BladeDefense, Effect, Game, Option } from "./model.ts";
import { cost } from "./abilities/payment.ts";
import { ask } from "./responses.ts";
import { assistants, distance, has, item, attackRange, responses, publicName } from "./rules.ts";
import { zoneOptions } from "./use.ts";
import { def, pick } from "./zones.ts";

export function silver(g: Game, actor: number) {
  const p = g.players[actor], card = p.equipment.weapon;
  if (card == null || item(g, p, "weapon") !== "银月枪") return;
  const options: Option[] = [];
  for (const t of g.players) {
    if (t === p || t.life !== "alive" || distance(g,actor,t.seat) > attackRange(g,p)) continue;
    options.push({ label: publicName(t), target: t.seat, priority: 1, steps: [
      { kind: "logSkill", actor, name: "银月枪" },
      { kind: "attack", source: actor, target: t.seat, card, damage: 1, nature: "normal" },
    ] });
  }
  if (options.length) pick(g, actor, "银月枪 · 选择目标", [...options,{ label: "放弃", steps: [] }]);
}

export function twin(g: Game, source: number, target: number) {
  const t = g.players[target];
  const draw: Effect = { kind: "draw", actor: source, count: 1 };
  if (!t.hand.length) { g.stack.push(draw); return; }
  const options: Option[] = t.hand.map(card => ({ label: "弃置" + g.scenario.cards[card].name, card,
    steps: [{ kind: "discard", actor: target, card }] }));
  pick(g, target, "雌雄双股剑", [...options, { label: "令对方摸牌", priority: 1, steps: [draw] }]);
}

export function defend(g: Game, a: Attack, allowArmor: boolean) {
  const p = g.players[a.target];
  if (p.life === "dead") return;
  const request = { kind: "evade" as const, actor: p.seat, source: a.source, damage: a.damage,
    nature: a.nature, card: a.card, attack: a, called: a.helpOffered };
  if (allowArmor && !a.ignoreArmor && item(g, p, "armor") === "八卦阵") {
    const seats = assistants(g, request);
    if (seats.length) {
      const attack: Attack = { ...a, helpOffered:true };
      pick(g, p.seat, "护驾", [
        { label:"请求魏将出闪", priority:1, steps:[{ kind:"logSkill",actor:p.seat,name:"护驾" },
          { kind:"request", request:{ ...request,attack },seats }] },
        { label:"自己响应", steps:[attack] },
      ]);
      return;
    }
    pick(g, p.seat, "八卦阵", [
      { label: "判定出闪", priority: 2, steps: [{ kind: "judgeStart", judge: { actor: p.seat, reason: "八卦阵", attack: a } }] },
      { label: "放弃", steps: [{ kind: "evade", attack: a }] },
    ]);
  } else ask(g, request);
}

export function hit(g: Game, a: Attack) {
  const { source, target } = a;
  const p = g.players[source], t = g.players[target];
  const e = def(g, a).effect;
  const weapon = e.kind === "attack" && e.aim === "other" ? item(g, p, "weapon") : "";
  const harm: Effect = { kind: "damage", source, target, nature: a.nature, damage: a.damage,
    spread: true, ignoreArmor: a.ignoreArmor, card: a.virtual?undefined:a.card, materials: a.materials,...(a.virtual?{huomoToken:a.huomoToken}:{}),
    slash:e.kind==="attack" && e.aim==="other" };
  if (weapon === "寒冰剑" && (t.hand.length || Object.keys(t.equipment).length)) {
    pick(g, source, "寒冰剑", [
      { label: "防止伤害，弃对方两张牌", steps: [{ kind: "ice", source, target, left: 2 }] },
      { label: "造成伤害", priority: 2, steps: [harm] },
    ]);
    return;
  }
  if (weapon === "麒麟弓") {
    const options: Option[] = [];
    for (const card of [t.equipment.offensive, t.equipment.defensive]) {
      if (card != null) options.push({ label: "弃置" + g.scenario.cards[card].name, priority: 2,
        steps: [{ kind: "discard", actor: target, card }, harm] });
    }
    if (options.length) {
      options.push({ label: "放弃", steps: [harm] });
      pick(g, source, "麒麟弓", options);
      return;
    }
  }
  g.stack.push(harm);
}

export function ice(g: Game, e: Extract<Effect, { kind: "ice" }>) {
  if (e.left === 2) g.stack.push({ ...e, left: 1 });
  const options = zoneOptions(g, e.source, e.target, false, false);
  pick(g, e.source, "寒冰剑 · 弃牌", options);
}

export function miss(g: Game, a: Attack, defense?:BladeDefense) {
  const { source, target } = a;
  const p = g.players[source];
  const e = def(g, a).effect;
  if (e.kind !== "attack" || e.aim !== "other" || p.life === "dead") return;
  const weapon = item(g, p, "weapon");
  const options: Option[] = [];
  if (weapon === "青龙偃月刀" && !(has(g.players[target], "空城") && !g.players[target].hand.length)) {
    const list = responses(g, { kind: "borrow", actor: source, target, source });
    for (const r of list) if (r.type === "respond") {
      options.push({ label: def(g, r).name, card: r.card, priority: 2,
        steps: [{ kind: "launch", use: { actor: source, target, card: r.card, materials: r.materials, as: r.as } }] });
    }
  }
  if (weapon === "贯石斧") {
    const ids = [...p.hand, ...Object.values(p.equipment).filter(id => id !== p.equipment.weapon)];
    for (let i = 0; i < ids.length; i++) for (const j of ids.slice(i + 1)) {
      const x = ids[i];
      options.push({ label: g.scenario.cards[x].name + "＋" + g.scenario.cards[j].name, priority: a.damage - 1,
        steps: [cost(source, weapon, [x, j]),
          { kind: "hit", attack: a }] });
    }
  }
  if (options.length) {
    options.push({ label: "放弃", steps: [] });
    pick(g, source, weapon!, options);
    if(weapon==="青龙偃月刀"&&g.prompt?.kind==="pick")g.prompt={...g.prompt,blade:{attack:a,...(defense?{defense}:{})}};
  }
}
