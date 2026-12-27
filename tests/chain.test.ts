import {expect,test} from "nsh/test";
import {bench,fixture,pickSeat} from "./lab.ts";
import {can,choose,end,play,run,take} from "./position.ts";
import {createGame} from "../engine/game.ts";
import {legalActions,turnLimit} from "../engine/rules.ts";
import {laboratory} from "../standard/lab.ts";
import {rule} from "../engine/vm.ts";

test("[nzry_longnu] 龙怒 pays first, draws lost health and turns all red hand cards into far-reaching fire attacks",()=>{
  const first=createGame(laboratory(["刘备·神","关羽","马超","张飞"]),107);
  expect(first.players[0]).toMatchObject({hp:5,maxHp:6,yin:true,linked:true});
  expect(first.players[0].hand).toHaveLength(7);
  const g=bench(["刘备·神","关羽","马超","张飞"]);
  g.players[0].hand=[take(g,"闪","♦"),take(g,"桃","♥"),take(g,"杀","♠")];
  expect(can(g,"桃")).toBe(false);
  expect(can(g,"火杀",2)).toBe(true);
  expect(can(g,"杀",2)).toBe(false);
  const hit=play(g,"火杀",2);
  expect(hit.players[2].hp).toBe(3);
  expect(hit.turn.attacks).toBe(1);
  expect(can(hit,"火杀")).toBe(false);
  const next=end(hit);
  expect(next.turn.fury).toBe(undefined);
});

test("[nzry_longnu] 龙怒 alternates after a real turn and exempts both printed and converted thunder from quota",()=>{
  let g=bench(["刘备·神","关羽","马超","张飞"]);
  g.players[0].hand=[take(g,"乐不思蜀"),take(g,"雷杀"),take(g,"决斗"),take(g,"杀","♠")];
  const [delay,thunder,trick,plain]=g.players[0].hand;
  for(const p of g.players)p.linked=true;
  for(let i=1;i<4;i++)g.players[i].faceDown=true;
  g=end(g);
  expect(g.players[0]).toMatchObject({yin:false,hp:5,maxHp:5});
  expect(g.turn.fury).toBe("thunder");
  expect(g.players[0].hand).toHaveLength(11);
  expect(can(g,"决斗")).toBe(false);
  expect(can(g,"乐不思蜀")).toBe(false);
  expect(legalActions(g).some(a=>a.type==="play" && a.card===delay && a.target===2)).toBe(false);
  for(const p of g.players)if(p.seat)p.linked=false;
  for(const card of [plain,delay,thunder,trick]){
    g=run(g,a=>a.type==="play" && a.card===card && a.target===1,"thunder strike");
    expect(g.turn.attacks).toBe(1);
  }
  expect(g.events.filter(e=>e.type==="damage" && e.nature==="thunder")).toHaveLength(3);
});

test("[nzry_jieying] 结营 shares hand limits, survives unchain and propagates elemental damage once",()=>{
  const g=bench(["张飞","刘备·神","马超"],[["铁索连环"]]);
  g.players[2].linked=true;
  expect(turnLimit(g,g.players[0])).toBe(4);
  expect(turnLimit(g,g.players[1])).toBe(8);
  expect(turnLimit(g,g.players[2])).toBe(6);
  const tried=play(g,"铁索连环",1);
  expect(tried.players[1].linked).toBe(true);
  const hit=fixture(tried,{kind:"damage",target:1,source:0,damage:1,nature:"fire",spread:true});
  expect(hit.players[1]).toMatchObject({linked:true,hp:5});
  expect(hit.players[2]).toMatchObject({linked:false,hp:3});
  expect(hit.events.filter(e=>e.type==="damage")).toHaveLength(2);
  expect(turnLimit(hit,hit.players[2])).toBe(3);
  hit.players[2].linked=true;
  const via=fixture(hit,{kind:"damage",target:2,source:0,damage:1,nature:"thunder",spread:true});
  expect(via.players[1]).toMatchObject({linked:true,hp:4});
  expect(via.players[2]).toMatchObject({linked:false,hp:2});
});

test("[nzry_jieying] 结营 selects one unlinked seat then only linked draw recipients, once each",()=>{
  const g=bench(["刘备·神","张飞","关羽"]);
  const q=pickSeat(end(g),2);
  expect(q.players[2].linked).toBe(true);
  if(q.prompt?.kind!=="pick")throw Error("missing beneficiary menu");
  expect(q.prompt.options.map(o=>o.target)).toEqual([0,2]);
  const t=pickSeat(q,0);
  if(t.prompt?.kind!=="pick")throw Error("missing draw menu");
  expect(t.prompt.options.some(o=>o.target===0)).toBe(false);
  const only=choose(t,1);
  expect(only.players.map(p=>p.hand.length)).toEqual([1,2,0]);
  const both=pickSeat(t,2);
  expect(both.players.map(p=>p.hand.length)).toEqual([1,2,1]);
});

test("[nzry_longnu] 龙怒 checked name program cannot leak the conversion outside the matching phase",()=>{
  for(let mode=0;mode<5;mode++)for(const heart of [0,1])for(const red of [0,1])for(const trick of [0,1]){
    expect(rule("forcedFace",mode,heart,red,trick)).toBe(mode===1 && heart?1:mode===2 && red?2:mode===3 && trick?3:0);
  }
});
