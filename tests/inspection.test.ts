import {expect,test} from "nsh/test";
import {bench,activate,pickCard,pickSeat} from "./lab.ts";
import {choose,end,take} from "./position.ts";
import {perspective} from "../engine/view.ts";
import {legalActions} from "../engine/rules.ts";

test("[shelie] 涉猎 reveals five, replaces the ordinary draw and collects exactly one per represented suit",()=>{
  const g=bench(["张飞","吕蒙·神","关羽"]);
  const ids=[take(g,"闪","♥"),take(g,"桃","♥"),take(g,"杀","♣"),take(g,"杀","♦"),take(g,"杀","♠")];
  g.drawPile.push(...[...ids].reverse());
  const start=end(g);
  expect(start.prompt).toMatchObject({title:"涉猎"});
  expect(choose(start,1).players[1].hand).toEqual(ids.slice(0,2));
  const pick=choose(start);
  expect(pick.resolving).toEqual(ids);
  expect(pick.events.filter(e=>e.type==="reveal")).toHaveLength(5);
  const q=pickCard(pick,ids[1]);
  if(q.prompt?.kind!=="pick")throw Error("missing colors");
  expect(q.prompt.options.some(o=>o.card===ids[0])).toBe(false);
  const done=pickCard(pickCard(pickCard(q,ids[3]),ids[2]),ids[4]);
  expect(done.players[1].hand).toEqual(ids.slice(1));
  expect(done.discardPile).toEqual([ids[0]]);
  expect(done.resolving).toEqual([]);
  expect(done.patterns?.[0].picked).toEqual([ids[1],ids[3],ids[2],ids[4]]);
});

test("[shelie] 涉猎 accepts one suit and terminates even when fewer than five cards remain",()=>{
  const g=bench(["张飞","吕蒙·神","关羽"]);
  const ids=[take(g,"杀","♠"),take(g,"杀","♠"),take(g,"杀","♠")];
  g.players[2].hand=g.drawPile;
  g.drawPile=[...ids];
  const chooseOne=choose(end(g));
  const t=pickCard(chooseOne,ids[0]);
  expect(t.players[1].hand).toEqual([ids[0]]);
  expect(t.drawPile).toEqual([]);
  expect(t.discardPile).toHaveLength(2);
  expect(t.prompt?.kind).toBe("play");
});

test("[gongxin] 攻心 privately inspects a hand, reveals only one heart, then discards or moves that exact card to the top",()=>{
  const g=choose(end(bench(["关羽","吕蒙·神","张飞"])),1);
  const red=take(g,"桃","♥"),other=take(g,"杀","♦");
  g.players[2].hand=[red,other];
  const lookup=pickSeat(activate(g,"攻心"),2);
  expect(perspective(lookup,0).prompt).toMatchObject({title:"选择中",options:[]});
  expect(perspective(lookup,1).prompt?.kind).toBe("pick");
  if(lookup.prompt?.kind!=="pick")throw Error("missing hand");
  expect(lookup.prompt.title).toContain("杀");
  expect(lookup.prompt.options.map(o=>o.card)).toEqual([red,undefined]);
  expect(lookup.events.some(e=>e.type==="reveal")).toBe(false);
  const show=pickCard(lookup,red);
  expect(show.events.some(e=>e.type==="reveal" && e.card===red)).toBe(true);
  const top=choose(show,1);
  expect(top.drawPile.at(-1)).toBe(red);
  expect(top.players[2].hand).toEqual([other]);
  expect(choose(show).discardPile).toEqual([red]);
  const decline=choose(lookup,1);
  expect(decline.players[2].hand).toEqual([red,other]);
  expect(legalActions(decline).some(a=>a.type==="activate" && a.name==="攻心")).toBe(false);
});
