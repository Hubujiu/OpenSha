import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { dealer,openRaid } from "../engine/abilities/invasion.ts";
import { answer,choices,cues,damageDealt,designated,immune,meng,mengView,raidAllowed,
  rally,recoverRaid,startMeng } from "../engine/abilities/msgs-12997.ts";
import { bench,fixture } from "./lab.ts";
import { equip,play,take } from "./position.ts";

const h=(seq:number,owner=0)=>({owner,seq,key:meng.huoshou});
const z=(seq:number,owner=0)=>({owner,seq,key:meng.zaiqi});
const discard=(g:Game):Game=>({...g,turn:{...g.turn,phase:"discard"}});

test("12997/12994: random discard recovery once at play start and one raid per phase",()=>{
  const make=()=>{
    const g=bench(["孟获","关羽","张飞"]);
    g.discardPile.push(take(g,"杀"),take(g,"南蛮入侵"),take(g,"南蛮入侵"));
    return g;
  };
  const g=make(),copy=make(),s=startMeng(0);
  expect(recoverRaid(g,s,z(1),1)).toBe(undefined);
  expect(recoverRaid(discard(g),s,h(1),1)).toBe(undefined);
  expect(recoverRaid(g,s,h(1),1)).toEqual({address:cues.recover});
  recoverRaid(copy,startMeng(0),h(1),1);
  expect(copy.rng).toBe(g.rng);
  expect(copy.players[0].hand).toEqual(g.players[0].hand);
  expect(g.discardPile).toHaveLength(2);
  expect(recoverRaid(g,s,h(2),1)).toBe(undefined);
  const u={actor:0,target:null,card:g.players[0].hand[0]};
  expect(raidAllowed(g,s,1,u)).toBe(true);
  designated(g,s,h(3),1,u);
  expect(raidAllowed(g,s,1,u)).toBe(false);
  expect(raidAllowed(g,s,2,u)).toBe(true);
  expect(raidAllowed(g,s,1,{...u,as:"杀"})).toBe(true);
  expect(raidAllowed(g,s,1,{...u,actor:1})).toBe(true);
  const done=play(g,"南蛮入侵");
  expect(done.players[1].hp).toBe(3);
});

test("12997/12994: change only raid damage credit and block owner, first damage once",()=>{
  const g=bench(["关羽","张飞","吕布"],[["南蛮入侵"]]),s=startMeng(1);
  const u={actor:0,target:null,card:g.players[0].hand[0]};
  openRaid(g,u);
  expect(dealer(g,0,u.card)).toBe(0);
  expect(immune(g,s,1,u)).toBe(true);
  expect(immune(g,s,2,u)).toBe(false);
  expect(designated(g,s,h(1,1),1,u)).toEqual({address:cues.source});
  expect(dealer(g,0,u.card)).toBe(1);
  const t=play(bench(["关羽","孟获","吕布","张飞"],[["南蛮入侵"]]),"南蛮入侵");
  expect(t.players[1].hp).toBe(4);
  let seq=2;
  for(const e of t.events)if(e.type==="damage")damageDealt(t,s,z(seq++,1),e.source,e.amount);
  expect(s.charge).toBe(1);
});

test("12997/12995: current 0/7, turn rather than hit count, phase timing, cancel and cap",()=>{
  const g=bench(["孟获","张飞"]),s=startMeng(0);
  expect(s.charge).toBe(0);
  damageDealt(g,s,z(1),1,2);
  damageDealt(g,s,z(2),0,0);
  expect(rally(discard(g),s,z(3),1,"discardEnd",[0])).toBe(undefined);
  for(let i=1;i<=8;i++){
    g.turn.number++;
    damageDealt(g,s,z(i*2+2),0,3);
    damageDealt(g,s,z(i*2+3),0,1);
    expect(s.charge).toBe(Math.min(i,7));
  }
  expect(rally(discard(g),s,z(20),1,"discardStart",[0])).toBe(undefined);
  expect(rally(discard(g),s,z(20),1,"discardEnd",[1,1])).toBe(undefined);
  expect(rally(discard(g),s,z(20),1,"discardEnd",[])).toEqual({});
  expect(rally(discard(g),s,z(21),1,"discardEnd",[0])).toBe(undefined);
  expect(s.charge).toBe(7);
});

test("12997/12995: include self, seat order, private payment, real draw and discard heal, replay",()=>{
  const g=bench(["孟获","张飞","关羽"],[[],["酒"]]),s=startMeng(0);
  equip(g,1,"青釭剑");
  g.players[0].hp=3;
  damageDealt(g,s,z(1),0,1);
  g.turn.number++;
  damageDealt(g,s,z(2),0,1);
  expect("charge" in mengView(s,1)).toBe(false);
  expect(rally(discard(g),s,z(3),1,"discardEnd",[1,0])).toEqual({address:cues.rally});
  expect(s.charge).toBe(0);
  expect(choices(g,s,1)).toEqual([]);
  const t=fixture(g,...answer(g,s,z(4),0,g.revision,null)!);
  expect(t.players[0].hand).toHaveLength(1);
  expect(choices(t,s,0)).toEqual([]);
  expect(choices(t,s,1)).toHaveLength(3);
  expect(answer(t,s,z(5),1,g.revision,null)).toBe(undefined);
  expect(answer(t,s,z(5),1,t.revision,t.players[0].hand[0])).toBe(undefined);
  const saved=JSON.parse(JSON.stringify(s)),card=t.players[1].equipment.weapon!;
  const steps=answer(t,s,z(6),1,t.revision,card)!;
  expect(answer(t,saved,z(6),1,t.revision,card)).toEqual(steps);
  const done=fixture(t,...steps);
  expect(done.players[0].hp).toBe(4);
  expect(done.discardPile).toContain(card);
  expect(s.queue).toEqual([]);
});
