import { expect,test } from "nsh/test";
import type { Game, GameEvent } from "../engine/model.ts";
import { afterJuyi,benghuai,canBenghuai,canJuyi,cues,dan,gongao,gongaoVitals,juyi,startDan,weizhong } from "../engine/abilities/msgs-3432.ts";
import { perspective } from "../engine/view.ts";
import { bench,fixture } from "./lab.ts";
import { choose,dead } from "./position.ts";

const at=(g:Game,phase:"prepare"|"end"):Game=>({...g,turn:{...g.turn,phase}});
const event=(seq:number,actor=1):GameEvent=>({type:"death",turn:1,seq,actor});

test("3432/3433: only confirmed other deaths, growth precedes healing, replay cannot double credit",()=>{
  const g=bench(["张飞","关羽","刘备"]),s=startDan(0);
  expect(gongao(g,s,dan.gongao,event(1))).toBe(undefined);
  g.players[1].life="dying";
  expect(gongao(g,s,dan.gongao,event(2))).toBe(undefined);
  dead(g,1);
  expect(gongao(g,s,dan.juyi,event(3))).toBe(undefined);
  expect(gongao(g,s,dan.gongao,event(3,0))).toBe(undefined);
  const result=gongao(g,s,dan.gongao,event(3))!;
  expect(result).toEqual({address:cues.grow,cap:5,then:{kind:"heal",actor:0,amount:1}});
  expect(gongaoVitals(4,4)).toEqual({cap:5,hp:5});
  expect(gongaoVitals(1,4)).toEqual({cap:5,hp:2});
  expect(gongao(g,JSON.parse(JSON.stringify(s)),dan.gongao,event(3))).toBe(undefined);
});

test("3432/3434: strict surviving count, wounded, actual draw to cap then grant once",()=>{
  const g=bench(["张飞","关羽","刘备","吕布"],[["酒"]]),s=startDan(0);
  g.players[0].hp=3;
  expect(canJuyi(at(g,"prepare"),0,false)).toBe(false);
  const t=bench(["张飞","关羽","刘备"],[["酒"]]);
  expect(canJuyi(at(t,"prepare"),0,false)).toBe(false);
  t.players[0].hp=3;
  expect(juyi(t,s,dan.juyi,t.revision)).toBe(undefined);
  const opening=juyi(at(t,"prepare"),s,dan.juyi,t.revision)!;
  expect(s.awakened).toBe(false);
  expect(opening.steps).toEqual([{kind:"draw",actor:0,count:3}]);
  const done=fixture(t,...opening.steps);
  expect(done.players[0].hand).toHaveLength(4);
  expect(perspective(done,1).hand).toEqual([]);
  expect("hand" in perspective(done,1).players[0]).toBe(false);
  const copy=JSON.parse(JSON.stringify(s));
  expect(afterJuyi(done,copy,t.revision)).toEqual([dan.benghuai,dan.weizhong]);
  expect(afterJuyi(done,copy,t.revision)).toBe(undefined);
  expect(juyi(at(done,"prepare"),copy,dan.juyi,done.revision)).toBe(undefined);
});

test("3432/3435/3436: minimum ties skip, mandatory two-way payment, only max loss draws",()=>{
  const g=bench(["张飞","关羽","刘备"]),s=startDan(0);
  s.awakened=true;
  expect(canBenghuai(at(g,"end"),0,true)).toBe(false);
  g.players[1].hp=2;
  expect(canBenghuai(at(g,"end"),0,false)).toBe(false);
  const ask=benghuai(at(g,"end"),s,dan.benghuai,5)!;
  expect(benghuai(at(g,"end"),s,dan.benghuai,5)).toBe(undefined);
  const q=fixture(g,ask.step);
  if(q.prompt?.kind!=="pick")throw Error("Missing 崩坏 choice");
  expect(q.prompt.options).toHaveLength(2);
  expect(perspective(q,1).prompt).toMatchObject({options:[]});
  const hp=choose(q),cap=choose(q,1);
  expect(hp.players[0]).toMatchObject({hp:3,maxHp:4});
  expect(cap.players[0]).toMatchObject({hp:3,maxHp:3});
  expect(weizhong(hp,s,dan.weizhong,hp.events.find(e=>e.type==="loseHp")!)).toBe(undefined);
  const lost=cap.events.find(e=>e.type==="loseMaxHp")!;
  const draw=weizhong(cap,s,dan.weizhong,lost)!;
  expect(fixture(cap,draw.step).players[0].hand).toHaveLength(1);
  expect(weizhong(cap,s,dan.weizhong,lost)).toBe(undefined);
  const gain:GameEvent={type:"gainMaxHp",actor:0,turn:1,seq:lost.seq+1,amount:2};
  expect(weizhong(cap,startDan(0),dan.weizhong,gain)).toBe(undefined);
  expect(weizhong(cap,s,dan.weizhong,gain)?.step).toEqual(draw.step);
});
