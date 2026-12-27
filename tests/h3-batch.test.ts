import {expect,test} from "nsh/test";
import {encode,legalActions,submit,trySubmit,restore,perspective,newMatch} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {simaAt,simaDecision} from "./sima-pilot.ts";
import {ranked,caiAt,caiDecision} from "./cai-pilot.ts";
import {contest} from "../standard/contest.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {s12Pool} from "../engine/contest/s12.ts";
import {qu,sima} from "../engine/abilities/msgs-3602.ts";

test("[sk-3609] 郡兵 · third player cannot see payment, interrupted return saves exactly",()=>{
  const offer=simaAt(1,36),decline=submit(offer,legalActions(offer.state).at(-1)!);
  expect(decline.state.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-3609")).toBe(false);
  const m=simaAt(1,38);
  expect(perspective(m.state,3).prompt).toMatchObject({kind:"pick",options:[]});
  expect(perspective(m.state,3).actions).toEqual([]);
  const back=load(encode(m)),done=submit(back,simaDecision(back.state));
  expect(encode(done)).toBe(encode(simaAt(1,39)));
  expect(done.state.players[3].hand.length).toBe(2);
});
test("[sk-3610] 去疾 · wrong ID, stale and cancelled payment, real heal",()=>{
  const m=simaAt(1,57),a=simaDecision(m.state);
  expect(a).toMatchObject({type:"activate",name:qu.key});
  expect(trySubmit(m,{...a,type:"activate",name:"去疾"}).accepted).toBe(false);
  const ready=simaAt(1,60),before=encode(ready);
  expect(trySubmit(ready,a).accepted).toBe(false);
  expect(encode(ready)).toBe(before);
  const cancelled=submit(ready,legalActions(ready.state).at(-1)!);
  expect(cancelled.state.events).toEqual(m.state.events);
  expect(cancelled.state.players[0].hand).toEqual(m.state.players[0].hand);
  expect(cancelled.state.turn.flags).toEqual(m.state.turn.flags);
  const paid=submit(load(before),simaDecision(ready.state));
  expect(paid.state.players[0].hp).toBe(4);
  expect(paid.state.turn.flags).toContain(qu.key);
  expect(encode(paid)).toBe(encode(simaAt(1,61)));
});
test("S12 · no legacy saves or off-season versions in the pilot",()=>{
  const ordinary=contest("pairs");
  expect(s12Pool.map(h=>h.versionKey).filter(Boolean)).toEqual(["msgs-3807-classic"]);
  expect(()=>restore(ordinary,encode(newMatch(ranked,4)))).toThrow();
  expect(()=>restore(ranked,encode(newMatch(ordinary,4)))).toThrow();
  expect(()=>pilotIdentity(5,"msgs-3807-classic")).toThrow();
  expect(()=>pilotIdentity(4,sima)).toThrow();
  expect(load(encode(newMatch(ordinary,4))).state.scenario.id).toBe(ordinary.id);
});
test("[sk-3808] 陈情 · helper-only four-suit payment and real rescue",()=>{
  const m=caiAt(17,49),a=caiDecision(m.state);
  expect(perspective(m.state,2).prompt).toMatchObject({kind:"pick",options:[]});
  const before=encode(m);
  expect(trySubmit(m,{...a,actor:2}).accepted).toBe(false);
  expect(encode(m)).toBe(before);
  const done=submit(load(before),a);
  expect(done.state.players[3]).toMatchObject({hp:1,life:"alive"});
  expect(done.state.events.some(e=>e.type==="skill" && e.origin?.branchId==="peach")).toBe(true);
  expect(encode(done)).toBe(encode(caiAt(17,50)));
});
test("[sk-3809] 默识 · first decline closes both, second conversion survives recovery",()=>{
  const m=caiAt(4,13);
  const no=submit(m,legalActions(m.state).at(-1)!);
  expect(no.state.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-3809")).toBe(false);
  const second=load(encode(caiAt(4,15)));
  const done=submit(second,caiDecision(second.state));
  expect(done.state.events.flatMap(e=>e.type==="skill" && e.origin?[e.origin.branchId]:[])).toEqual(["first","second"]);
});
test("H3 · forged pilot package cannot silently lose distance or change mode",()=>{
  const cavalry=pilotIdentity(5,"msgs-2200-classic");
  expect(()=>newMatch({...cavalry,rulePack:undefined},1)).toThrow();
  expect(()=>newMatch({...pilotIdentity(5,sima),rulePack:cavalry.rulePack},1)).toThrow();
  expect(()=>newMatch({...ranked,rulePack:cavalry.rulePack},1)).toThrow();
  expect(()=>newMatch({...ranked,id:ranked.id,contest:"duel"},1)).toThrow();
});
