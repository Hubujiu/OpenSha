import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { addresses,afterLoss,cooperate,designate,expirePact,finishPact,progress,settleRoar,
  slashRights,startFei,strikeEvent,success,suppresses,zhangfei } from "../engine/abilities/msgs-3627.ts";
import { bench,fixture } from "./lab.ts";
import { dead,equip,pass } from "./position.ts";

const roar=(seq:number)=>({owner:0,key:zhangfei.paoxiao,seq});
const aid=(seq:number)=>({owner:0,key:zhangfei.xieji,seq});
const prepare=(g:Game):Game=>({...g,turn:{...g.turn,phase:"prepare"}});
const close=(g:Game,seat=1):Game=>({...g,turn:{...g.turn,seat,number:g.turn.number+1,phase:"end"}});
const slash=(g:Game)=>({actor:0,card:g.scenario.cards.findIndex(c=>c.name==="杀"),target:1,materials:[]});

test("3627/3628: unlimited, equipped range, repeat once per use and selective turn suppression",()=>{
  const g=bench(["张飞","关羽","吕布"],[["桃","酒"],["闪"],["闪"]]);
  const s=startFei(0),u=slash(g);
  expect(slashRights(g,s,roar(0).key)).toEqual({unlimited:true,noDistance:false});
  equip(g,0,"青釭剑");
  expect(slashRights(g,s,roar(0).key).noDistance).toBe(true);
  expect(slashRights(g,s,roar(0).key,[g.players[0].equipment.weapon!]).noDistance).toBe(false);
  expect(designate(g,s,aid(1),1,u)).toBe(undefined);
  expect(designate(g,s,roar(1),1,u)).toEqual({use:u});
  expect(designate(g,s,roar(1),1,u)).toBe(undefined);
  const hit=designate(g,s,roar(2),1,{...u,extra:[2]})!;
  expect(hit.address).toEqual(addresses.roar);
  const t=fixture(g,{kind:"launch",use:hit.use});
  for(const target of [1,2]){
    expect(t.players[target].hp).toBe(2);
    expect(t.players[target].hand).toHaveLength(1);
    expect(suppresses(t,s,target,false)).toBe(true);
    expect(suppresses(t,s,target,true)).toBe(false);
    expect(suppresses(close(t),s,target,false)).toBe(false);
  }
  expect(designate(g,s,roar(3),2,u)).toEqual({use:u});
  const lost=fixture(t,...settleRoar(t,s,roar(4),2,[])!);
  expect(lost.players[0].hp).toBe(3);
  const saved=JSON.parse(JSON.stringify(s)),copy={...lost};
  const cost=afterLoss(lost,s,roar(5),2)!;
  expect(afterLoss(copy,saved,roar(5),2)).toEqual(cost);
  expect(copy.rng).toBe(lost.rng);
  expect(afterLoss(lost,s,roar(6),2)).toBe(undefined);
  const paid=fixture(lost,...cost);
  expect(paid.players[0].hand).toHaveLength(1);
  const again=fixture(paid,...settleRoar(paid,s,roar(7),2,[])!);
  const done=fixture(again,...afterLoss(again,s,roar(8),2)!);
  expect(done.players[0].hp).toBe(2);
  expect(done.players[0].hand).toHaveLength(0);
  expect(s.debts).toEqual([]);
});

test("3627/3628: only kills credited to this use waive loss, no phantom discard",()=>{
  const g=bench(["张飞","关羽","吕布"]),s=startFei(0);
  designate(g,s,roar(1),1,slash(g));
  designate(g,s,roar(2),1,{...slash(g),extra:[2]});
  dead(g,1);
  expect(settleRoar(g,s,roar(3),2,[1,2])).toEqual([{kind:"loseHp",target:0,amount:1}]);
  expect(afterLoss(g,s,roar(4),2)).toEqual([]);
  expect(s.debts).toEqual([]);
});

test("3627/3629: optional start, no foreign owner, stale, duplicate or private detail on public cue",()=>{
  const g=bench(["张飞","关羽","吕布"],[["桃"]]),s=startFei(0);
  const choice={partner:1,goal:"同仇"} as const;
  expect(cooperate(g,s,aid(1),choice)).toBe(undefined);
  const q=prepare(g);
  expect(cooperate(q,s,{...aid(1),owner:1},choice)).toBe(undefined);
  expect(cooperate(q,s,aid(1),{...choice,partner:0})).toBe(undefined);
  expect(cooperate(q,s,aid(1),null)).toEqual({});
  expect(cooperate(q,s,aid(2),choice)).toBe(undefined);
  const t=startFei(0);
  expect(cooperate(q,t,aid(1),choice)).toEqual({address:{versionKey:"msgs-3627-classic",
    sourceId:"printed",skillId:"sk-3629",kind:"skill",branchId:"cooperate"}});
  progress(t,aid(2),{actor:0,kind:"damage",amount:3});
  progress(t,aid(2),{actor:1,kind:"damage",amount:3});
  progress(t,aid(3),{actor:2,kind:"damage",amount:1});
  expect(success(t)).toBe(false);
  expect(finishPact(close(g),t,aid(4),"turnEnd",[1])).toBe(undefined);
  progress(t,aid(5),{actor:1,kind:"damage",amount:1});
  expect(success(t)).toBe(true);
  expect(finishPact(close(g),t,aid(6),"turnEnd",[])).toEqual({steps:[]});
  expect(success(t)).toBe(false);
});

test("3627/3629: four suits require actual discards or use/play according to the chosen pact",()=>{
  const g=prepare(bench(["张飞","关羽"]));
  for(const goal of ["疏财","勠力"] as const){
    const s=startFei(0);
    cooperate(g,s,aid(1),{partner:1,goal});
    progress(s,aid(2),{actor:1,kind:goal==="疏财"?"use":"discard",suit:"♠"});
    progress(s,aid(3),{actor:0,kind:"use",suit:null});
    let seq=4;
    for(const suit of ["♥","♦","♣","♣","♠"] as const){
      expect(success(s)).toBe(false);
      progress(s,aid(seq++),{actor:seq%2,kind:goal==="疏财"?"discard":seq%2?"use":"playOut",suit});
    }
    expect(success(s)).toBe(true);
  }
});

test("3627/3629: partner turn close, range, one virtual launch, actual damage rewards, restore",()=>{
  const g=bench(["张飞","关羽","吕布","刘备","黄盖"]),s=startFei(0);
  cooperate(prepare(g),s,aid(1),{partner:1,goal:"并进"});
  progress(s,aid(2),{actor:0,kind:"draw",amount:7});
  expect(success(s)).toBe(false);
  progress(s,aid(3),{actor:1,kind:"draw",amount:1});
  const end=close(g);
  expect(finishPact(end,s,aid(4),"endPhase",[1])).toBe(undefined);
  expect(finishPact(close(g,2),s,aid(4),"turnEnd",[1])).toBe(undefined);
  for(const targets of [[0],[1,1],[2],[1,2,3,4]])
    expect(finishPact(end,s,aid(4),"turnEnd",targets)).toBe(undefined);
  const copy=JSON.parse(JSON.stringify(s));
  const result=finishPact(end,s,aid(4),"turnEnd",[1,4])!;
  expect(finishPact(end,copy,aid(4),"turnEnd",[1,4])).toEqual(result);
  expect(result.address).toEqual(addresses.strike);
  expect(result.steps).toHaveLength(1);
  let t=fixture(g,...result.steps);
  while(t.prompt?.kind==="evade")t=pass(t);
  expect(t.players[1].hp).toBe(3);
  expect(t.players[4].hp).toBe(3);
  expect(strikeEvent(s,aid(5),3,{source:0,amount:1})).toBe(undefined);
  const damage=t.events.filter(e=>e.type==="damage");
  expect(damage).toHaveLength(2);
  let seq=6;
  for(const e of damage)if(e.type==="damage")t=fixture(t,...strikeEvent(s,aid(seq++),4,e)!);
  expect(t.players[0].hand).toHaveLength(2);
  expect(strikeEvent(s,aid(seq++),4,"closed")).toEqual([]);
  expect(strikeEvent(s,aid(seq),4,{source:0,amount:1})).toBe(undefined);
});

test("3627/3629: pending rescue retains the pact, confirmed death clears it without a strike",()=>{
  const g=prepare(bench(["张飞","关羽","吕布"])),s=startFei(0);
  cooperate(g,s,aid(1),{partner:1,goal:"同仇"});
  progress(s,aid(2),{actor:1,kind:"damage",amount:4});
  g.players[1].life="dying";
  expirePact(g,s,aid(3));
  expect(success(s)).toBe(true);
  dead(g,1);
  expect(finishPact(close(g),s,aid(4),"turnEnd",[2])).toBe(undefined);
  expirePact(g,s,aid(5));
  expect(s.pact).toBe(undefined);
  expect(s.strike).toBe(undefined);
  g.turn.number++;
  expect(cooperate(g,s,aid(6),{partner:2,goal:"勠力"})).toEqual({address:addresses.cooperate});
});
