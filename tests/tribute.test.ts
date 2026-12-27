import {expect,test} from "nsh/test";
import {bench,fixture,hurt} from "./lab.ts";
import {choose,equip,take} from "./position.ts";
import {distance} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";

test("[feiying] 飞影 adds exactly one incoming distance, stacks with a defensive mount and ends on skill loss",()=>{
  const g=bench(["张飞","曹操·神","马超","关羽"]);
  expect(distance(g,0,1)).toBe(2);
  expect(distance(g,1,0)).toBe(1);
  expect(distance(g,1,1)).toBe(0);
  equip(g,1,"爪黄飞电");
  expect(distance(g,0,1)).toBe(3);
  expect(distance(g,2,1)).toBe(2);
  g.players[1].silenced=true;
  expect(distance(g,0,1)).toBe(2);
});

test("[new_guixin] 归心 chooses a fresh priority per point, falls back and conceals random hand transfers",()=>{
  const g=bench(["张飞","曹操·神","关羽","马超"],[["桃","酒"],[],["闪"],["杀"]]);
  const delayed=take(g,"乐不思蜀");
  g.players[0].delays=[{source:2,card:delayed}];
  equip(g,2,"青釭剑");
  const sword=g.players[2].equipment.weapon!;
  const q=fixture(g,hurt(1,0,2));
  expect(q.prompt).toMatchObject({title:"归心 · 优先区域"});
  const first=choose(q,2);
  expect(first.players[1].faceDown).toBe(true);
  expect(first.players[1].hand).toEqual([delayed,g.players[2].hand[0],g.players[3].hand[0]]);
  expect(first.players[2].equipment.weapon).toBe(sword);
  expect(perspective(first,2).players[1].handSize).toBe(3);
  expect(first.events.filter(e=>e.type==="take" && e.card===null)).toHaveLength(2);
  const second=choose(first,1);
  expect(second.players[1].faceDown).toBe(false);
  expect(second.players[1].hand).toHaveLength(5);
  expect(second.players[1].hand).toContain(sword);
  expect(second.players[0].hand).toHaveLength(1);
  expect(choose(first,1).players[1].hand).toEqual(second.players[1].hand);
  expect(second.events.filter(e=>e.type==="flip")).toHaveLength(2);
});

test("[new_guixin] 归心 may decline one point, and cannot farm a flip with no available cards",()=>{
  const g=bench(["张飞","曹操·神","关羽"],[["闪"]]);
  const a=choose(fixture(g,hurt(1,0,2)),3);
  expect(a.players[1].faceDown).toBe(false);
  expect(choose(a).players[1].faceDown).toBe(true);
  const t=choose(fixture(g,hurt(1,0,2)));
  expect(t.prompt?.kind).toBe("play");
  expect(t.players[1].faceDown).toBe(true);
  expect(t.players[1].hand).toHaveLength(1);
});
