import {yieldBetweenActions} from "./yield.ts";
import { expect, test } from "nsh/test";
import { table } from "./table.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { matches } from "../engine/cards.ts";
import { act, createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import { encode, newMatch, restore, submit } from "../engine/match.ts";
import { phases } from "../engine/model.ts";
import type { Action, Game } from "../engine/model.ts";
import { distance, legalActions, reach } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { fixture } from "./fixtures.ts";
import type { Key } from "./fixtures.ts";

function take(g: Game, name: Key, rank?: number) {
  const i = g.drawPile.findIndex(id => {
    const c = g.scenario.cards[id];
    return c.name === name && (!rank || c.rank === rank);
  });
  if (i < 0) throw new Error("Missing test card: " + name);
  return g.drawPile.splice(i, 1)[0];
}

function setup(...hands: Key[][]): Game {
  const g = createGame({ ...fixture, seats: fixture.seats.slice(0, hands.length) }, 42);
  g.drawPile = g.scenario.cards.map((_, i) => i);
  g.players.forEach((p, i) => { p.hand = hands[i].map(k => take(g, k)); });
  checkState(g);
  return g;
}

function move(g: Game, type: Action["type"], key?: Key, target?: number) {
  const a = legalActions(g).find(a => a.type === type &&
    (!key || ("card" in a && g.scenario.cards[a.card].name === key)) &&
    (target == null || (a.type === "play" && a.target === target)));
  if (!a) throw new Error("No such action: " + [type, key, target].join(" ") + " for " + JSON.stringify(g.prompt));
  const before = JSON.stringify(g);
  const next = act(g, a);
  expect(JSON.stringify(g)).toBe(before);
  checkState(next);
  return next;
}
const play = (g: Game, key: Key, seat?: number) => move(g, "play", key, seat);
const respond = (g: Game, key: Key) => move(g, "respond", key);
const end = (g: Game) => move(g, "end");
const pass = (g: Game) => move(g, "pass");
const can = (g: Game, key: Key, seat?: number) => legalActions(g).some(a => a.type === "play" &&
  g.scenario.cards[a.card].name === key && (seat === undefined || a.target === seat));

test("dealing, six ordered phases, mandatory hand limit and seat change", () => {
  let g = createGame(table, 1);
  expect(g.players.map(p => p.hand.length)).toEqual([6, 4]);
  expect(g.turn).toMatchObject({ number: 1, seat: 0, round: 1, phase: "play" });
  g = end(g);
  expect(g.prompt).toEqual({ kind: "discard", actor: 0, count: 2 });
  expect(legalActions(g).every(a => a.type === "discard")).toBe(true);
  g = move(g, "discard");
  expect(g.prompt).toMatchObject({ count: 1 });
  g = move(g, "discard");
  expect(g.players[0].hand.length).toBe(4);
  expect(g.turn).toMatchObject({ seat: 1, phase: "play", number: 2 });
  expect(g.events.flatMap(e => e.turn === 1 && e.type === "phase" ? [e.phase] : [])).toEqual(phases);
});

test("commands check owner, physical card, target, phase, turn and revision", () => {
  const g = setup(["attack", "evade"], ["draw"]);
  const a = legalActions(g)[0];
  if (a.type !== "play") throw new Error("Fixture");
  const before = JSON.stringify(g);
  for (const bad of [
    { ...a, actor: 1 }, { ...a, target: 0 }, { ...a, target: 77 }, { ...a, card: g.players[1].hand[0] },
    { ...a, card: g.players[0].hand[1] }, { ...a, at: 10 }, { ...a, type: "discard" as const },
  ]) expect(() => act(g, bad)).toThrow(/Illegal/);
  expect(() => act(act(g, a), a)).toThrow(/Illegal/);
  expect(JSON.stringify(g)).toBe(before);
});

test("attack priority, response, limit and reset across rounds", () => {
  let g = setup(["attack", "attack"], ["evade"]);
  g = play(g, "attack", 1);
  expect(g.prompt).toMatchObject({ kind: "evade", actor: 1 });
  expect(g.resolving).toHaveLength(1);
  expect(g.discardPile).toHaveLength(0);
  g = respond(g, "evade");
  expect(g.turn.attacks).toBe(1);
  expect(g.players[1].hp).toBe(4);
  expect(g.discardPile).toHaveLength(2);
  expect(can(g, "attack")).toBe(false);
  g = end(end(g));
  expect(g.turn.round).toBe(2);
  expect(can(g, "attack")).toBe(true);
});

test("declining, damage, full-health restrictions and healing", () => {
  let g = setup(["attack", "heal"], ["evade", "heal"]);
  expect(can(g, "heal")).toBe(false);
  g = pass(play(g, "attack"));
  expect(g.players[1].hp).toBe(3);
  expect(g.players[1].hand).toHaveLength(2);
  g = play(end(g), "heal");
  expect(g.players[1].hp).toBe(4);
});

test("no universal action cost, only the configured attack limit applies", () => {
  let g = setup(["weapon", "armor", "link", "attack"], []);
  for (const key of ["weapon", "armor", "link", "attack"] as Key[]) g = play(g, key);
  expect(g.players[1].hp).toBe(3);
  expect(g.players[0].hand).toHaveLength(0);
  expect(g.turn.attacks).toBe(1);
});

test("distance ignores dead seats, weapon replacement and range", () => {
  let g = setup(["attack", "weapon", "weapon"], [], [], []);
  expect(distance(g, 0, 2)).toBe(2);
  expect(can(g, "attack", 2)).toBe(false);
  g = play(g, "weapon");
  expect(reach(g.scenario, g.players[0])).toBe(2);
  expect(can(g, "attack", 2)).toBe(true);
  const old = g.players[0].equipment.weapon;
  g = play(g, "weapon");
  expect(g.discardPile).toContain(old);
  g.players[1].hp = 1;
  g = play(g, "attack", 1);
  expect(distance(g, 0, 2)).toBe(1);
  expect(can(g, "attack", 1)).toBe(false);
  expect(end(g).turn.seat).toBe(2);
});

test("shield and equipment mitigation do not trigger elemental propagation", () => {
  let g = setup(["fire"], [], []);
  g.players[1].equipment.armor = take(g, "armor");
  g.players[1].shield = 1;
  g.players[1].linked = g.players[2].linked = true;
  g = play(g, "fire", 1);
  expect(g.players[1].shield).toBe(0);
  expect(g.players[1].equipment.armor).toBeUndefined();
  expect(g.players[1].hp).toBe(4);
  expect(g.players[2].linked).toBe(true);
});

test("negative hp requires repeated rescue; one seat may use multiple cards", () => {
  let g = setup(["fire"], ["heal", "heal"]);
  g.players[1].hp = 1;
  g = play(g, "fire");
  expect(g.players[1].hp).toBe(-1);
  expect(g.prompt).toMatchObject({ kind: "rescue", actor: 1, target: 1 });
  g = respond(g, "heal");
  expect(g.players[1]).toMatchObject({ hp: 0, life: "dying" });
  expect(g.prompt?.actor).toBe(1);
  g = respond(g, "heal");
  expect(g.players[1]).toMatchObject({ hp: 1, life: "alive" });
  expect(g.prompt).toEqual({ kind: "play", actor: 0 });
});

test("rescue priority, restricted recovery, death and cleanup of every zone", () => {
  let g = setup(["attack", "self"], ["heal", "weapon"], ["heal"]);
  const t = g.players[1];
  t.hp = 1;
  t.equipment.weapon = take(g, "weapon");
  t.delays.push({ card: take(g, "skipDraw"), source: 2 });
  g = play(g, "attack", 1);
  expect(g.prompt?.actor).toBe(1);
  g = pass(g);
  expect(g.prompt?.actor).toBe(2);
  g = pass(g);
  expect(g.players[1]).toMatchObject({ life: "dead", hand: [], delays: [], equipment: {} });
  expect(g.discardPile).toHaveLength(5);
  expect(g.result).toBeNull();
});

test("a chain pauses for rescue and propagates actual loss only once", () => {
  let g = setup(["fire"], ["self"], [], []);
  g.players.forEach(p => { p.linked = true; });
  g.players[1].hp = 1;
  g.players[1].shield = 1;
  g.players[3].shield = 1;
  g = play(g, "fire", 1);
  expect(g.players[1].linked).toBe(false);
  expect(g.players[2].linked).toBe(true);
  expect(g.players[2].hp).toBe(4);
  g = respond(g, "self");
  expect(g.players.map(p => p.hp)).toEqual([3, 1, 3, 4]);
  expect(g.players.every(p => !p.linked)).toBe(true);
  expect(g.events.filter(e => e.type === "damage")).toHaveLength(3);
});

test("victory waits for an entire wave, including simultaneous extinction", () => {
  let g = setup(["fire"], []);
  g.players.forEach(p => { p.hp = 1; p.linked = true; });
  g = play(g, "fire", 1);
  expect(g.result).toBe("draw");
  expect(g.prompt).toBeNull();
  expect(legalActions(g)).toHaveLength(0);
  expect(() => act(g, { actor: 0, type: "end", at: g.revision })).toThrow(/Illegal/);
});

test("counter chains reverse the same effect without replaying its cost", () => {
  let g = setup(["draw", "counter"], ["counter"]);
  g = play(g, "draw");
  expect(g.prompt).toMatchObject({ kind: "counter", actor: 1, cancelled: false });
  g = respond(g, "counter");
  expect(g.prompt).toMatchObject({ kind: "counter", actor: 0, cancelled: true });
  const cancelled = pass(g);
  expect(cancelled.players[0].hand).toHaveLength(1);
  expect(cancelled.events.some(e => e.type === "cancel")).toBe(true);
  g = respond(g, "counter");
  expect(g.players[0].hand).toHaveLength(2);
  expect(g.discardPile).toHaveLength(3);
  expect(g.events.filter(e => e.type === "play")).toHaveLength(1);
});

test("area resolution resumes after evasion, death and subsequent target", () => {
  let g = setup(["area"], ["evade"], [], ["evade"]);
  g.players[2].hp = 1;
  g = play(g, "area");
  expect(g.prompt?.actor).toBe(1);
  g = respond(g, "evade");
  expect(g.players[2].life).toBe("dead");
  expect(g.prompt?.actor).toBe(3);
  g = pass(g);
  expect(g.players[3].hp).toBe(3);
  expect(g.prompt?.actor).toBe(0);
});

test("alternating responses consume no proactive attack allowance", () => {
  let g = setup(["duel", "attack", "attack"], ["attack"]);
  g = play(g, "duel");
  g = respond(g, "attack");
  g = respond(g, "attack");
  expect(g.players[1].hp).toBe(3);
  expect(can(g, "attack")).toBe(true);
});

test("death of turn owner during a response skips the owner's remaining phases", () => {
  let g = setup(["duel"], ["attack"], []);
  g.players[0].hp = 1;
  g = respond(play(g, "duel", 1), "attack");
  expect(g.players[0].life).toBe("dead");
  expect(g.prompt).toEqual({ kind: "play", actor: 1 });
  expect(g.turn.number).toBe(2);
});

test("delays reject duplicates, judge newest first, then skip only affected phases", () => {
  let g = setup(["skipDraw", "skipPlay", "skipPlay"], [], []);
  g = play(g, "skipDraw", 1);
  g = play(g, "skipPlay", 1);
  expect(can(g, "skipPlay", 1)).toBe(false);
  const red = take(g, "attack", 2);
  const black = take(g, "attack", 1);
  g.drawPile.push(red, black);
  g = end(g);
  expect(g.turn.seat).toBe(2);
  expect(g.players[1].hand).toHaveLength(0);
  expect(g.players[1].delays).toHaveLength(0);
  expect(g.events.flatMap(e => e.type === "judgement" ? [e.revealed] : [])).toEqual([black, red]);
  expect(g.events.flatMap(e => e.type === "skip" ? [e.phase] : [])).toEqual(["draw", "play"]);
});

test("a missed judgement discards both cards and does not skip play", () => {
  let g = play(setup(["skipPlay"], []), "skipPlay", 1);
  g.drawPile.push(take(g, "attack", 2));
  g = end(g);
  expect(g.discardPile).toHaveLength(2);
  expect(g.prompt).toEqual({ kind: "play", actor: 1 });
  expect(g.players[1].hand).toHaveLength(2);
  expect(matches(fixture.cards[1], { min: 2, max: 2, suit: "♥" })).toBe(true);
});

test("a fatal judgement drops older pending delays and never draws for the dead", () => {
  let g = setup(["skipPlay", "shock"], [], []);
  g.players[1].hp = 1;
  g = play(play(g, "skipPlay", 1), "shock", 1);
  g.drawPile.push(take(g, "attack", 2));
  g = end(g);
  expect(g.players[1].life).toBe("dead");
  expect(g.turn.seat).toBe(2);
  expect(g.events.filter(e => e.type === "judgement")).toHaveLength(1);
  expect(g.events.some(e => e.type === "draw" && e.actor === 1 && e.turn > 0)).toBe(false);
});

test("face down skips a single turn and preserves delayed effects", () => {
  let g = setup(["flip", "skipDraw"], []);
  g = end(play(play(g, "flip", 1), "skipDraw", 1));
  expect(g.turn.seat).toBe(0);
  expect(g.players[1].faceDown).toBe(false);
  expect(g.players[1].delays).toHaveLength(1);
  expect(g.events.filter(e => e.type === "skip")).toHaveLength(6);
  g = end(g);
  expect(g.players[1].delays).toHaveLength(0);
  expect(g.turn.seat).toBe(1);
});

test("an empty draw pile never recycles the card being resolved", () => {
  let g = setup(["draw"], []);
  const id = g.players[0].hand[0];
  g.discardPile.push(...g.drawPile.splice(0));
  g = play(g, "draw");
  expect(g.players[0].hand).toHaveLength(2);
  expect(g.players[0].hand).not.toContain(id);
  expect(g.discardPile).toEqual([id]);
  expect(g.events.some(e => e.type === "shuffle")).toBe(true);
});

test("no drawable cards is a valid state and the turn still advances", () => {
  const tiny = { ...table, cards: table.cards.slice(0, 2), initialHand: 1 };
  const g = end(createGame(tiny, 0));
  expect(g.players[1].hand).toHaveLength(1);
  expect(g.turn.seat).toBe(1);
});

test("public views expose neither future draws nor opponents' hands or legal choices", () => {
  const g = setup(["attack"], ["evade"]);
  const v = perspective(g, 1);
  expect(v.actions).toHaveLength(0);
  expect(v.hand).toEqual(g.players[1].hand);
  expect(v.players[0].handSize).toBe(1);
  for (const key of ["seed", "rng", "stack", "drawPile"]) expect(key in v).toBe(false);
  expect("hand" in v.players[0]).toBe(false);
  expect(() => chooseBotAction(v)).toThrow();
});

test("save, resume during evasion, and replay the same commands exactly", () => {
  let m = newMatch(table, 1);
  const attack = legalActions(m.state).find(a => a.type === "play" && table.cards[a.card].effect.kind === "attack")!;
  m = submit(m, attack);
  expect(m.state.prompt?.kind).toBe("evade");
  const restored = restore(table, encode(m));
  expect(restored).toEqual(m);
  const action = chooseBotAction(perspective(m.state, 1));
  expect(submit(m, action)).toEqual(submit(restored, action));
  expect(() => restore(fixture, encode(m))).toThrow();
  expect(() => restore(table, encode({ ...m, moves: [attack, attack] }))).toThrow();
  expect(() => restore(table, "{")).toThrow();
});

test("invalid initial state is rejected before play", () => {
  expect(() => createGame(table, -1)).toThrow();
  expect(() => createGame({ ...table, initialHand: 1000 }, 1)).toThrow();
  expect(() => createGame({ ...table, seats: [{ team: 0, maxHp: 0 }] }, 1)).toThrow();
});

test("automated sessions maintain all zone invariants through victory and replay", async () => {
  for (const scenario of [table, fixture]) {
    let m = newMatch(scenario, 17);
    while (m.state.prompt && m.state.revision < 1000) {
      if(m.state.revision%32===0)await yieldBetweenActions();
      checkState(m.state);
      m = submit(m, chooseBotAction(perspective(m.state, m.state.prompt.actor)));
    }
    checkState(m.state);
    expect(m.state.result).not.toBeNull();
    await yieldBetweenActions();
    expect(restore(scenario, encode(m))).toEqual(m);
  }
});
