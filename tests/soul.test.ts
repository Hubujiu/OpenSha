import {expect,test} from "nsh/test";
import {bench,fixture,hurt} from "./lab.ts";
import {choose,equip,play,respond,run,take} from "./position.ts";
import {legalActions,turnLimit} from "../engine/rules.ts";
import type {Game} from "../engine/model.ts";

const double=(g:Game,name:string,target?:number)=>run(g,a=>
  (a.type==="respond" || a.type==="play" && a.target===target) && a.as===name && a.materials?.length===2,name);

test("[xinjuejing] 绝境 draws on entry and exit, never on each intermediate rescue or on shield loss",()=>{
  const g=bench(["张飞","赵云·神","郭嘉"],[["桃","桃"]]);
  expect(turnLimit(g,g.players[1])).toBe(4);
  g.players[1].shield=1;
  const safe=fixture(g,hurt(1,0));
  expect(safe.players[1].hand).toEqual([]);
  const dying=fixture(safe,hurt(1,0,3));
  expect(dying.players[1].hp).toBe(-1);
  expect(dying.players[1].hand).toHaveLength(1);
  const zero=respond(dying,"桃");
  expect(zero.players[1]).toMatchObject({life:"dying",hp:0});
  expect(zero.players[1].hand).toHaveLength(1);
  const alive=respond(zero,"桃");
  expect(alive.players[1]).toMatchObject({life:"alive",hp:1});
  expect(alive.players[1].hand).toHaveLength(2);
  expect(turnLimit(alive,alive.players[1])).toBe(3);
});

test("[relonghun] 龙魂 spends two hearts for two recovery and diamonds for a two-point fire strike",()=>{
  const g=bench(["赵云·神","张飞","关羽"]);
  g.players[0].hand=[take(g,"杀","♥"),take(g,"闪","♥"),take(g,"闪","♦"),take(g,"桃","♦")];
  const q=double(fixture(g,hurt(1,2,4)),"桃");
  expect(q.players[1]).toMatchObject({life:"alive",hp:2});
  expect(q.players[0].hand).toHaveLength(2);
  const r=double(q,"火杀",1);
  expect(r.players[1].life).toBe("dead");
  expect(r.discardPile).toHaveLength(4);
  expect(r.events.some(e=>e.type==="damage" && e.nature==="fire" && e.amount===2)).toBe(true);
});

test("[relonghun] 龙魂 cannot retain a paid weapon, mount or crossbow, including the second material",()=>{
  const g=bench(["赵云·神","张飞","关羽","吕布","马超","刘备"]);
  g.players[0].hand=[take(g,"闪","♦")];
  equip(g,0,"贯石斧");
  equip(g,0,"紫骍");
  const moves=legalActions(g);
  const weapon=g.players[0].equipment.weapon!,mount=g.players[0].equipment.offensive!;
  expect(moves.some(a=>a.type==="play" && a.target===3 && a.as==="火杀" && !a.materials)).toBe(true);
  expect(moves.some(a=>a.type==="play" && a.target===3 && a.materials?.includes(weapon))).toBe(false);
  expect(moves.some(a=>a.type==="play" && a.target===2 && a.materials?.includes(weapon) && a.materials?.includes(mount))).toBe(false);
  const q=bench(["赵云·神","张飞","关羽"]);
  q.turn.attacks=1;
  q.players[0].hand=[take(q,"闪","♦")];
  q.players[0].equipment.weapon=take(q,"诸葛连弩","♦");
  expect(legalActions(q).some(a=>a.type==="play" && a.as==="火杀" && a.materials?.length===2)).toBe(false);
});

test("[relonghun] 龙魂 a pair of clubs defends and a pair of spades cancels before removing exactly one card",()=>{
  for(const [face,as,suit] of [["杀","闪","♣"],["无中生有","无懈可击","♠"]] as const){
    const g=bench(["张飞","赵云·神","吕布"],[[face,"闪"]]);
    g.players[1].hand=[take(g,"杀",suit),take(g,"杀",suit)];
    const q=play(g,face,face==="杀"?1:undefined);
    const discard=double(q,as);
    expect(discard.prompt).toMatchObject({title:"龙魂 · 弃置当前回合角色的牌",actor:1});
    const done=choose(discard);
    expect(done.players[0].hand).toHaveLength(0);
    expect(done.players[1].hand).toHaveLength(0);
    expect(done.players[1].hp).toBe(2);
    expect(done.discardPile).toHaveLength(4);
  }
});

test("[relonghun] 龙魂 mixed suits cannot be paired and a single black answer carries no discard",()=>{
  const g=bench(["张飞","赵云·神"],[["杀","桃"]]);
  g.players[1].hand=[take(g,"杀","♠"),take(g,"杀","♣")];
  const q=play(g,"杀",1);
  expect(legalActions(q).some(a=>a.type==="respond" && a.materials)).toBe(false);
  const done=respond(q,"闪");
  expect(done.players[0].hand).toHaveLength(1);
  expect(done.players[1].hand).toHaveLength(1);
});
