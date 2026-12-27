import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { canKangkai,chooseGift,cues,equipGift,giftCards,kangkai,offer,revealGift,startAng } from "../engine/abilities/msgs-3439.ts";
import { perspective } from "../engine/view.ts";
import { bench,fixture } from "./lab.ts";
import { equip } from "./position.ts";

const make=()=>bench(["张飞","关羽","吕布","刘备"],[["杀","决斗"],["酒"]]);
const attack=(g:Game,target:number)=>({actor:0,target,card:g.players[0].hand[0]});
const reply=(g:Game,actor=1)=>({key:kangkai,seq:1,actor,at:g.revision});

test("3439/3440: one target per event, distance from donor, only slash, private decline",()=>{
  const g=make(),s=startAng(1);
  expect(canKangkai(g,1,attack(g,3))).toBe(false);
  expect(canKangkai(g,1,{...attack(g,2),as:"决斗"})).toBe(false);
  expect(canKangkai(g,1,{...attack(g,2),as:"火杀"})).toBe(true);
  expect(offer(g,s,{...reply(g),key:"old"},attack(g,2),true)).toBe(undefined);
  expect(offer(g,s,reply(g),attack(g,2),false)).toEqual({steps:[]});
  expect(offer(g,s,reply(g),attack(g,2),true)).toBe(undefined);
  expect(s.pending).toBe(undefined);
});

test("3439/3440 FAQ: self draws but may neither give nor equip",()=>{
  const g=make(),s=startAng(1);
  const done=fixture(g,...offer(g,s,reply(g),attack(g,1),true)!.steps);
  expect(done.players[1].hand).toHaveLength(2);
  expect(giftCards(done,1,1)).toEqual([]);
  expect(chooseGift(done,s,reply(done),done.players[1].hand[0])).toBe(undefined);
  expect(equipGift(done,s,reply(done),true)).toBe(undefined);
});

test("3439/3440: private post-draw choice, real transfer and reveal once, recipient decides after restore",()=>{
  const g=make(),s=startAng(1);
  equip(g,1,"青釭剑");
  const card=g.players[1].equipment.weapon!;
  const opened=offer(g,s,reply(g),attack(g,2),true)!;
  expect(opened.address).toEqual(cues.assist);
  const q=fixture(g,...opened.steps);
  expect(giftCards(q,1,2)).toContain(q.players[1].hand[1]);
  expect(perspective(q,3).hand).toEqual([]);
  expect(chooseGift(q,s,reply(q,2),card)).toBe(undefined);
  expect(chooseGift(q,s,reply(q),null)).toBe(undefined);
  const t=fixture(q,...chooseGift(q,s,reply(q),card)!);
  expect(t.players[1].equipment.weapon).toBe(undefined);
  expect(t.players[2].hand).toContain(card);
  expect(revealGift(t,s,1)).toEqual({target:2,card});
  expect(revealGift(t,s,1)).toBe(undefined);
  expect(perspective(t,3).events.slice(-1)).toEqual([t.events[t.events.length-1]]);
  expect(t.events[t.events.length-1]).toMatchObject({type:"reveal",actor:2,card});
  const copy=JSON.parse(JSON.stringify(s)),decline=JSON.parse(JSON.stringify(s));
  expect(equipGift(t,decline,reply(t,2),false)).toEqual([]);
  expect(equipGift(t,s,reply(t),true)).toBe(undefined);
  expect(equipGift(t,s,reply(q,2),true)).toBe(undefined);
  const steps=equipGift(t,s,reply(t,2),true)!;
  expect(equipGift(t,copy,reply(t,2),true)).toEqual(steps);
  const done=fixture(t,...steps);
  expect(done.players[2].equipment.weapon).toBe(card);
  expect(done.players[2].hand).toEqual([]);
});

test("3439/3440: non-equipment remains in hand and never opens the use window",()=>{
  const g=make(),s=startAng(1);
  const q=fixture(g,...offer(g,s,reply(g),attack(g,2),true)!.steps);
  const card=q.players[1].hand[0];
  const t=fixture(q,...chooseGift(q,s,reply(q),card)!);
  revealGift(t,s,1);
  expect(s.pending).toBe(undefined);
  expect(t.players[2].hand).toContain(card);
});
