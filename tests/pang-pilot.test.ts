import {expect,test} from "nsh/test";
import {newMatch,encode,legalActions,perspective,submit,trySubmit} from "../engine/index.ts";
import {deathKey,pang} from "./offer-trials.ts";
import {distance} from "../engine/rules.ts";
import {load,loadAsync} from "../standard/archive-session.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pangAt,pangDecision,pangMode} from "./pang-pilot.ts";
import {replayUntil} from "./replay-until.ts";

test("[sk-2201] 马术 · one-way distance across two seats in the real draft",()=>{
  const g=pangAt(1,5).state;
  expect(g.players[0].general?.versionKey).toBe(pang);
  expect([distance(g,0,2),distance(g,2,0)]).toEqual([1,2]);
  const mode=pilotIdentity(5,pang);
  expect(()=>newMatch({...mode,rulePack:undefined},1)).toThrow();
  expect(()=>pilotIdentity(4,pang)).toThrow();
  expect(()=>pilotIdentity(5,"庞德")).toThrow();
  expect(perspective(pangAt(6,2).state,2).players[1].general).toBe(undefined);
});
test("[sk-2202] 决死 · cancellation, private response and save",()=>{
  const m=pangAt(1,5),a=pangDecision(m.state);
  expect(a).toMatchObject({type:"activate",name:deathKey});
  expect(trySubmit(m,{...a,type:"activate",name:"决死"}).accepted).toBe(false);
  for(const n of [6,7]){
    const x=pangAt(1,n),g=x.state;
    expect(perspective(g,1).prompt).toMatchObject({kind:"pick",options:[]});
    const c=submit(x,legalActions(g).at(-1)!);
    expect(c.state.players[0].hand).toEqual(m.state.players[0].hand);
    expect(c.state.events).toEqual(m.state.events);
    expect(trySubmit(c,a).accepted).toBe(false);
  }
  const saved=load(encode(pangAt(1,8)));
  expect(perspective(saved.state,0).prompt).toMatchObject({kind:"pick",options:[]});
  const done=submit(saved,pangDecision(saved.state));
  expect(encode(done)).toBe(encode(pangAt(1,9)));
  expect(publicVoiceEvents("pang",perspective(done.state,2).events).filter(e=>e.address).map(e=>e.address))
    .toEqual([{versionKey:pang,skillId:"sk-2202",sourceId:"printed",branchId:"higher",kind:"skill"}]);
});
test("[sk-2202] 决死 · repeat, then virtual duel without charging another card",async()=>{
  expect(pangDecision(pangAt(0,43).state)).toMatchObject({name:deathKey});
  let m=newMatch(pangMode,1);
  while(m.state.revision<202){
    m=submit(m,pangDecision(m.state));
    if(m.state.revision%32===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  const done=submit(m,pangDecision(m.state));
  expect(done.state.events.slice(-2)).toMatchObject([{type:"play",as:"决斗"},{type:"damage",actor:1,source:0}]);
  expect(done.state.players[0].hand).toEqual(m.state.players[0].hand);
  const restored=await loadAsync(encode(done));
  expect(restored.state).toEqual(done.state);
  expect(encode(restored)).toBe(encode(done));
});

test("[sk-2202] 决死 · loaded treasure releases its contents before the chosen equipment",async()=>{
  const m=await replayUntil(newMatch(pangMode,0),79,pangDecision),g=m.state;
  expect(g.players[0].storage).toEqual([110]);
  const after=submit(await loadAsync(encode(m)),pangDecision(g)).state;
  expect(after.transfers.slice(0,2).map(x=>[x.id,x.src,x.dst])).toEqual([[110,6,1],[161,4,1]]);
  expect(after.players[0].storage).toEqual([]);
  expect(g.players[0].storage).toEqual([110]);
});

test("[sk-2202] 决死 · equal HP, but the last discard activates 空城 before the virtual duel",async()=>{
  const m=await replayUntil(newMatch(pangMode,8),116,g=>pangDecision(g,1)),g=m.state;
  expect(g.players[0].general?.skills).toContain("空城");
  expect(g.players[0].hand).toEqual([51]);
  expect([g.players[0].hp,g.players[g.turn.seat].hp]).toEqual([2,2]);
  const after=submit(m,pangDecision(g,1)).state;
  expect(after.players[0].hand).toEqual([]);
  const events=after.events.filter(e=>e.seq>g.sequence);
  expect(events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-2202" && e.origin.branchId==="blocked")).toBe(true);
  expect(events.some(e=>e.type==="play" && e.as==="决斗")).toBe(false);
});
