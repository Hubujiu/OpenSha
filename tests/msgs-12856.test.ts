import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { take } from "./position.ts";
import { perspective } from "../engine/view.ts";
import { commit } from "../engine/use.ts";
import { emit,settle,remove } from "../engine/zones.ts";
import { receive,trash } from "../engine/movement.ts";
import { checkState } from "../engine/invariants.ts";
import type { Game } from "../engine/model.ts";
import {
  mouZhurong,zhurongBench,zhurongCues,zhurongUse,lieren,lierenStrike,
  juxiangImmune,juxiangRecover,juxiangGift,
} from "../engine/abilities/msgs-12856.ts";
import type { ZhurongState } from "../engine/abilities/msgs-12856.ts";

const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const names=["张飞","关羽","赵云","孙尚香"];
function plain(owner=0):ZhurongState{
  return {owner,versionKey:mouZhurong.versionKey,raids:[],duels:[],outside:[]};
}
function attack(left=12,right=4,extra:number[]=[],name="杀"){
  const g=bench(names,[[name]]),s=plain();
  function rank(n:number){
    return g.drawPile.splice(g.drawPile.findIndex(id=>g.scenario.cards[id].rank===n),1)[0];
  }
  const a=rank(left),b=rank(right);
  g.players[0].hand.push(a);g.players[1].hand.push(b);
  const u={actor:0,target:1,card:g.players[0].hand[0],extra};
  commit(g,u);
  const seq=zhurongUse(g,s,u);
  return {g,s,a,b,u,seq:seq??-1};
}

test("12856 · sole slash seals both choices, strict win strikes only a third seat",()=>{
  const {g,s,a,b,u,seq}=attack(12,4,[],"火杀");
  const n=g.revision,view=JSON.stringify(perspective(g,1));
  expect(zhurongUse(g,s,u)).toBeUndefined();
  lieren(g,s,seq,n,1,b);
  lieren(g,s,seq,n+1,0,a);
  lieren(g,s,seq,n,0,b);
  expect(s.duels[0].sealed).toBeUndefined();
  lieren(g,s,seq,n,0,a);
  expect(s.duels[0].sealed).toBe(a);
  expect(JSON.stringify(perspective(g,1))).toBe(view);
  const saved=clone({g,s});
  function finish(g:Game,s:ZhurongState){
    expect(lieren(g,s,seq,n,1,b)).toEqual(zhurongCues.duel);
    expect(g.players[0].hand).toEqual([]);
    expect(g.players[1].hand).toEqual([]);
    expect(g.discardPile.slice(-2)).toEqual([a,b]);
    for(const t of [0,1,9])expect(lierenStrike(g,s,seq,n,0,t)).toBeUndefined();
    const result=lierenStrike(g,s,seq,n,0,2)!;
    expect(lierenStrike(g,s,seq,n,0,3)).toBeUndefined();
    return result;
  }
  const hit=finish(g,s);
  expect(finish(saved.g,saved.s)).toEqual(hit);
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(saved));
  expect(hit.address).toEqual(zhurongCues.strike);
  const fresh=bench(names);
  expect(fixture(fresh,hit.effect).players[2].hp).toBe(fresh.players[2].hp-1);
});

test("12856 · multi-target, empty, wrong print, tie, loss and both declines",()=>{
  expect(attack(12,4,[2]).seq).toBe(-1);
  for(const left of [3,4,5]){
    const {g,s,a,b,seq}=attack(left);
    lieren(g,s,seq,g.revision,0,a);
    lieren(g,s,seq,g.revision,1,b);
    expect(s.duels.length).toBe(left===5?1:0);
    if(left===5)lierenStrike(g,s,seq,g.revision,0,null);
    expect(lierenStrike(g,s,seq,g.revision,0,2)).toBeUndefined();
  }
  const {g,s,seq,u}=attack();
  const before=JSON.stringify(g);
  lieren(g,s,seq,g.revision,0,null);
  expect(s.duels).toEqual([]);
  expect(JSON.stringify(g)).toBe(before);
  expect(zhurongUse(g,{...plain(),versionKey:"祝融"},u)).toBeUndefined();
  g.players[1].hand=[];
  expect(zhurongUse(g,plain(),u)).toBeUndefined();
});

function invasion(actor:number){
  const g=bench(names),s=plain(),card=take(g,"南蛮入侵");
  g.players[actor].hand.push(card);
  const u={actor,card,target:null};
  commit(g,u,false);
  const seq=zhurongUse(g,s,u)!;
  return {g,s,card,seq};
}
test("12856 · immunity and actual table-to-discard capture are independent and once",()=>{
  const {g,s,card,seq}=invasion(1);
  expect(juxiangImmune(g,s,seq,2)).toBeUndefined();
  expect(juxiangImmune(g,s,seq,0)).toEqual(zhurongCues.immune);
  expect(juxiangImmune(g,s,seq,0)).toBeUndefined();
  expect(juxiangRecover(g,s,seq)).toBeUndefined();
  settle(g,card);
  expect(juxiangRecover(g,s,seq)).toEqual(zhurongCues.recover);
  expect(juxiangRecover(g,s,seq)).toBeUndefined();
  expect(g.players[0].hand).toEqual([card]);
  expect(g.discardPile.includes(card)).toBe(false);
  const x=invasion(2);
  settle(x.g,x.card);
  remove(x.g.discardPile,x.card);
  receive(x.g,x.g.players[3],x.card,trash);
  expect(juxiangRecover(x.g,x.s,x.seq)).toBeUndefined();
  expect(x.g.players[0].hand).toEqual([]);
});

function end(g:Game){
  g.turn.phase="end";
  emit(g,{type:"phase",actor:0,phase:"end"});
}
function stock(g:Game){
  // Fixture faces only. The shared pack supplies examples, not stock ids.
  return zhurongBench(g,0,g.scenario.cards.filter(c=>c.name==="南蛮入侵" && c.rank===7));
}
test("12856 · own use forbids gift, no draw-pile consumption or RNG on decline",()=>{
  const {g,s,seq,card}=invasion(0);
  settle(g,card);
  expect(juxiangRecover(g,s,seq)).toBeUndefined();
  s.outside=stock(g).outside;
  end(g);
  const rng=g.rng;
  expect(juxiangGift(g,s,g.revision,0,1)).toBeUndefined();
  g.turn.number++;end(g);
  juxiangGift(g,s,g.revision,0,null);
  expect(juxiangGift(g,s,g.revision,0,1)).toBeUndefined();
  expect(s.outside.length).toBe(2);
  expect(g.rng).toBe(rng);
});

test("12856 · seeded two-card external zone, private ids, self allowed, replay",()=>{
  const g=bench(names),deck=g.drawPile.slice(),s=stock(g);
  expect(juxiangGift(g,s,g.revision,0,2)).toBeUndefined();
  end(g);
  expect(juxiangGift(g,s,g.revision+1,0,2)).toBeUndefined();
  expect(juxiangGift(g,s,g.revision,0,12)).toBeUndefined();
  const saved=clone({g,s});
  const give=(g:Game,s:ZhurongState,target:number)=>juxiangGift(g,s,g.revision,0,target);
  expect(give(g,s,2)).toEqual(zhurongCues.gift);
  give(saved.g,saved.s,2);
  expect(JSON.stringify(saved)).toBe(JSON.stringify({g,s}));
  expect(give(g,s,1)).toBeUndefined();
  expect(s.outside.length).toBe(1);
  expect(perspective(g,2).hand).toHaveLength(1);
  expect(perspective(g,1).hand).toEqual([]);
  const other=clone({g,s});
  [other.g.players[2].hand[0],other.s.outside[0]]=[other.s.outside[0],other.g.players[2].hand[0]];
  expect(perspective(other.g,1)).toEqual(perspective(g,1));
  g.turn.number++;end(g);
  expect(give(g,s,0)).toEqual(zhurongCues.gift);
  expect(g.players[0].hand[0]===g.players[2].hand[0]).toBe(false);
  g.turn.number++;end(g);
  expect(give(g,s,3)).toBeUndefined();
  expect(g.drawPile).toEqual(deck);
  g.turn.phase="play";
  checkState(g);
});
