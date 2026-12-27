import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { take } from "./position.ts";
import { emit } from "../engine/zones.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { choulue,choulueChoices,choulueUse,cues,liuDamage,liuye,offer,polu,poluStart } from "../engine/abilities/msgs-3024.ts";
import type { LiuState } from "../engine/abilities/msgs-3024.ts";
import type { Game } from "../engine/model.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["张飞","关羽","赵云","孙尚香"],[[],["闪","桃"]]);
  const s:LiuState={owner:0,versionKey:liuye.versionKey};
  return {g,s};
}
function hit(g:Game,s:LiuState,amount:number,name?:string){
  emit(g,{type:"damage",source:1,actor:0,amount,nature:"normal"});
  return liuDamage(g,s,name?{card:g.scenario.cards.findIndex(c=>c.name===name)}:undefined);
}
function finish(g:Game,depth:number){
  const pending=g.stack.splice(depth).reverse();
  return fixture(g,...pending);
}

test("3024 · cart requires external provider, no invented equipment, no replay",()=>{
  const {g,s}=setup();
  emit(g,{type:"turn",actor:0});
  const before=JSON.stringify(g);
  expect(poluStart(g,{...s,versionKey:"刘晔"})).toBeUndefined();
  expect(poluStart(g,s)?.request).toBe("霹雳车");
  expect(poluStart(g,s)).toBeUndefined();
  expect(JSON.stringify(g)).toBe(before);
});

test("3024 · one draw and random remaining weapon per point, native equip, resume",()=>{
  const {g,s}=setup();
  hit(g,s,2,"决斗");
  expect(liuDamage(g,s)).toBeUndefined();
  const saved=clone({g,s});
  function run(g:Game,s:LiuState){
    const depth=g.stack.length;
    const order=g.drawPile.slice();
    expect(polu(g,s)).toEqual(cues.arm);
    const one=finish(g,depth);
    expect(one.drawPile).toEqual(order.slice(0,-1).filter(id=>id!==one.players[0].equipment.weapon));
    expect(one.players[0].equipment.weapon).toBeDefined();
    expect(one.players[0].hand).toHaveLength(1);
    expect(polu(one,s)).toEqual(cues.arm);
    const two=finish(one,depth);
    expect(two.players[0].hand).toHaveLength(2);
    expect(two.discardPile.includes(one.players[0].equipment.weapon!)).toBe(true);
    expect(polu(two,s)).toBeUndefined();
    checkState(two);
    return two;
  }
  const end=run(g,s);
  expect(JSON.stringify(run(saved.g,saved.s))).toBe(JSON.stringify(end));
});

test("3024 · no weapon in remaining deck only draws, no random or discard search",()=>{
  const {g,s}=setup();
  for(const id of g.drawPile.slice()){
    const c=g.scenario.cards[id];
    if(c.effect.kind==="equipment" && c.effect.slot==="weapon")
      g.discardPile.push(take(g,c.name,c.suit,c.rank));
  }
  const seed=g.rng;
  hit(g,s,1);
  expect(polu(g,s)).toEqual(cues.arm);
  expect(g.rng).toBe(seed);
  expect(g.players[0].hand).toHaveLength(1);
  expect(g.players[0].equipment.weapon).toBeUndefined();
  checkState(g);
});

test("3024 · owner decline and donor refusal, stale and forged donor, private request",()=>{
  const {g,s}=setup();
  hit(g,s,1,"杀");
  emit(g,{type:"phase",actor:0,phase:"play"});
  const view=JSON.stringify(perspective(g,2));
  expect(choulue(g,s,0,g.revision,null)).toBeUndefined();
  expect(choulue(g,s,0,g.revision,1)).toBeUndefined();
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(choulue(g,s,0,g.revision,0)).toBeUndefined();
  expect(choulue(g,s,0,g.revision,1)).toBe(1);
  const before=JSON.stringify(perspective(g,2));
  expect(offer(g,s,2,g.revision,g.players[1].hand[0])).toBeUndefined();
  expect(offer(g,s,1,g.revision+1,g.players[1].hand[0])).toBeUndefined();
  expect(offer(g,s,1,g.revision,null)).toBeUndefined();
  expect(offer(g,s,1,g.revision,g.players[1].hand[0])).toBeUndefined();
  expect(JSON.stringify(perspective(g,2))).toBe(before);
  expect(JSON.parse(view).hand).toEqual([]);
  expect(choulueChoices(g,s)).toEqual([]);
});

test("3024 · delayed and cardless damage do not overwrite last face, gift is not material",()=>{
  const {g,s}=setup();
  hit(g,s,1,"决斗");
  hit(g,s,1,"杀");
  hit(g,s,1,"闪电");
  hit(g,s,1);
  expect(s.previous).toBe("杀");
  emit(g,{type:"phase",actor:0,phase:"play"});
  choulue(g,s,0,g.revision,1);
  const card=g.players[1].hand[0];
  expect(offer(g,s,1,g.revision,card)).toEqual({address:cues.gift,name:"杀"});
  const depth=g.stack.length;
  expect(choulueUse(g,s,0,g.revision,0)).toBeUndefined();
  expect(choulueUse(g,s,0,g.revision,1)).toEqual(cues.copy);
  expect(choulueUse(g,s,0,g.revision,1)).toBeUndefined();
  expect(g.resolving).toEqual([]);
  const end=finish(g,depth);
  expect(end.players[0].hand).toEqual([card]);
  expect(end.players[1].hp).toBe(g.players[1].hp-1);
});
