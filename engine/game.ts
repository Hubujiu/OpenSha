import { activeName, activeRules, drawCount } from "./ruleset/core.ts";
import { statusChange } from "./status.ts";
import { checkScenario } from "./cards.ts";
import type { Scenario, Seat } from "./cards.ts";
import { resolveEffect } from "./effects.ts";
import { answer } from "./responses.ts";
import { commit } from "./use.ts";
import { phases } from "./model.ts";
import type { Action, Effect, Game, Phase, Player, Turn } from "./model.ts";
import { assistants, seatOrder, has, legalActions, sameAction } from "./rules.ts";
import { detach, draw, emit, trace } from "./zones.ts";
import { chooseGeneral, finish, prepareDraft } from "./identity.ts";
import { discard } from "./movement.ts";
import { tick } from "./schedule.ts";
import { spend } from "./usage.ts";
import { rule } from "./vm.ts";
import { authorize, certify, checkFrame, checkOpening, command, project } from "./kernel.ts";

function turn(seat: Seat, number: number, round: number): Turn {
  return { seat, anchor:seat, number, round, phase: "prepare", skipped: [], attacks: 0, wine: false, drank: false, pending: false, extra: false, flags: [] };
}

function begin(g: Game, seat: Seat, extra = false) {
  const p = g.players[seat];
  tick(g,extra ? "extra" : "normal",seat);
  if (p.life === "dead") return;
  const anchor = g.turn.anchor;
  g.turn = turn(seat, g.turn.number + 1, g.turn.round || 1);
  g.turn.extra = extra;
  g.ruleMarks = [];
  if (extra) g.turn.anchor = anchor;
  emit(g, { type: "turn", actor: seat });
  if (!extra) g.stack.push({ kind: "next", after: seat });
  if (p.faceDown) {
    statusChange(g,p,"faceUp",0);
    emit(g, { type: "flip", actor: seat, active: false });
    for (const phase of phases) {
      tick(g,"phase",phases.indexOf(phase));
      g.turn.phase = phase;
      emit(g, { type: "skip", actor: seat, phase });
    }
    return;
  }
  // Stack order is the reverse of play order. A phase may place effects on
  // top, but it never needs to call another phase, even after a skipped turn.
  for (const phase of [...phases].reverse()) g.stack.push({ kind: "phase", phase });
}

function resume(g: Game) {
  const { seat, phase } = g.turn;
  const p = g.players[seat];
  if (p.life !== "alive") return;
  if (phase === "play") g.prompt = { kind: "play", actor: seat };
  if (phase === "discard") {
    const count = rule("overflow",p.hand.length,p.hp);
    if (count > 0) g.prompt = { kind: "discard", actor: seat, count };
  }
}

function enter(g: Game, phase: Phase, checked = false) {
  const actor = g.turn.seat;
  const p = g.players[actor];
  if (p.life !== "alive") {
    tick(g,"phase",phases.indexOf(phase));
    g.turn.phase = phase;
    return;
  }
  if (phase === "discard" && !checked && !g.turn.skipped.includes(phase) &&
      rule("closePlay",p.hand.length,p.hp,+(has(p,"克己") && !g.turn.flags.includes("usedAttack"))) === 2) {
    g.prompt = { kind:"pick", actor, title:"克己", keji:true, options:[
      { label: "跳过弃牌", priority: 2, steps: [{ kind: "logSkill", actor, name: "克己" }, { kind: "skip", phase }, { kind: "phase", phase, checked:true }] },
      { label: "弃牌", steps: [{ kind: "phase", phase, checked: true }] },
    ] };
    return;
  }
  tick(g,"phase",phases.indexOf(phase));
  g.turn.phase = phase;
  if (g.turn.skipped.includes(phase)) {
    emit(g, { type: "skip", actor, phase });
    return;
  }
  emit(g, { type: "phase", actor, phase });
  g.stack.push({ kind: "phaseBody", phase });
  trace(g, { point: phase, actor });
}

function phaseBody(g: Game, phase: Phase) {
  const actor = g.turn.seat;
  const p = g.players[actor];
  if (p.life !== "alive") return;
  switch (phase) {
    case "prepare":
      for (const name of ["洛神", "观星"]) if (has(p, name)) g.stack.push({ kind: "skill", actor, name });
      break;
    case "judge":
      // The most recently attached delayed card resolves first.
      for (const { card } of p.delays) g.stack.push({ kind: "judge", card });
      break;
    case "draw": {
      const name = ["突袭", "裸衣"].find(s => has(p, s));
      if (name) g.stack.push({ kind: "skill", actor, name });
      else draw(g, p, drawCount(g));
      break;
    }
    case "play": resume(g); break;
    case "discard": resume(g); break;
    case "end":
      if (g.turn.wine) spend(g,"expire");
      break;
  }
}

// Test scenarios without identities settle a whole effect before checking teams.
function checkOutcome(g: Game) {
  if (g.scenario.identity) return;
  const teams = new Set(g.players.filter(p => p.life !== "dead").map(p => p.team));
  if (teams.size === 0) finish(g, "draw", []);
  else if (teams.size === 1) finish(g, [...teams][0], g.players.filter(p => teams.has(p.team)).map(p => p.seat));
}

function advance(g: Game) {
  let depth = 0;
  while (!g.prompt && g.result === null) {
    if (++depth > 10000) throw new Error("Runaway effect loop");
    const e = g.stack.pop();
    if (!e) throw new Error("Missing continuation");
    if (e.kind === "resume" || e.kind === "phase" || e.kind === "judge" || e.kind === "next") {
      checkOutcome(g);
      if (g.result !== null) return;
    }
    switch (e.kind) {
      case "start": begin(g, e.seat, e.extra); break;
      case "phase": enter(g, e.phase, e.checked); break;
      case "skip":
        g.turn.skipped.push(e.phase);
        break;
      case "phaseBody": phaseBody(g, e.phase); break;
      case "resume": resume(g); break;
      case "next": {
        const extra = g.extraTurns.pop();
        if (extra !== undefined) {
          g.stack.push(e, { kind: "start", seat: extra, extra: true });
          break;
        }
        const seat = seatOrder(g, e.after + 1)[0];
        const order = (s: Seat) => (s - g.first + g.players.length) % g.players.length;
        if (order(seat) <= order(e.after)) g.turn.round++;
        g.stack.push({ kind: "start", seat });
        break;
      }
      case "extraTurn": tick(g,"enqueue",e.target); g.extraTurns.push(e.target); break;
      default: resolveEffect(g, e);
    }
  }
}

/** Starts at the first decision, with all dealing and phase events recorded. */
export function createGame(scenario: Scenario, seed: number): Game {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Invalid seed");
  const rules = checkScenario(scenario);
  const players = scenario.seats.map(({ team, maxHp, general }, seat): Player => ({
    seat, team, general:scenario.identity ? undefined : general, hp: maxHp, maxHp,
    life: "alive", linked: false, faceDown: false, shield: 0, hand: [], storage: [], equipment: {}, delays: [],
  }));
  const g: Game = {
    scenario, rules, ruleMarks:[], journal:[], seed, rng: seed, players, changes:players.map(()=>[]), edits:players.map(()=>[]), modes:[], bonuses:0, transfers:[], ticks:[], deaths:[], initialOrder:[], revision: 0, turn: turn(0, 0, 0),
    drawPile: scenario.cards.map((_, i) => i), discardPile: [], resolving: [], market: [], trace: [],
    first: 0, draft: null, winners: [], extraTurns: [],
    stack: [], result: null, prompt: null, events: [], sequence: 0,
  };
  prepareDraft(g);
  advance(g);
  if (scenario.identity) checkOpening(project(g));
  return g;
}

// All existing stack entries and events are immutable. Only the arrays that
// hold them need copying. The same input can branch into independent games.
function fork(g: Game): Game {
  return {
    ...g, ruleMarks:[...g.ruleMarks], journal:[], revision: g.revision + 1, prompt: null, changes:g.players.map(()=>[]), edits:g.players.map(()=>[]), modes:[], bonuses:0, transfers:[], ticks:[], deaths:[], initialOrder:[],
    draft: g.draft ? { ...g.draft, order: [...g.draft.order] } : null,
    turn: { ...g.turn, skipped: [...g.turn.skipped], flags: [...g.turn.flags] },
    extraTurns: [...g.extraTurns],
    players: g.players.map(p => ({
      ...p, hand: [...p.hand], storage: [...p.storage], equipment: { ...p.equipment }, delays: [...p.delays],
    })),
    drawPile: [...g.drawPile], discardPile: [...g.discardPile], resolving: [...g.resolving],
    stack: [...g.stack], events: [...g.events], market: [...g.market], trace: [...g.trace],
  };
}

/** Pure command boundary. Rejects wrong-seat, stale, wrong-phase, forged
 * target and unavailable-card commands before touching the input. */
export function act(previous: Game, input: Action): Game {
  const q = previous.prompt;
  const action = legalActions(previous).find(a => sameAction(a, input));
  if (!q || !action) throw new Error("Illegal action at step " + previous.revision);
  const before = previous.scenario.identity ? project(previous) : null;
  if (before) {
    checkFrame(before);
    authorize(before,command(action));
  }
  const g = fork(previous);
  const actor = action.actor;
  switch (action.type) {
    case "activate":
      if (q.kind === "evade" || q.kind === "duel" || q.kind === "borrow") {
        emit(g, { type: "skill", actor, name: action.name });
        g.stack.push({ kind: "request", request: q, seats: assistants(g,q) });
      } else {
        const r = activeRules(g,actor).find(r=>activeName(r.id) === action.name);
        g.stack.push({kind:"resume"});
        if (r) {
          g.turn.flags.push(action.name);
          trace(g,{point:"主动发动",actor,amount:r.id});
        } else g.stack.push({kind:"selectSkill",actor,name:action.name,cards:[],targets:[]});
      }
      break;
    case "choose":
      if (q.kind === "draft") chooseGeneral(g, actor, action.index);
      else if (q.kind === "pick") g.stack.push(...[...q.options[action.index].steps].reverse());
      break;
    case "play": commit(g, { actor, card: action.card, target: action.target, extra: action.extra,
      as: action.as, materials: action.materials }); break;
    case "recast":
      g.stack.push({ kind: "resume" }, { kind: "draw", actor, count: 1 });
      discard(g,action.card,detach(g,g.players[actor],action.card));
      emit(g, { type: "recast", actor, card: action.card });
      break;
    case "end": break;
    case "discard":
      g.stack.push({ kind: "resume" });
      discard(g,action.card,detach(g,g.players[actor],action.card));
      emit(g, { type: "discard", actor, card: action.card });
      break;
    case "respond":
    case "pass":
      if (q.kind === "play" || q.kind === "discard" || q.kind === "draft" || q.kind === "pick") throw new Error("Unexpected response");
      answer(g, q, action.type === "pass" ? null : action);
      break;
  }
  advance(g);
  if (before) certify(before,project(g),command(action));
  return g;
}
