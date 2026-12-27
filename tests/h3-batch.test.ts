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
  expect(()=>pilotIdentity(5,"msgs-3807-alt")).toThrow();
  expect(()=>restore(pilotIdentity(5,"msgs-3807-classic"),encode(newMatch(ranked,4)))).toThrow();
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

import {caoAt,caoDecision} from "./cao-pilot.ts";
import {caiMode} from "./cai-pilot.ts";
import {distance} from "../engine/rules.ts";

test("[sk-3845] 伪溃 · private inspection, cancellation, distance, stale and restoration",()=>{
  const m=caoAt(1,6),a=legalActions(m.state);
  const no=submit(m,a.at(-1)!);
  expect(no.state.players[0].hp).toBe(5);
  expect(no.state.events).toEqual(m.state.events);
  expect(distance(m.state,0,3)).toBe(2);
  const x=submit(m,a[2]),saved=encode(x);
  expect(x.state.players[0].hp).toBe(4);
  expect(perspective(x.state,2).prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  expect(trySubmit(x,a[0]).accepted).toBe(false);
  expect(encode(x)).toBe(saved);
  const g=submit(load(saved),caoDecision(x.state)).state;
  expect(g.turn.attacks).toBe(0);
  expect(distance(g,0,3)).toBe(1);
  expect(distance(g,3,0)).toBe(2);
  expect(g.events.some(e=>e.type==="skill" && e.name==="伪溃" && e.origin?.branchId==="slash")).toBe(true);
  const other=caoAt(2,7);
  expect(submit(other,caoDecision(other.state)).state.players[0].hand.length).toBe(3);
});
test("[sk-3848] 励战 · four wounded seats, decline gives no draw",()=>{
  const m=caoAt(1,24),acts=legalActions(m.state);
  const yes=submit(load(encode(m)),acts[0]),no=submit(m,acts[1]);
  expect(yes.state.players.map(p=>p.hand.length-no.state.players[p.seat].hand.length)).toEqual([1,1,1,0,1]);
  expect(no.state.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-3848")).toBe(false);
});
test("[sk-3809] 默识 identity · forced attack has private conversion and no extra attack charge",()=>{
  const m=caiAt(1,17,caiMode),a=caiDecision(m.state);
  expect(perspective(m.state,2).prompt).toMatchObject({kind:"pick",options:[]});
  const g=submit(load(encode(m)),a).state;
  expect(g.turn.attacks).toBe(m.state.turn.attacks);
  expect(g.modes).toEqual([3]);
  expect(g.players[0].hand.length).toBe(m.state.players[0].hand.length-1);
  const declined=submit(m,legalActions(m.state).at(-1)!);
  expect(declined.state.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-3809")).toBe(false);
});
test("[sk-3808] 陈情 identity · helper cannot be patient, no public reveal before commitment",()=>{
  const m=caiAt(1,19,caiMode),q=m.state.prompt;
  if(q?.kind!=="pick")throw Error("Missing rescue");
  expect(q.options.map(o=>o.target??-1)).toEqual([2,3,4,-1]);
  const denied=submit(m,legalActions(m.state).at(-1)!);
  expect(denied.state.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-3808")).toBe(false);
  const helper=caiAt(1,23,caiMode);
  expect(perspective(helper.state,0).prompt).toMatchObject({kind:"pick",options:[]});
  expect(encode(submit(load(encode(helper)),caiDecision(helper.state)))).toBe(encode(caiAt(1,24,caiMode)));
});
