import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { take } from "./position.ts";
import { emit,draw } from "../engine/zones.ts";
import { commit } from "../engine/use.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { cues,jizhi,jizhiDiscard,mouHuangYueying,qicai,qicaiBatch,qicaiPhase,qicaiRange } from "../engine/abilities/msgs-13478.ts";
import type { YueyingState } from "../engine/abilities/msgs-13478.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["张飞","关羽","赵云","孙尚香"],[["诸葛连弩","无中生有","杀"],["决斗"]]);
  const s:YueyingState={versionKey:mouHuangYueying.versionKey,owner:0,due:{}};
  emit(g,{type:"phase",phase:"play",actor:0});
  const phase=qicaiPhase(g,s)!;
  return {g,s,phase};
}

test("13478 · locked draw, private id-specific exemption, expiry, no duplicate",()=>{
  const {g,s}=setup(),p=g.players[0],card=p.hand[1];
  commit(g,{actor:0,card,target:null});
  const id=g.drawPile[g.drawPile.length-1];
  expect(jizhi(g,s)).toEqual(cues.draw);
  expect(jizhi(g,s)).toBeUndefined();
  expect(p.hand).toHaveLength(3);
  expect(jizhiDiscard(g,s,1)).toBeUndefined();
  expect(jizhiDiscard(g,s,0)?.choices.includes(id)).toBe(false);
  expect(perspective(g,1).hand.includes(id)).toBe(false);
  const allowance=jizhiDiscard(g,s,0)!.allowance;
  g.turn.number++;
  expect(jizhiDiscard(g,s,0)?.choices.includes(id)).toBe(true);
  expect(jizhiDiscard(g,s,0)!.allowance).toBe(allowance-1);
});

test("13478 · trick range includes delay, excludes slash, recast and delayed tricks do not draw",()=>{
  const {g,s}=setup(),card=take(g,"兵粮寸断"),slash=g.players[0].hand[2];
  const range=(id:number)=>qicaiRange(g,s,0,g.scenario.cards[id],false);
  expect(range(card)).toBe(true);
  expect(range(slash)).toBe(false);
  emit(g,{type:"play",card,target:1,actor:0});
  expect(jizhi(g,s)).toBeUndefined();
  emit(g,{type:"recast",card:take(g,"铁索连环"),actor:0});
  expect(jizhi(g,s)).toBeUndefined();
  emit(g,{type:"respond",card:take(g,"无懈可击"),actor:0});
  expect(jizhi(g,{...s,versionKey:"黄月英"})).toBeUndefined();
  expect(jizhi(g,s)).toEqual(cues.draw);
});

test("13478 · cancel/illegal and stale requests preserve both card and phase use",()=>{
  const {g,s,phase}=setup(),[card,trick]=g.players[0].hand;
  const before=JSON.stringify({g,s});
  for(const x of [null,{target:0,card},{target:1,card:trick},{target:1,card:-1}])
    expect(qicai(g,s,0,g.revision,phase,x)).toBeUndefined();
  expect(qicai(g,s,0,g.revision+1,phase,{target:1,card})).toBeUndefined();
  expect(JSON.stringify({g,s})).toBe(before);
  g.players[1].disabled=["weapon"];
  expect(qicai(g,s,0,g.revision,phase,{target:1,card})).toBeUndefined();
  expect(qicai(g,s,0,g.revision,phase,{target:2,card})).toEqual(cues.install);
  expect(g.players[2].equipment.weapon).toBe(card);
  const spare=take(g,"诸葛连弩");
  g.discardPile.push(spare);
  const choice={target:3,card:spare};
  expect(qicai(g,s,0,g.revision,phase,choice)).toBeUndefined();
  emit(g,{type:"phase",phase:"play",actor:0});
  expect(qicai(g,s,0,g.revision,qicaiPhase(g,s)!,choice)).toEqual(cues.install);
  expect(g.players[3].equipment.weapon).toBe(spare);
  checkState(g);
});

test("13478 · cross-turn exact next three, mixed gain batch, no replay or hand leak",()=>{
  const {g,s,phase}=setup(),prior=g.players[1].hand[0];
  qicai(g,s,0,g.revision,phase,{target:1,card:g.players[0].hand[0]});
  g.turn.number++;
  const ids=["杀","过河拆桥","兵粮寸断","南蛮入侵","万箭齐发"].map(n=>take(g,n));
  g.drawPile.push(...ids.slice().reverse());
  const start=g.transfers.length;
  draw(g,g.players[1],ids.length);
  const saved=clone({g,s});
  expect(qicaiBatch(g,s,g.revision,start)).toEqual(cues.collect);
  expect(qicaiBatch(g,s,g.revision,start)).toBeUndefined();
  qicaiBatch(saved.g,saved.s,saved.g.revision,start);
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(saved));
  expect(g.players[0].hand.slice(-3)).toEqual(ids.slice(1,4));
  expect(g.players[1].hand).toEqual([prior,ids[0],ids[4]]);
  expect(s.due[1]).toBe(0);
  expect(perspective(g,2).hand).toEqual([]);
  checkState(g);
});
