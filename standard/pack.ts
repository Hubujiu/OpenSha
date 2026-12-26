import type { Behaviour, Card, Nature, Suit } from "../engine/cards.ts";
import { catalog } from "../engine/generated.ts";

// Lean owns the physical deck. TS supplies the effects keyed by the same
// names, so a missing behavior is a compile-time error.
type Face = Exclude<typeof catalog[number], readonly [string,3,...unknown[]]>[0];
const slash = (nature: Nature): Behaviour => ({
  kind:"attack", aim:"other", ranged:true, limited:true, nature, amount:1,
});

const effects: Record<Face, Behaviour> = {
  杀: slash("normal"),
  火杀: slash("fire"),
  雷杀: slash("thunder"),
  闪: { kind: "evade" },
  桃: { kind: "recover", amount: 1 },
  酒: { kind: "wine" },
  过河拆桥: { kind: "remove", obtain: false },
  顺手牵羊: { kind: "remove", obtain: true, distance: 1 },
  决斗: { kind: "challenge" },
  借刀杀人: { kind: "borrow" },
  无中生有: { kind: "program", aim: "self" },
  无懈可击: { kind: "counter" },
  铁索连环: { kind: "status", flag: "linked", aim: "any", recast: true },
  火攻: { kind: "fireAttack" },
  万箭齐发: { kind: "attack", aim: "allOthers", ranged: false, limited: false, amount: 1, nature: "normal" },
  南蛮入侵: { kind: "invasion" },
  桃园结义: { kind: "massHeal" },
  五谷丰登: { kind: "harvest" },
  闪电: { kind: "delay", lightning: true, when: { suit: "♠", min: 2, max: 9 },
  then: { kind: "damage", amount: 3, nature: "thunder" } },
  乐不思蜀: { kind: "delay", when: { suit: "♥", not: true },
  then: { kind: "skip", phase: "play" } },
  兵粮寸断: { kind: "delay", distance: 1, when: { suit: "♣", not: true },
  then: { kind: "skip", phase: "draw" } },
};

const suits: Suit[] = ["♠", "♥", "♣", "♦"];
const familyName = ["基本", "锦囊", "延时", "装备"] as const;
const result: Card[] = [];
for (const [name,type,suit,rank,slot,value] of catalog) {
  const family = familyName[type];
  const effect: Behaviour = slot ? {kind:"equipment",slot,value} : effects[name as Face];
  const counterable = family === "锦囊" && effect.kind !== "counter";
  result.push({name,suit:suits[suit],rank,family,effect,counterable});
}
export const pack: readonly Card[] = result;
