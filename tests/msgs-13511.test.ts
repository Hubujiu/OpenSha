import { expect,test } from "nsh/test";
import { bindHu,cues,guard,huban,pay,prevent,recover,type HuState } from "../engine/abilities/msgs-13511.ts";
import { bench } from "./lab.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"]),s=bindHu(huban.versionKey,0);
  g.turn.number=0;
  return {g,s};
}
test("[sk-13552] game start requires another living seat, invalid or cancelled input cannot bind",()=>{
  const {g,s}=start();
  expect(()=>bindHu("msgs-13511-alt",0)).toThrow();
  expect(guard(g,s,g.revision,null)).toBe(undefined);
  expect(guard(g,s,g.revision,0)).toBe(undefined);
  expect(guard(g,s,g.revision-1,1)).toBe(undefined);
  expect(guard(g,s,g.revision,1)).toEqual(cues.guard);
  expect(guard(g,s,g.revision,2)).toBe(undefined);
  g.turn.number=1;
  expect(guard(g,bindHu(huban.versionKey,0),g.revision,2)).toBe(undefined);
});
test("[sk-13552] one hit only; restored owner end draws exactly one in private and pays full HP cost",()=>{
  function run(restore:boolean){
    const {g,s}=start();
    guard(g,s,g.revision,1);g.turn.number=1;
    expect(prevent(g,s,1,2,2)).toBe(undefined);
    expect(prevent(g,s,1,1,0)).toBe(undefined);
    expect(prevent(g,s,2,1,2)).toEqual(cues.prevent);
    const state:HuState=restore?JSON.parse(JSON.stringify(s)):s;
    expect(prevent(g,state,3,1,1)).toBe(undefined);
    expect(state.marks).toBe(2);
    expect(pay(g,state)).toBe(undefined);
    g.turn.phase="end";g.turn.seat=2;
    expect(pay(g,state)).toBe(undefined);
    g.turn.seat=0;
    const seq=g.sequence;
    expect(pay(g,state)).toEqual(cues.pay);
    expect(state.marks).toBe(0);
    expect(g.players[0].hp).toBe(2);
    expect(g.players[0].hand).toHaveLength(1);
    expect(g.events.filter(e=>e.seq>seq).map(e=>e.type)).toEqual(["draw","loseHp"]);
    expect(g.events.some(e=>e.seq>seq&&"card" in e)).toBe(false);
    expect(prevent(g,state,3,1,1)).toBe(undefined);
    expect(prevent(g,state,4,1,1)).toEqual(cues.prevent);
    expect(prevent(g,state,5,1,1)).toBe(undefined);
    return {state,players:g.players,events:g.events};
  }
  expect(run(true)).toEqual(run(false));
});
test("[sk-13552] ward wounds another player, not self; one recovery per hit including multi-point hits",()=>{
  const {g,s}=start();
  guard(g,s,g.revision,1);g.turn.number=1;
  g.players[0].hp=1;
  expect(recover(g,s,1,1,1,1)).toBe(undefined);
  expect(recover(g,s,1,null,2,1)).toBe(undefined);
  expect(recover(g,s,2,1,2,3)).toEqual(cues.recover);
  expect(recover(g,s,2,1,2,3)).toBe(undefined);
  expect(g.players[0].hp).toBe(2);
  expect(recover(g,s,3,1,0,1)).toEqual(cues.recover);
});
