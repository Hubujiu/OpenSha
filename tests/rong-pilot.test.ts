import {yieldBetweenActions} from "./yield.ts";
import {test,expect} from "nsh/test";
import {encode,legalActions,newMatch,perspective,submit,trySubmit} from "../engine/index.ts";
import {authorize,command,project} from "../engine/kernel.ts";
import {rongKey,rongAt,rongDecision,rongMode} from "./rong-pilot.ts";
import {replayUntil} from "./replay-until.ts";
import {load,loadAsync} from "../standard/archive-session.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";

test("[sk-13244] 怃戎 · sealed orders, wrong seat, cancellation and replay through both ballots",()=>{
  const start=rongAt(1,7),g=start.state;
  const cancel=submit(start,legalActions(g).at(-1)!);
  expect(cancel.state.events).toEqual(g.events);
  expect(cancel.state.turn.flags.includes(rongKey)).toBe(false);
  const hostile=submit(start,rongDecision(g)),peace=submit(start,rongDecision(g,1));
  for(const viewer of [1,2]){
    const v=perspective(hostile.state,viewer);
    expect(v).toEqual(perspective(peace.state,viewer));
    expect(v.events).toEqual(g.events);
    expect(v.actions.length).toBe(viewer===1?2:0);
  }
  const a=rongDecision(hostile.state);
  expect(trySubmit(hostile,{...a,actor:0}).accepted).toBe(false);
  const t=submit(load(encode(hostile)),a).state;
  expect(t.players[1].hp).toBe(g.players[1].hp-1);
  expect(t.players[0].hand.length).toBe(g.players[0].hand.length+1);
  expect(t.turn.flags.includes(rongKey)).toBe(true);
  expect(legalActions(t).some(x=>x.type==="activate" && x.name===rongKey)).toBe(false);
  const cues=publicVoiceEvents("rong",perspective(t,2).events).filter(e=>e.address);
  expect(cues.map(e=>e.address?.branchId)).toEqual(["strike"]);
  const hurt=submit(load(encode(peace)),a).state;
  expect(hurt.players[0].hp).toBe(g.players[0].hp-1);
  expect(hurt.events.some(e=>e.type==="damage" && e.actor===0 && e.source===null)).toBe(true);
});

test("[sk-13244] 怃戎 · blind exchange, tribute, and one skipped draw survive save",async()=>{
  const m=rongAt(1,9,2);
  expect(perspective(m.state,0).prompt).toMatchObject({options:[{label:"手牌"}]});
  const back=load(encode(m)),taken=submit(back,rongDecision(back.state,2));
  expect(taken.state.players[1].hand.length).toBe(3);
  expect(perspective(taken.state,1).prompt).toMatchObject({options:[]});
  const exchange=rongAt(1,12,2).state;
  expect(exchange.players[1].hand.length).toBe(5);
  const tribute=rongAt(1,11,3).state;
  expect(tribute.players[1].hand.length).toBe(2);
  expect(tribute.players[0].hand.length).toBe(8);
  await yieldBetweenActions();
  let saved=await loadAsync(encode(rongAt(0,43,3)));
  expect(saved.state.drawClaims).toEqual([0]);
  while(saved.state.revision<48)saved=submit(saved,rongDecision(saved.state,3));
  expect(saved.state.drawClaims).toEqual([]);
  expect(saved.state.events.some(e=>e.type==="skip" && e.actor===0 && e.phase==="draw")).toBe(true);
});

test("[sk-13241] 矢志 · forced use and duel response preserve the physical dodge",async()=>{
  for(const [seed,n,orders] of [[2,99,1],[40,137,0]]){
    const m=await replayUntil(newMatch(rongMode,seed),n,g=>rongDecision(g,orders)),g=m.state,a=rongDecision(g,orders);
    if(a.type!=="play" && a.type!=="respond")throw Error("Missing Shizhi action");
    expect(g.players[a.actor].hp).toBe(1);
    expect(g.scenario.cards[a.card].name).toBe("闪");
    expect(a.as).toBe("杀");
    expect(()=>authorize(project(g),command({...a,as:undefined}))).toThrow();
    const healed={...g,players:g.players.map(p=>p.seat===a.actor?{...p,hp:2}:p)};
    expect(()=>authorize(project(healed),command(a))).toThrow();
    const done=submit(m,a).state;
    expect(done.events.some(e=>e.seq>g.sequence && e.type==="skill" && e.origin?.skillId==="sk-13241")).toBe(true);
  }
});
