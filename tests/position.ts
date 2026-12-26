import { expect } from "nsh/test";
import type { Role, Seat, Suit } from "../engine/cards.ts";
import { act, createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import type { Action, Game } from "../engine/model.ts";
import { legalActions } from "../engine/rules.ts";
import { definePack } from "../engine/ruleset/pack.ts";
import type { Definition } from "../engine/ruleset/pack.ts";
import { generals, identity } from "../standard/identity.ts";
import { pack } from "../standard/pack.ts";

export function run(g: Game, f: (a: Action) => boolean, label: string) {
  const a = legalActions(g).find(f);
  if (!a) throw new Error("Missing " + label + " at " + JSON.stringify(g.prompt));
  const before = JSON.stringify(g);
  const next = act(g, a);
  checkState(next);
  expect(JSON.stringify(g)).toBe(before);
  return next;
}

export const choose = (g: Game, index = 0) => run(g, a => a.type === "choose" && a.index === index, "choice " + index);
export const end = (g: Game) => run(g, a => a.type === "end", "end");
export const pass = (g: Game) => run(g, a => a.type === "pass", "pass");
export const play = (g: Game, name: string, target?: Seat, other?: Seat) => run(g, a => a.type === "play" &&
  (a.as ?? pack[a.card].name) === name && (target == null || a.target === target)
  && (other == null || a.extra?.[0] === other), name);
export const respond = (g: Game, name: string) => run(g, a => a.type === "respond" && (a.as ?? pack[a.card].name) === name, name);
export const can = (g: Game, name: string, seat?: Seat) => legalActions(g).some(a => a.type === "play" &&
  (a.as ?? pack[a.card].name) === name && (seat == null || a.target === seat));

export function take(g: Game, name: string, suit?: Suit, rank?: number) {
  const i = g.drawPile.findIndex(id => pack[id].name === name &&
    (!suit || pack[id].suit === suit) && (!rank || pack[id].rank === rank));
  if (i < 0) throw new Error("No card: " + name);
  return g.drawPile.splice(i, 1)[0];
}

// Controlled positions retain all 162 physical cards. Only setup skips the
// draft; every subsequent decision goes through the public command boundary.
export function setup(hands: string[][], rules?: Definition[]): Game {
  let g = createGame({ ...identity(5), rulePack: rules && definePack(rules) }, 0);
  while (g.draft) g = choose(g, 0);
  g.drawPile = pack.map((_, i) => i);
  const roles: Role[] = ["主公", "反贼", "忠臣", "反贼", "内奸"];
  g.players.forEach((p, i) => {
    p.general = undefined;
    p.role = roles[i];
    p.maxHp = p.hp = i === 0 ? 5 : 4;
    p.hand = (hands[i] ?? []).map(n => take(g, n));
  });
  g.trace = [];
  checkState(g);
  return g;
}
export function hero(g: Game, seat: Seat, name: string) {
  g.players[seat].general = generals.find(h => h.name === name)!;
}
export function equip(g: Game, s: Seat, name: string) {
  const id = take(g, name);
  const e = pack[id].effect;
  if (e.kind !== "equipment") throw new Error("fixture");
  g.players[s].equipment[e.slot] = id;
}
export function dead(g: Game, ...seats: number[]) {
  for (const s of seats) {
    g.players[s].hp = 0;
    g.players[s].life = "dead";
  }
}
