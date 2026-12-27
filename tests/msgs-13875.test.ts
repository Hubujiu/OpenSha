import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { emit } from "../engine/zones.ts";
import { commit } from "../engine/use.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { cues,jiejian,jingEnd,redirect,startJing,zujin,zujinChoices } from "../engine/abilities/msgs-13875.ts";
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function setup(){
  const g=bench(["张飞","关羽","赵云","孙尚香"],[["桃","闪","决斗"],[],["杀"]]);
  return {g,s:startJing(0),p:g.players[0]};
}
test("13875 · full converts basic to slash only, commit pays once, quota follows turn",()=>{
  const {g,s,p}=setup(),id=p.hand[0],depth=g.stack.length;
  const list=zujinChoices(g,s);
  expect(list.some(a=>"card" in a && a.card===p.hand[2])).toBe(false);
  const a=list.find(a=>a.type==="play" && a.target===1 && a.card===id)!;
  expect(zujin(g,s,{...a,at:g.revision+1})).toBeUndefined();
  expect(zujin(g,s,a)).toEqual(cues.slash);
  expect(zujin(g,s,a)).toBeUndefined();
  commit(g,{actor:0,target:1,card:id,as:"杀"},false,0,true);
  const after=fixture(g,...g.stack.splice(depth).reverse());
  expect(after.players[1].hp).toBe(g.players[1].hp-1);
  expect(after.discardPile.includes(id)).toBe(true);
  after.turn.number++;
  expect(zujinChoices(after,s).length>0).toBe(true);
});

test("13875 · wounded tie excludes slash, independent response names, no private leak",()=>{
  const {g,s,p}=setup();
  p.hp=2;g.players[1].hp=2;
  expect(zujinChoices(g,s)).toEqual([]);
  g.players[1].hp=1;
  expect(zujinChoices(g,s).length>0).toBe(true);
  const card=g.players[2].hand[0];
  g.prompt={kind:"evade",actor:0,card,source:2,damage:1,nature:"normal",
    attack:{kind:"attack",source:2,target:0,damage:1,nature:"normal",card}};
  const before=JSON.stringify(perspective(g,3));
  expect(zujin(g,s,zujinChoices(g,s)[0])).toEqual(cues.dodge);
  expect(JSON.stringify(perspective(g,3))).toBe(before);
  expect(zujinChoices(g,s)).toEqual([]);
  g.prompt={kind:"counter",actor:0,rest:[],cancelled:false,use:{actor:2,target:1,card,as:"决斗"}};
  expect(zujin(g,s,zujinChoices(g,s)[0])).toEqual(cues.counter);
});

test("13875 · gift and mark, reject multi/self, decline, redirect once, restore, reward once",()=>{
  const {g,s,p}=setup(),card=p.hand[0];
  g.turn.phase="prepare";
  emit(g,{type:"phase",phase:"prepare",actor:0});
  expect(jiejian(g,s,0,g.revision,1,[card,card])).toBeUndefined();
  expect(jiejian(g,s,0,g.revision,1,[card])).toEqual(cues.give);
  expect(g.players[1].hand).toEqual([card]);
  const u={actor:2,target:1,card:g.players[2].hand[0]};
  expect(redirect(g,s,1,u,2,true)).toBeUndefined();
  expect(redirect(g,s,2,{...u,actor:0},1,true)).toBeUndefined();
  expect(redirect(g,s,3,u,1,false)).toBeUndefined();
  expect(redirect(g,s,3,u,1,true)).toBeUndefined();
  const saved=clone({g,s});
  expect(redirect(g,s,4,u,1,true)?.use.target).toBe(0);
  redirect(saved.g,saved.s,4,u,1,true);
  expect(JSON.stringify(saved)).toBe(JSON.stringify({g,s}));
  expect(redirect(g,s,5,u,1,true)).toBeUndefined();
  g.turn.seat=1;g.turn.number++;
  expect(jingEnd(g,s,1)).toEqual(cues.reward);
  expect(jingEnd(g,s,1)).toBeUndefined();
  expect(p.hand).toHaveLength(5);
  g.turn.phase="play";g.turn.seat=0;
  checkState(g);
});

test("13875 · declined gift does not leak, lost HP clears mark without reward",()=>{
  const {g,s,p}=setup();
  g.turn.phase="prepare";
  emit(g,{type:"phase",phase:"prepare",actor:0});
  const before=JSON.stringify(g);
  jiejian(g,s,0,g.revision,null,[]);
  expect(jiejian(g,s,0,g.revision,1,[p.hand[0]])).toBeUndefined();
  expect(JSON.stringify(g)).toBe(before);
  emit(g,{type:"phase",phase:"prepare",actor:0});
  jiejian(g,s,0,g.revision,1,[p.hand[0]]);
  g.turn.seat=1;g.players[1].hp--;
  expect(jingEnd(g,s,1)).toBeUndefined();
  expect(s.marked).toEqual({});
});
