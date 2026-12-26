import type { Behaviour, Card, Scenario } from "../engine/cards.ts";
import { table } from "./table.ts";

// Synthetic cases to exercise every path in the generic effect resolver.
const cases = {
  attack: { kind: "attack", aim: "other", ranged: true, limited: true, amount: 1, nature: "normal" },
  fire: { kind: "attack", aim: "other", ranged: true, limited: true, amount: 2, nature: "fire" },
  area: { kind: "attack", aim: "allOthers", ranged: false, limited: false, amount: 1, nature: "normal" },
  evade: { kind: "evade" },
  heal: { kind: "recover", amount: 1 },
  self: { kind: "recover", amount: 1, selfOnly: true },
  draw: { kind: "draw", amount: 2 },
  counter: { kind: "counter" },
  duel: { kind: "challenge" },
  link: { kind: "status", flag: "linked", aim: "any" },
  flip: { kind: "status", flag: "faceDown", aim: "other" },
  weapon: { kind: "equipment", slot: "weapon", value: 2 },
  armor: { kind: "equipment", slot: "armor", value: 1, consumable: true },
  skipPlay: { kind: "delay", when: { color: "black" }, then: { kind: "skip", phase: "play" } },
  skipDraw: { kind: "delay", when: { suit: "♥" }, then: { kind: "skip", phase: "draw" } },
  shock: { kind: "delay", when: { min: 2, max: 4 }, then: { kind: "damage", nature: "thunder", amount: 2 } },
} as const satisfies Record<string, Behaviour>;
export type Key = keyof typeof cases;
const cards: Card[] = [];
for (const name of Object.keys(cases) as Key[]) {
  for (let i = 0; i < 4; i++) {
    cards.push({
      name, suit: (["♠", "♥", "♣", "♦"] as const)[i], rank: i + 1, effect: cases[name],
      counterable: ["draw", "duel", "area", "skipPlay", "shock"].includes(name),
    });
  }
}
export const fixture: Scenario = {
  ...table, id: "fixture-v1", cards,
  seats: [0, 1, 2, 3].map(team => ({ team, maxHp: 4 })),
};
