import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { emit } from "../engine/zones.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { accuse,cues,feili,imitate,inspected,qingChoices,qingExempt,qingFinish,qingPhase,qingUse,replaceShared,startQing,zengou } from "../engine/abilities/msgs-14390.ts";
import type { DamageEffect } from "../engine/model.ts";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["关羽","张飞","赵云","孙尚香"],[["闪","闪","桃"],["闪","决斗"]]);
  const s=startQing(0);
  emit(g,{type:"phase",actor:0,phase:"play"});
  qingPhase(g,s);
  return {g,s,p:g.players[0]};
}

test("14390 · private inspection, no leakage or replay, exact replacements and per-seat expiry",()=>{
  const {g,s,p}=setup(),rev=g.revision;
  const before=JSON.stringify(perspective(g,2));
  expect(zengou(g,s,0,rev,null)).toBeUndefined();
  expect(zengou(g,s,0,rev+1,1)).toBeUndefined();
  expect(zengou(g,s,0,rev,1)).toEqual(cues.inspect);
  expect(zengou(g,s,0,rev,2)).toBeUndefined();
  expect(inspected(s,0)).toEqual(g.players[1].hand);
  expect(inspected(s,1)).toBeUndefined();
  expect(JSON.stringify(perspective(g,2))).toBe(before);
  const saved=clone({g,s}),old=p.hand.slice(),n=g.drawPile.length;
  expect(replaceShared(g,s,0,rev)).toEqual(cues.replace);
  expect(replaceShared(g,s,0,rev)).toBeUndefined();
  replaceShared(saved.g,saved.s,0,rev);
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(saved));
  expect(g.drawPile.length).toBe(n);
  expect(g.drawPile.includes(old[0]) && g.drawPile.includes(old[1])).toBe(true);
  expect(qingExempt(g,s,0)).toHaveLength(2);
  expect(qingExempt(g,s,1)).toHaveLength(1);
  expect(accuse(g,s,0,rev,"决斗")).toBeUndefined();
  expect(accuse(g,s,0,rev,"杀")).toEqual(cues.mark);
  checkState(g);
  g.turn.phase="end";
  emit(g,{type:"phase",phase:"end",actor:0});
  qingPhase(g,s);
  expect(qingExempt(g,s,0)).toEqual([]);
  expect(qingExempt(g,s,1)).toHaveLength(1);
});

test("14390 · two virtual slashes remain free above normal quota, no material or premature mark",()=>{
  const {g,s}=setup();
  g.turn.attacks=1;
  zengou(g,s,0,g.revision,1);
  let state=g;
  for(let i=0;i<2;i++){
    const depth=state.stack.length;
    const u=qingChoices(state,s,0).find(a=>a.as==="杀" && a.target===3)!;
    expect(accuse(state,s,0,state.revision,"桃")).toBeUndefined();
    expect(imitate(state,s,0,state.revision,u)).toEqual(cues.imitate);
    state=fixture(state,...state.stack.splice(depth).reverse());
    expect(state.turn.attacks).toBe(1);
    expect(state.players[0].hand).toHaveLength(3);
  }
  expect(qingChoices(state,s,0)).toEqual([]);
  expect(state.players[3].hp).toBe(g.players[3].hp-2);
  expect(accuse(state,s,0,state.revision,"闪")).toEqual(cues.mark);
});

test("14390 · first declared use not nested resolution, exact mark only, one HP loss",()=>{
  const {g,s}=setup(),card=g.players[1].hand[0];
  s.marks[1]=["桃","杀"];
  const use={actor:1,card,as:"杀",target:0};
  qingUse(g,s,3,use);
  qingUse(g,s,4,{...use,as:"桃"});
  expect(qingFinish(g,s,4,1)).toBeUndefined();
  const r=qingFinish(g,s,3,1)!;
  expect(r.address).toEqual(cues.loss);
  expect(s.marks[1]).toEqual(["桃"]);
  expect(qingFinish(g,s,3,1)).toBeUndefined();
  const after=fixture(g,r.effect);
  expect(after.players[1].hp).toBe(g.players[1].hp-1);
  expect(after.events.some(e=>e.type==="damage")).toBe(false);
});

test("14390 · prevent full hit with exactly two owned cards or source marks, lifetime exclusion",()=>{
  const hit:DamageEffect={kind:"damage",source:1,target:0,nature:"normal",damage:3,spread:false};
  const {g,s,p}=setup(),[a,b]=p.hand;
  const before=JSON.stringify(g);
  expect(feili(g,s,1,0,g.revision,hit,[a,a])).toBeUndefined();
  expect(feili(g,s,1,0,g.revision,hit,"clear")).toBeUndefined();
  feili(g,s,1,0,g.revision,hit,null);
  expect(feili(g,s,1,0,g.revision,hit,[a,b])).toBeUndefined();
  expect(JSON.stringify(g)).toBe(before);
  expect(feili(g,s,2,0,g.revision,hit,[a,b])?.address).toEqual(cues.discard);
  expect(p.hand).toHaveLength(1);
  s.marks[1]=["桃","杀"];
  expect(feili(g,s,3,0,g.revision,hit,"clear")).toEqual({prevented:true,address:cues.clear});
  expect(p.hand).toHaveLength(3);
  expect(s.marks[1]).toBeUndefined();
  expect(zengou(g,s,0,g.revision,1)).toBeUndefined();
  expect(zengou(g,s,0,g.revision,2)).toEqual(cues.inspect);
  checkState(g);
});

test("14390 · serial peach rechecks live HP, closes each use before the next or mark",()=>{
  const {g,s,p}=setup();
  p.hp=p.maxHp-2;
  zengou(g,s,0,g.revision,1);
  let state=g;
  const hand=p.hand.slice();
  for(let j=0;j<2;j++){
    const depth=state.stack.length,rev=state.revision;
    const u=qingChoices(state,s,0).find(a=>a.as==="桃")!;
    expect(u.materials).toEqual([]);
    expect(imitate(state,s,0,rev,u)).toEqual(cues.imitate);
    const snapshot=JSON.stringify({state,s});
    expect(imitate(state,s,0,rev,u)).toBeUndefined();
    expect(accuse(state,s,0,rev,"杀")).toBeUndefined();
    expect(replaceShared(state,s,0,rev)).toBeUndefined();
    expect(JSON.stringify({state,s})).toBe(snapshot);
    state=fixture(state,...state.stack.splice(depth).reverse());
    expect(state.players[0].hp).toBe(p.maxHp-1+j);
    expect(state.players[0].hand).toEqual(hand);
    checkState(state);
  }
  expect(qingChoices(state,s,0)).toEqual([]);
  expect(accuse(state,s,0,state.revision,"杀")).toEqual(cues.mark);
});

test("14390 · held peach and recovered HP each forbid a virtual peach without mutation",()=>{
  for(const held of [true,false]){
    const {g,p,s}=setup();
    p.hp=p.maxHp-1;
    zengou(g,s,0,g.revision,held?0:1);
    let state=g;
    if(!held){
      const u=qingChoices(g,s,0).find(a=>a.as==="桃")!;
      const depth=g.stack.length;
      expect(imitate(g,s,0,g.revision,u)).toEqual(cues.imitate);
      state=fixture(g,...g.stack.splice(depth).reverse());
      expect(state.players[0].hp).toBe(p.maxHp);
    }
    const snapshot=JSON.stringify({state,s});
    expect(qingChoices(state,s,0).some(a=>a.as==="桃")).toBe(false);
    expect(imitate(state,s,0,state.revision,{actor:0,card:0,target:0,as:"桃",materials:[]})).toBeUndefined();
    expect(JSON.stringify({state,s})).toBe(snapshot);
  }
});
