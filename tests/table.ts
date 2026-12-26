import type { Card, Scenario, Suit } from "../engine/cards.ts";

// Small synthetic deck to isolate command validation and team outcomes.
const cards: Card[] = [];
for (const suit of ["♠", "♥", "♣", "♦"] as Suit[]) {
  for (let rank = 1; rank <= 13; rank++) {
    const face = { rank, suit };
    if (rank <= 8) {
      cards.push({ ...face, name: "攻击", effect: {
        kind: "attack", aim: "other", amount: 1, nature: "normal", ranged: true, limited: true,
      } });
    } else if (rank <= 11) {
      cards.push({ ...face, name: "闪避", effect: { kind: "evade" } });
    } else if (rank === 12) {
      cards.push({ ...face, name: "回复", effect: { kind: "recover", amount: 1 } });
    } else {
      cards.push({ ...face, name: "摸牌", effect: { kind: "draw", amount: 2 }, counterable: true });
    }
  }
}

export const table: Scenario = {
  id: "table-sample-v1",
  seats: [{ team: 0, maxHp: 4 }, { team: 1, maxHp: 4 }],
  cards, initialHand: 4, drawCount: 2, attackLimit: 1, baseRange: 1,
};
