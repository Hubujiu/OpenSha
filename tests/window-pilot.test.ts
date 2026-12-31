import {replayUntil} from "./replay-until.ts";
import {newMatch} from "../engine/match.ts";
import {distance} from "../engine/rules.ts";
import {expect,test} from "nsh/test";
import {submit,trySubmit,legalActions,encode,perspective} from "../engine/index.ts";
import {load,loadAsync} from "../standard/archive-session.ts";
import {authorize,command,project,certify} from "../engine/kernel.ts";
import {musterSkill,ming,windowAt,windowDecision,commandMode,loyaltyMode,raidMode} from "./window-pilot.ts";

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

test("[sk-3674] 明伐 · sealed answer and printed-rank reward follow the selected equipment",async()=>{
  const m=windowAt(1,49),g=m.state;
  const decline=submit(m,legalActions(g).at(-1)!).state;
  expect(decline.bookmark?.shown).toBe(undefined);
  expect(decline.events).toEqual(g.events);
  const reply=submit(m,windowDecision(g)),v=perspective(reply.state,0);
  expect(v.actions).toEqual([]);
  expect(v.prompt).toMatchObject({kind:"pick",actor:1,options:[]});
  expect(v.events).toEqual(g.events);
  const a=windowDecision(reply.state);
  expect(trySubmit(reply,{...a,actor:0}).accepted).toBe(false);
  const take=submit(await loadAsync(encode(reply)),a);
  expect(take.state.players[0].equipment.offensive).toBe(undefined);
  const earned=submit(await loadAsync(encode(take)),windowDecision(take.state)).state;
  expect(earned.players[0].hand.slice(-2)).toEqual([155,143]);
  expect(g.scenario.cards[143].rank).toBe(g.scenario.cards[158].rank-1);
  const events=earned.events.filter(e=>e.seq>g.sequence);
  expect(events.flatMap(e=>e.type==="skill" && e.origin?.skillId===ming.key.split("/")[1]?[e.origin.branchId]:[])).toEqual(["duel","boost","won"]);
  expect(events.some(e=>"card" in e && e.card===143)).toBe(false);
});

test("[sk-3674] 明伐 · blocked duel denies other targets and expires on turn change",async()=>{
  const text=encode(await replayUntil(newMatch(commandMode,1),139,g=>windowDecision(g,1)));
  const m=await loadAsync(text),g=m.state;
  expect(g.bookmark?.restricted).toBe(g.turn.number);
  const open={...g,bookmark:undefined};
  const a=legalActions(open).find(x=>x.type==="play" && x.target!=null && x.target!==0);
  if(!a)throw Error("Missing prohibited play");
  expect(trySubmit(m,a).accepted).toBe(false);
  expect(()=>authorize(project(g),command(a))).toThrow();
  let next=m;
  while(next.state.turn.number===g.turn.number && next.state.prompt)next=submit(next,windowDecision(next.state,1));
  expect(next.state.bookmark?.restricted).toBe(undefined);
});

const z=(seed:number,n:number,p=0)=>windowAt(seed,n,p,loyaltyMode);
test("[sk-4835] 忠勇 · verified discard recovery, gift, cancellation and stale claims",()=>{
  const m=z(1,8),g=m.state;
  expect(g.resolving).toContain(28);
  expect(g.discardPile).toContain(61);
  expect(perspective(g,1).prompt).toMatchObject({kind:"pick",options:[]});
  const cancel=submit(m,legalActions(g).at(-1)!);
  expect(cancel.state.events).toEqual(g.events);
  expect(cancel.state.discardPile.slice(-2)).toEqual([61,28]);
  expect(trySubmit(cancel,windowDecision(g)).accepted).toBe(false);
  const answer=windowDecision(g,2),t=submit(load(encode(m)),answer).state;
  expect(t.players[0].hand).toContain(61);
  expect(t.players[2].hand).toContain(28);
  expect(t.useRecord?.ban.cards).toEqual([61]);
  expect(t.events.at(-1)).toMatchObject({origin:{skillId:"sk-4835",branchId:"gift"}});
  expect(g.useRecord?.ban.cards).toEqual([]);
  const claim=project(g);
  expect(()=>certify({...claim,pilot:{...claim.pilot,dodges:[62]}},project(t),command(answer))).toThrow();
  expect(()=>certify({...claim,pilot:{...claim.pilot,tag:""}},project(t),command(answer))).toThrow();
});

test("[sk-4835] 忠勇 · pass grants one more slash and the next slash consumes the damage bonus",()=>{
  const m=load(encode(z(6,19,1))),g=m.state;
  expect(g.useRecord?.window).toMatchObject({boost:true,quota:1});
  const a=windowDecision(g,1);
  expect(a).toMatchObject({type:"play",card:25});
  const before=project(g);
  expect(()=>authorize({...before,pilot:{...before.pilot,extra:0}},command(a))).toThrow();
  const t=submit(m,a).state;
  expect(t.turn.attacks).toBe(2);
  expect(t.useRecord?.window.boost).toBe(false);
  const last=z(6,24,1).state;
  expect(last.turn.attacks).toBe(3);
  expect(last.events.at(-2)).toMatchObject({type:"damage",amount:2});
  expect(last.players[1].hand).toContain(19);
  expect(last.useRecord?.ban.cards).toEqual([19]);
  expect(legalActions(last).some(x=>x.type==="play" && x.card===19)).toBe(false);
});

test("[sk-4835] 忠勇 · successful virtual dodge cannot award either slash or judgement card",async()=>{
  const m=await replayUntil(newMatch(loyaltyMode,2),104,windowDecision),g=m.state;
  expect(g.prompt).toMatchObject({kind:"pick",title:"八卦阵"});
  const t=submit(await loadAsync(encode(m)),windowDecision(g)).state;
  expect(t.events.filter(e=>e.seq>g.sequence).map(e=>e.type)).toEqual(["judge"]);
  expect(t.discardPile).toContain(36);
  expect(t.discardPile).toContain(51);
  expect(t.useRecord?.pending).toEqual([]);
  expect(t.prompt?.kind).toBe("play");
});

test("[sk-12410] 奔袭 · sealed payment, abort, distance and expiry",()=>{
  const m=windowAt(1,6,0,raidMode),g=m.state;
  expect(g.players[0].hand).toContain(121);
  expect(perspective(g,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  expect(distance(g,0,2)).toBe(2);
  const cancel=submit(m,legalActions(g).at(-1)!).state;
  expect(cancel.events).toEqual(g.events);
  expect(cancel.expansion).toBe(undefined);
  const t=submit(load(encode(m)),windowDecision(g)).state;
  expect(distance(t,0,2)).toBe(1);
  expect(distance(t,2,0)).toBe(2);
  expect(t.discardPile).toContain(121);
  const event=t.events.at(-1);
  expect(event?.type==="skill" && event.origin?.skillId).toBe("sk-12410");
  const stale=trySubmit(m,{type:"choose",actor:0,at:5,index:0});
  expect(stale.accepted).toBe(false);
  expect(m.state).toBe(g);
  const expired=submit(submit(m,windowDecision(g)),{type:"end",actor:0,at:7}).state;
  expect(expired.expansion).toBe(undefined);
});

test("[sk-12410] 奔袭 · one use, two additions, one payment, reward only after the last response",()=>{
  const m=windowAt(1,12,1,raidMode),g=m.state;
  expect(g.expansion?.added.map(a=>a.seat)).toEqual([2,3]);
  expect(g.expansion?.hit).toBe(1);
  expect(g.expansion?.settled).toBe(undefined);
  const t=submit(load(encode(m)),windowDecision(g,1)).state;
  expect(t.expansion?.settled).toBe(true);
  expect(t.players[0].hand.length).toBe(g.players[0].hand.length+5);
  const later=windowAt(1,15,1,raidMode).state;
  expect(later.expansion?.hit).toBe(1);
  expect(later.events.filter(e=>e.type==="draw" && e.amount===5)).toHaveLength(1);
  const noHit=windowAt(0,47,2,raidMode).state;
  expect(noHit.expansion?.hit).toBe(0);
  expect(noHit.expansion?.settled).toBe(true);
  expect(noHit.events.filter(e=>e.type==="draw" && e.amount===5)).toHaveLength(0);
});

test("[sk-12410] 奔袭 · borrow keeps its own legal victim per armed target",async()=>{
  const m=await replayUntil(newMatch(raidMode,10),58,g=>windowDecision(g,3)),g=m.state;
  expect(g.expansion?.choices).toEqual([1,2,4].map(victim=>({seat:3,victim})));
  const t=submit(await loadAsync(encode(m)),windowDecision(g,3)).state;
  expect(t.expansion?.added).toEqual([{seat:3,victim:1}]);
  expect(t.expansion?.choices).toEqual([]);
});
