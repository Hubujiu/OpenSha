import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { draw,emit,detach } from "../engine/zones.ts";
import { receive } from "../engine/movement.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import type { Game } from "../engine/model.ts";
import { cues,enyuan,fazhengPhase,mouFazheng,xuanhuo,xuanhuoBatch } from "../engine/abilities/msgs-12576.ts";
import type { FazhengState } from "../engine/abilities/msgs-12576.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function open(g:Game,s:FazhengState,phase:"play"|"prepare"){
  g.turn.phase=phase;
  g.turn.seat=0;
  emit(g,{type:"phase",actor:0,phase});
  return fazhengPhase(g,s)!;
}
function setup(){
  const g=bench(["张飞","关羽","赵云","孙尚香"],[["杀","闪"],["决斗","桃","杀"]]);
  const s:FazhengState={versionKey:mouFazheng.versionKey,owner:0,marks:[]};
  const phase=open(g,s,"play");
  return {g,s,phase,card:g.players[0].hand[0]};
}
function mark(){
  const {g,s,phase,card}=setup();
  expect(xuanhuo(g,s,0,g.revision,phase,{target:1,card})).toEqual(cues.mark);
  return {g,s,phase,card};
}

test("12576 · cancel and forged requests, initial gift before mark, one per phase",()=>{
  const {g,s,phase,card}=setup(),x={target:1,card};
  const before=JSON.stringify({g,s});
  for(const c of [null,{target:0,card},{target:1,card:g.players[1].hand[0]}])
    expect(xuanhuo(g,s,0,g.revision,phase,c)).toBeUndefined();
  expect(xuanhuo(g,{...s,versionKey:"法正"},0,g.revision,phase,x)).toBeUndefined();
  expect(xuanhuo(g,s,0,g.revision+1,phase,x)).toBeUndefined();
  expect(JSON.stringify({g,s})).toBe(before);
  const start=g.transfers.length;
  expect(xuanhuo(g,s,0,g.revision,phase,x)).toEqual(cues.mark);
  expect(xuanhuoBatch(g,s,g.revision,start)).toEqual([]);
  expect(g.players[1].hand.includes(card)).toBe(true);
  expect(s.marks[0]).toEqual({target:1,total:0,taken:0});
  const other=g.players[0].hand[0];
  expect(xuanhuo(g,s,0,g.revision,phase,{target:2,card:other})).toBeUndefined();
  const next=open(g,s,"play");
  expect(xuanhuo(g,s,0,g.revision,next,{target:1,card:other})).toBeUndefined();
  expect(xuanhuo(g,s,0,g.revision,next,{target:2,card:other})).toEqual(cues.mark);
  checkState(g);
});

test("12576 · own draw phase excluded, one random hand card per other batch, capped at five",()=>{
  const {g,s}=mark();
  const gain=()=>{
    const start=g.transfers.length;
    draw(g,g.players[1],2);
    return xuanhuoBatch(g,s,g.revision,start);
  };
  g.turn.phase="draw";g.turn.seat=1;
  expect(gain()).toEqual([]);
  g.turn.seat=0;
  const start=g.transfers.length;
  draw(g,g.players[1],3);
  const saved=clone({g,s}),other=clone({g,s});
  other.g.players[1].hand.reverse();
  expect(xuanhuoBatch(g,s,g.revision,start)).toEqual([{target:1,address:cues.take}]);
  expect(xuanhuoBatch(g,s,g.revision,start)).toEqual([]);
  xuanhuoBatch(saved.g,saved.s,g.revision,start);
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(saved));
  xuanhuoBatch(other.g,other.s,g.revision,start);
  expect(perspective(g,2)).toEqual(perspective(other.g,2));
  for(let i=1;i<5;i++)expect(gain()).toHaveLength(1);
  const seed=g.rng;
  expect(gain()).toEqual([]);
  expect(g.rng).toBe(seed);
  expect(s.marks[0]).toEqual({target:1,total:5,taken:5});
  g.turn.phase="play";
  checkState(g);
});

test("12576 · unrelated gains count toward repayment but not random quota, current three not two",()=>{
  const {g,s}=mark(),start=g.transfers.length;
  const cards=g.players[1].hand.slice(0,3);
  for(const id of cards)receive(g,g.players[0],id,detach(g,g.players[1],id));
  expect(xuanhuoBatch(g,s,g.revision,start)).toEqual([]);
  expect(s.marks[0]).toEqual({target:1,total:3,taken:0});
  g.turn.number++;
  const phase=open(g,s,"prepare");
  const before=JSON.stringify({g,s});
  expect(enyuan(g,s,0,g.revision,phase,1,cards.slice(0,2))).toBeUndefined();
  expect(enyuan(g,s,0,g.revision,phase,1,[cards[0],cards[0],cards[1]])).toBeUndefined();
  expect(JSON.stringify({g,s})).toBe(before);
  expect(enyuan(g,s,0,g.revision,phase,1,cards)?.address).toEqual(cues.repay);
  expect(g.players[1].hand.slice(-3)).toEqual(cards);
  expect(s.marks).toEqual([]);
  expect(enyuan(g,s,0,g.revision,phase,1,cards)).toBeUndefined();
  g.turn.phase="play";
  checkState(g);
});

test("12576 · multiple marks ordered, loss and heal run through native effects",()=>{
  const {g,s}=mark();
  const next=open(g,s,"play");
  xuanhuo(g,s,0,g.revision,next,{target:2,card:g.players[0].hand[0]});
  g.turn.number++;
  const phase=open(g,s,"prepare");
  expect(enyuan(g,s,0,g.revision,phase,2,[])).toBeUndefined();
  const r=enyuan(g,s,0,g.revision,phase,1,[])!;
  expect(r.address).toEqual(cues.loss);
  const saved=clone({g,s});
  expect(enyuan(g,s,0,g.revision,phase,2,[])).toEqual(enyuan(saved.g,saved.s,0,g.revision,phase,2,[]));
  expect(s.marks).toEqual([]);
  const fresh=setup().g;
  fresh.players[0].hp--;
  const after=fixture(fresh,...r.effects);
  expect(after.players[0].hp).toBe(fresh.players[0].hp+1);
  expect(after.players[1].hp).toBe(fresh.players[1].hp-1);
  expect(after.events.some(e=>e.type==="damage")).toBe(false);
});
