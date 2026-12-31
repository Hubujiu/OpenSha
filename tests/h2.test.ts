import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import {payRadius as benxi,captureUse as extend,settleUse as finish,paidDistance as gap} from "../engine/atomic/staged.ts";
import type { PhaseWindow as Window } from "../engine/atomic/staged.ts";
import type { Game,Use } from "../engine/model.ts";
import { checkState } from "../engine/invariants.ts";
import { perspective } from "../engine/view.ts";

function windowFor(g:Game,id:number):Window{
  return {actor:0,versionKey:"msgs-"+id+"-classic",turn:g.turn.number,openingRevision:g.revision};
}
function setup(){
  return bench(["张飞","赵云","关羽","马超"],[["杀","闪","桃"],["闪","杀"]]);
}
test("msgs-12409-classic sk-12410 payment, distance, first use and settlement",()=>{
  const g=setup(),w=windowFor(g,12409),[card,c]=g.players[0].hand;
  expect(gap(g,w,2)).toBe(2);
  expect(benxi(g,w,[c,c])).toBe(false);
  expect(benxi(g,w,[c])).toBe(true);
  expect(gap(g,w,2)).toBe(1);
  const u:Use={actor:0,card,target:1};
  expect(extend(g,w,u,10,[1],[1])).toBe(false);
  expect(extend(g,w,u,10,[2],[2])).toBe(true);
  expect(u.extra).toEqual([2]);
  expect(extend(g,w,u,11,[],[])).toBe(false);
  const restored=JSON.parse(JSON.stringify(w));
  expect(finish(g,restored,11,1)).toBe(false);
  expect(finish(g,restored,10,2)).toBe(true);
  expect(finish(g,restored,10,2)).toBe(false);
  expect(g.players[0].hand).toHaveLength(7);
  checkState(g);
  g.turn.phase="discard";
  expect(gap(g,w,2)).toBe(2);
});
test("msgs-12409-classic wrong print, stale, cancelled and private payment",()=>{
  const g=setup(),w=windowFor(g,12409),[c]=g.players[0].hand,before=perspective(g,1);
  expect(benxi(g,windowFor(g,3345),[c])).toBe(false);
  expect(benxi(g,{...w,openingRevision:-1},[c])).toBe(false);
  expect(benxi(g,w,[])).toBe(false);
  expect(benxi(g,w,[c])).toBe(false);
  expect(perspective(g,1)).toEqual(before);
});

import { zhongyong,permitsUse,nextSlash,slashLimitBonus } from "./h2-receipt-reference.ts";
import {settleCell} from "../engine/atomic/decisions.ts";
import {faceAt,faceFor,consumeDraw} from "../engine/skill-dsl/decision-book.ts";
import { processCard } from "../engine/movement.ts";
import { detach } from "../engine/zones.ts";
import { choose } from "./position.ts";

function attack(dodged=true){
  const g=setup(),w=windowFor(g,2973);
  const ban={actor:0,turn:w.turn,cards:[] as number[]};
  const card=g.players[0].hand[0],d=g.players[1].hand[0];
  for(const [seat,c] of (dodged?[[0,card],[1,d]]:[[0,card]]))processCard(g,c,detach(g,g.players[seat],c));
  const r={revision:g.revision,seq:10,slash:{actor:0,target:1,card},targets:[1],
    responses:[{actor:1,dodge:{actor:1,card:d,target:null}}]};
  return {g,w,ban,r,card,d};
}
test("msgs-2973-classic sk-4835 no dodge, gift, use ban and replay",()=>{
  for(const pass of [true,false]){
    const {g,w,ban,r,card,d}=attack(pass);
    if(!pass)r.responses=[];
    const choice=pass?{kind:"take" as const,giveTo:2}:{kind:"keep" as const};
    expect(zhongyong(g,w,ban,r,choice)).toBe(pass?"gift":"keep");
    expect(g.players[pass?2:0].hand.includes(card)).toBe(true);
    expect(permitsUse(g,ban,{...r.slash,materials:[pass?d:card]})).toBe(false);
    expect(zhongyong(g,JSON.parse(JSON.stringify(w)),ban,r,choice)).toBe(undefined);
    checkState(g);
    g.turn.number++;
    expect(permitsUse(g,ban,{...r.slash,materials:[pass?d:card]})).toBe(true);
  }
});
test("msgs-2973-classic sk-4835 non-target, limit, damage once",()=>{
  const {g,w,ban,r,d}=attack();
  const choice={kind:"pass" as const,to:2};
  expect(zhongyong(g,w,ban,r,{...choice,to:1})).toBe(undefined);
  expect(zhongyong(g,w,ban,{...r,revision:-1},choice)).toBe(undefined);
  expect(zhongyong(g,w,ban,r,choice)).toBe("pass");
  expect(g.players[2].hand).toEqual([d]);
  expect(slashLimitBonus(g,w)).toBe(1);
  const u:Use={actor:0,target:1,card:g.players[0].hand[1],as:"杀"};
  nextSlash(g,w,u);
  nextSlash(g,w,u);
  expect(u.bonus).toBe(1);
  g.turn.phase="end";
  expect(slashLimitBonus(g,w)).toBe(0);
});
test("msgs-2973-classic sk-4835 cancel closes only this receipt",()=>{
  const {g,w,ban,r}=attack(),before=perspective(g,2);
  zhongyong(g,w,ban,r);
  expect(zhongyong(g,w,ban,r,{kind:"take"})).toBe(undefined);
  expect(perspective(g,2)).toEqual(before);
  expect(zhongyong(g,w,ban,{...r,seq:11},{kind:"take"})).toBe("take");
});
test("msgs-13237-classic sk-13244 sealed decisions, stale, both resistance results",()=>{
  for(const order of ["镇压","安抚"] as const){
    const orderIndex=order==="镇压"?0:1;
    const g=setup(),w=windowFor(g,13237),before=perspective(g,1);
    expect(settleCell(g,w,[],g.revision,1,orderIndex,null)).toBe(undefined);
    expect(settleCell(g,w,[],-1,1,orderIndex,0)).toBe(undefined);
    expect(settleCell(g,w,[],g.revision,0,orderIndex,0)).toBe(undefined);
    expect(perspective(g,1)).toEqual(before);
    const result=settleCell(g,w,[],g.revision,1,orderIndex,0)!;
    expect(settleCell(g,JSON.parse(JSON.stringify(w)),[],g.revision,1,orderIndex,0)).toBe(undefined);
    const q=fixture(g,...result.after);
    const damaged=order==="镇压"?1:0;
    expect(q.players[damaged].hp).toBe(g.players[damaged].hp-1);
    expect(q.players[0].hand).toHaveLength(4);
  }
});
test("msgs-13237-classic sk-13244 exchange, tribute and next draw only",()=>{
  for(const order of ["镇压","安抚"] as const){
    const orderIndex=order==="镇压"?0:1;
    const g=setup(),w=windowFor(g,13237);
    expect(settleCell(g,w,[],g.revision,1,0,1,g.players[1].hand[0]+1)).toBe(undefined);
    const result=settleCell(g,w,[],g.revision,1,orderIndex,1,orderIndex===0?0:undefined)!;
    const q=choose(choose(fixture(g,...result.after)));
    expect(q.players[0].hand).toHaveLength(order==="镇压"?2:5);
    checkState(q);
  }
  const g=setup(),skips:number[]=[];
  expect(settleCell(g,windowFor(g,13237),skips,g.revision,2,1,1)?.branch).toBe("skip");
  expect(consumeDraw(skips,1)).toBe(false);
  expect(consumeDraw(skips,2)).toBe(true);
  expect(consumeDraw(skips,2)).toBe(false);
});
test("msgs-13237-classic sk-13241 mandatory face at exactly one HP",()=>{
  const g=setup(),p=g.players[0],key="msgs-13237-classic";
  p.hp=1;
  expect(faceAt(faceFor(key),p.hp,"闪")).toBe("杀");
  expect(faceAt(faceFor("msgs-3369-classic"),p.hp,"闪")).toBe("闪");
  expect(faceAt(faceFor(key),p.hp,"桃")).toBe("桃");
  p.hp=2;
  expect(faceAt(faceFor(key),p.hp,"闪")).toBe("闪");
});

test("[sk-12410] 奔袭 · a subordinate victim or implicit table cannot accept a flat extra target",()=>{
  for(const name of ["借刀杀人","南蛮入侵","万箭齐发","五谷丰登","桃园结义"]){
    const g=bench(["张飞","赵云","关羽","马超"],[[name,"闪"]]);
    const w=windowFor(g,12409),[card,c]=g.players[0].hand;
    expect(benxi(g,w,[c])).toBe(true);
    const u:Use=name==="借刀杀人"?{actor:0,card,target:1,extra:[2]}:{actor:0,card,target:null};
    const old=JSON.stringify(u);
    expect(extend(g,w,u,20,[3],[3])).toBe(false);
    expect(w.useSeq).toBe(undefined);
    expect(extend(g,w,u,20,[],[])).toBe(true);
    expect(JSON.stringify(u)).toBe(old);
    expect(extend(g,w,u,21,[],[])).toBe(false);
  }
});
