import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { take } from "./position.ts";
import { emit } from "../engine/zones.ts";
import { cost,payment } from "../engine/abilities/payment.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { cues,mingzhe,qianchong,qianchongFree,qianchongGrant,shangjian,wangYuanji,weimu,yuanjiLoss } from "../engine/abilities/msgs-328.ts";
import type { YuanjiState } from "../engine/abilities/msgs-328.ts";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["张飞","关羽","赵云"],[["闪","桃","杀"]]);
  const s:YuanjiState={owner:0,versionKey:wangYuanji.versionKey};
  emit(g,{type:"phase",actor:0,phase:"play"});
  return {g,s,p:g.players[0]};
}

test("328 · empty and mixed choose, limited to actual phase, delay belongs to trick",()=>{
  const {g,s,p}=setup(),seq=g.sequence;
  expect(qianchong(g,s,0,g.revision,null)).toBeUndefined();
  expect(qianchong(g,s,1,g.revision,"基本")).toBeUndefined();
  expect(qianchong(g,s,0,g.revision,"锦囊")).toEqual(cues.choose);
  expect(qianchong(g,s,0,g.revision,"基本")).toBeUndefined();
  const c=g.scenario.cards[take(g,"兵粮寸断")];
  expect(qianchongFree(g,s,0,seq,c)).toBe(true);
  expect(qianchongFree(g,s,0,seq,g.scenario.cards[p.hand[0]])).toBe(false);
  expect(qianchongFree(g,s,0,seq+1,c)).toBe(false);
  p.equipment.weapon=take(g,"诸葛连弩","♦");
  p.equipment.armor=take(g,"八卦阵");
  expect(qianchongGrant(g,s)).toBeUndefined();
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(qianchong(g,s,0,g.revision,"基本")).toEqual(cues.choose);
});

test("328 · all black prevents only black tricks, no stacking with phase choice",()=>{
  const {g,s,p}=setup();
  p.equipment.armor=take(g,"八卦阵");
  expect(qianchongGrant(g,s)).toBe("帷幕");
  expect(qianchong(g,s,0,g.revision,"装备")).toBeUndefined();
  const id=take(g,"南蛮入侵"),c=g.scenario.cards[id];
  expect(weimu(g,s,1,0,c,[id])).toEqual(cues.block);
  expect(weimu(g,s,1,0,c,[p.hand[0],id])).toBeUndefined();
  expect(weimu(g,s,1,0,g.scenario.cards[p.hand[2]],[id])).toBeUndefined();
  expect(weimu(g,{...s,versionKey:"王元姬"},1,0,c,[id])).toBeUndefined();
});

test("328 · two red discards, sealed declines, restored draw, end draws exactly losses",()=>{
  const {g,s,p}=setup();
  p.equipment.weapon=take(g,"诸葛连弩","♦");
  expect(qianchongGrant(g,s)).toBe("明哲");
  g.turn.seat=1;
  const start=g.transfers.length;
  payment(g,cost(0,"test",p.hand.slice(0,2)));
  const seq=yuanjiLoss(g,s,g.revision,start,"discard")!;
  expect(yuanjiLoss(g,s,g.revision,start,"discard")).toBeUndefined();
  expect(s.pending?.left).toBe(2);
  const view=JSON.stringify(perspective(g,1));
  mingzhe(g,s,0,g.revision,seq,false);
  expect(JSON.stringify(perspective(g,1))).toBe(view);
  expect(mingzhe(g,s,0,g.revision,seq,true)).toBeUndefined();
  const restored=clone({g,s});
  expect(mingzhe(g,s,0,g.revision,seq+1,true)).toEqual(cues.draw);
  mingzhe(restored.g,restored.s,0,g.revision,seq+1,true);
  expect(JSON.stringify(restored)).toBe(JSON.stringify({g,s}));
  g.turn.phase="end";
  emit(g,{type:"phase",actor:1,phase:"end"});
  expect(shangjian(g,s)).toEqual(cues.end);
  expect(shangjian(g,s)).toBeUndefined();
  expect(p.hand.length).toBe(4);
  g.turn.seat=0;g.turn.phase="play";checkState(g);
});

test("328 · equipment use excluded, excess losses and expired receipts draw nothing",()=>{
  const {g,s,p}=setup();
  const old=take(g,"诸葛连弩");
  p.equipment.weapon=old;
  const start=g.transfers.length;
  payment(g,cost(0,"replace",[old]));
  yuanjiLoss(g,s,g.revision,start,"useEquipment");
  expect(s.loss).toBeUndefined();
  const next=g.transfers.length;
  payment(g,cost(0,"cost",p.hand.slice()));
  yuanjiLoss(g,s,g.revision,next,"discard");
  p.hp=2;g.turn.phase="end";
  emit(g,{type:"phase",actor:0,phase:"end"});
  expect(shangjian(g,s)).toBeUndefined();
  p.hp=3;g.turn.number++;
  emit(g,{type:"phase",actor:0,phase:"end"});
  expect(shangjian(g,s)).toBeUndefined();
  expect(p.hand).toHaveLength(0);
});
