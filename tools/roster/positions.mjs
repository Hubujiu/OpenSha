// Controlled positions for the reviewed five-seat game. Every physical card
// is present once. Only the initial distribution is synthetic.
import assert from "node:assert/strict";
import {act, checkState, legalActions, perspective} from "../../engine/index.ts";
import {openingDeck} from "../../engine/deck.ts";
import {initialHp} from "../../engine/codes.ts";
import {productHeroes} from "../../standard/product-heroes.ts";
import {startChosenProductTable} from "../../standard/product-table.ts";

const hero = name => {
  const item = productHeroes.find(h => h.general.name === name);
  assert(item, "Expected a reviewed hero: " + name);
  return item;
};

export const opening = name => startChosenProductTable(hero(name).versionKey, 1).state;

export function position(names, hands = []) {
  const g = opening("张飞");
  assert.equal(g.first, 0);
  assert.equal(g.prompt.kind, "play");
  const available = productHeroes.map(h => h.general.name).filter(name => !names.includes(name));
  g.drawPile = openingDeck(g.scenario);
  for (const p of g.players) {
    p.general = hero(names[p.seat] ?? available.shift()).general;
    p.hp = p.maxHp = initialHp(p.general.hp, p.role, 5);
    p.hand = (hands[p.seat] ?? []).map(name => take(g, name));
  }
  g.trace = [];
  checkState(g);
  return g;
}

export function take(g, name, suit) {
  const i = g.drawPile.findIndex(id => g.scenario.cards[id].name === name && (!suit || g.scenario.cards[id].suit === suit));
  assert(i >= 0, "Missing card " + name);
  return g.drawPile.splice(i, 1)[0];
}

export function move(g, type, where = () => true) {
  const a = legalActions(g).find(a => a.type === type && where(a));
  assert(a, "Missing " + type + " at " + g.prompt?.kind);
  const before = JSON.stringify(g);
  const next = act(g, a);
  assert.equal(JSON.stringify(g), before, "A decision mutated its input");
  checkState(next);
  return next;
}

export const pick = (g, index = 0) => move(g, "choose", a => a.index === index);
export const choices = g => perspective(g, g.prompt.actor).prompt.options;
export const activate = (g, name) => move(g, "activate", a => a.name === name);
export const play = (g, name, target) => move(g, "play",
  a => (a.as ?? g.scenario.cards[a.card].name) === name && a.target === target);
export const respond = (g, name) => move(g, "respond", a => (a.as ?? g.scenario.cards[a.card].name) === name);
