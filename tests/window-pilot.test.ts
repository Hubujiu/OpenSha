import {expect,test} from "nsh/test";
import {submit,trySubmit,legalActions,encode,perspective} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {authorize,command,project} from "../engine/kernel.ts";
import {musterSkill,ming} from "../engine/abilities/pilot-contract.ts";
import {windowAt,windowDecision} from "./window-pilot.ts";

test("[sk-3676] 戎备 · single-use target, five installations, cancellation and reload",()=>{
  const m=windowAt(1,6),g=m.state;
  const cancel=submit(m,legalActions(g).at(-1)!);
  expect(cancel.state.events).toEqual(g.events);
  expect(legalActions(cancel.state).some(a=>a.type==="activate" && a.name===musterSkill.key)).toBe(true);
  const t=submit(load(encode(m)),windowDecision(g)).state;
  expect(t.players[0].equipment).toEqual({weapon:141,armor:151,offensive:158,defensive:156,treasure:161});
  expect(t.players[0].hand).toEqual(g.players[0].hand);
  expect(g.players[0].equipment).toEqual({});
  expect(t.events.filter(e=>e.seq>g.sequence && e.type==="play")).toHaveLength(5);
  expect(()=>authorize(project(t),command({type:"activate",actor:0,at:7,name:musterSkill.key}))).toThrow();
});

test("[sk-3674] 明伐 · sealed answer and printed-rank reward follow the selected equipment",()=>{
  const m=windowAt(1,49),g=m.state;
  const decline=submit(m,legalActions(g).at(-1)!).state;
  expect(decline.commandHero?.shown).toBe(undefined);
  expect(decline.events).toEqual(g.events);
  const reply=submit(m,windowDecision(g)),v=perspective(reply.state,0);
  expect(v.actions).toEqual([]);
  expect(v.prompt).toMatchObject({kind:"pick",actor:1,options:[]});
  expect(v.events).toEqual(g.events);
  const a=windowDecision(reply.state);
  expect(trySubmit(reply,{...a,actor:0}).accepted).toBe(false);
  const take=submit(load(encode(reply)),a);
  expect(take.state.players[0].equipment.offensive).toBe(undefined);
  const earned=submit(load(encode(take)),windowDecision(take.state)).state;
  expect(earned.players[0].hand.slice(-2)).toEqual([155,143]);
  expect(g.scenario.cards[143].rank).toBe(g.scenario.cards[158].rank-1);
  const events=earned.events.filter(e=>e.seq>g.sequence);
  expect(events.flatMap(e=>e.type==="skill" && e.origin?.skillId===ming.id?[e.origin.branchId]:[])).toEqual(["duel","boost","won"]);
  expect(events.some(e=>"card" in e && e.card===143)).toBe(false);
});

test("[sk-3674] 明伐 · blocked duel denies other targets and expires on turn change",()=>{
  const m=load(encode(windowAt(1,139,1))),g=m.state;
  expect(g.commandHero?.restricted).toBe(g.turn.number);
  const open={...g,commandHero:undefined};
  const a=legalActions(open).find(x=>x.type==="play" && x.target!=null && x.target!==0);
  if(!a)throw Error("Missing prohibited play");
  expect(trySubmit(m,a).accepted).toBe(false);
  expect(()=>authorize(project(g),command(a))).toThrow();
  let next=m;
  while(next.state.turn.number===g.turn.number && next.state.prompt)next=submit(next,windowDecision(next.state,1));
  expect(next.state.commandHero?.restricted).toBe(undefined);
});
