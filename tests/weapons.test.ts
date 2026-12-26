import { expect, test } from "nsh/test";
import { legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { selection } from "../ui/selection.ts";
import { choose, equip, hero, pass, play, respond, setup, take } from "./position.ts";

test("雌雄双股剑 lets a target discard or let the attacker draw before evasion", () => {
  let g = setup([["杀"],["闪","桃"]]);
  hero(g,0,"黄盖"); hero(g,1,"甄姬"); equip(g,0,"雌雄双股剑");
  g = choose(play(g,"杀",1));
  expect(g.prompt).toMatchObject({ kind:"pick", actor:1, title:"雌雄双股剑" });
  const give = choose(g,2);
  expect(give.players[0].hand.length).toBe(1);
  expect(give.players[1].hand.length).toBe(2);
  g = respond(choose(g,1),"闪");
  expect(g.players[1].hand.length).toBe(0);
  expect(g.players[1].hp).toBe(4);
});

test("雌雄双股剑 against an empty hand draws one with no mandatory empty choice", () => {
  let g = setup([["杀"]]);
  hero(g,0,"张飞"); hero(g,1,"大乔"); equip(g,0,"雌雄双股剑");
  g = choose(play(g,"杀",1));
  expect(g.players[0].hand.length).toBe(1);
  expect(g.players[1].hp).toBe(3);
});

test("寒冰剑 prevents damage and discards one card at a time, excluding delays", () => {
  let g = setup([["杀"],["桃"]]);
  equip(g,0,"寒冰剑"); equip(g,1,"的卢"); equip(g,0,"大宛");
  g.players[1].delays.push({card:take(g,"乐不思蜀"),source:0});
  g = choose(play(g,"杀",1));
  expect(legalActions(g)).toHaveLength(2);
  g = choose(choose(g));
  expect(g.players[1]).toMatchObject({ hp:4, hand:[], equipment:{} });
  expect(g.players[1].delays).toHaveLength(1);
  expect(g.discardPile).toHaveLength(3);
});

test("贯石斧 keeps the original 酒 bonus and cannot discard itself", () => {
  let g=setup([["酒","杀","闪"],["闪"]]);
  equip(g,0,"贯石斧"); equip(g,0,"的卢");
  const weapon = g.players[0].equipment.weapon;
  g = respond(play(play(g,"酒"),"杀",1),"闪");
  expect(g.prompt).toMatchObject({kind:"pick",title:"贯石斧"});
  expect(legalActions(g)).toHaveLength(2);
  const miss = choose(g,1);
  expect(miss.players[1].hp).toBe(4);
  g = choose(g);
  expect(g.players[0].equipment).toEqual({weapon});
  expect(g.players[1].hp).toBe(2);
  expect(g.turn.attacks).toBe(1);
});

test("青龙偃月刀 chains a second slash without spending a second allowance", () => {
  let g=setup([["杀","火杀"],["闪"]]);
  equip(g,0,"青龙偃月刀");
  g = respond(play(g,"杀",1),"闪");
  expect(g.prompt).toMatchObject({kind:"pick",title:"青龙偃月刀"});
  g = choose(g);
  expect(g.turn.attacks).toBe(1);
  expect(g.players[1].hp).toBe(3);
  expect(g.discardPile).toHaveLength(3);
  expect(g.events.flatMap(e=>e.type==="damage"?[e.nature]:[])).toEqual(["fire"]);
});

test("麒麟弓 removes a chosen mount only on a hit, 古锭刀 checks empty hands", () => {
  let g = setup([["杀"],["闪"]]);
  equip(g,0,"麒麟弓"); equip(g,1,"大宛"); equip(g,1,"绝影");
  g = play(g,"杀",1);
  expect(Object.keys(respond(g,"闪").players[1].equipment)).toHaveLength(2);
  g = choose(pass(g),1);
  expect(g.players[1].equipment.defensive).toBeUndefined();
  expect(g.players[1].equipment.offensive).not.toBeUndefined();
  g = setup([["杀"],[],[],[],["桃"]]);
  equip(g,0,"古锭刀");
  expect(play(g,"杀",1).players[1].hp).toBe(2);
  expect(play(g,"杀",4).players[4].hp).toBe(3);
});

test("朱雀羽扇 creates fire damage with 藤甲 and one round of chain transfer", () => {
  let g=setup([["杀"]]);
  equip(g,0,"朱雀羽扇"); equip(g,1,"藤甲");
  g.players[1].linked=g.players[2].linked=true;
  expect(play(g,"杀",1).players[1].hp).toBe(4);
  g=play(g,"火杀",1);
  expect(g.players[1].hp).toBe(2);
  expect(g.players[2].hp).toBe(2);
  expect(g.discardPile).toHaveLength(1);
});

test("丈八蛇矛 permits either material as the first click, including a mixed color pair", () => {
  let g = setup([["闪","过河拆桥"]]);
  equip(g,0,"丈八蛇矛"); equip(g,1,"仁王盾");
  const v = perspective(g,0);
  for (const card of v.hand) {
    const s = {card,variant:0,targets:[1]};
    const group = selection(v,s).variants.findIndex(a => a[0].type === "play" && a[0].as === "杀");
    expect(selection(v,{...s,variant:group}).confirm).toMatchObject({type:"play",materials:v.hand});
  }
  g = play(g,"杀",1);
  expect(g.players[1].hp).toBe(3);
});
