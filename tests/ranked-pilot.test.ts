import {rankedVoices} from "../ui/ranked-voice.ts";
import {expect,test} from "nsh/test";
import {newMatch,submit,trySubmit,encode,perspective,legalActions,restore} from "../engine/index.ts";
import type {Match} from "../engine/match.ts";
import {contest} from "../standard/contest.ts";
import {rankedEntries,rankedPairs} from "../standard/ranked.ts";
import {rankedDecision} from "./ranked-pilot.ts";
import {load} from "../ui/session.ts";

function at(key:string,n:number,seed=5){
  let m=newMatch(rankedPairs(key),seed);
  while(m.state.revision<n)m=submit(m,rankedDecision(m.state));
  return m;
}
function choose(m:Match,index:number){
  return submit(m,{type:"choose",actor:m.state.prompt!.actor,at:m.state.revision,index});
}

test("pairs · every enabled revision uses ABBA, private disjoint offers and the original deal",()=>{
  for(const {versionKey,revision} of rankedEntries){
    const table=rankedPairs(versionKey);
    expect(table.id.endsWith(versionKey+"-"+revision)).toBe(true);
    let m=newMatch(table,5);
    const names:string[]=[];
    for(let actor=0;actor<4;actor++){
      const own=perspective(m.state,actor);
      expect(own.candidates).toHaveLength(3);
      names.push(...own.candidates.map(h=>h.versionKey??h.name));
      for(const p of own.players)if(p.seat!==actor){
        expect(p.general).toBeUndefined();
        const other=perspective(m.state,p.seat);
        expect(other.candidates).toEqual([]);
        expect(other.actions).toEqual([]);
      }
      m=submit(m,rankedDecision(m.state));
    }
    expect(new Set(names).size).toBe(12);
    const g=m.state;
    expect(g.players[0].general?.versionKey).toBe(versionKey);
    expect(g.players.map(p=>p.team)).toEqual([0,1,1,0]);
    expect(g.players.map(p=>p.hand.length)).toEqual([5,4,4,5]);
    expect(g.players.every(p=>!p.role && !p.partner)).toBe(true);
    expect(load(encode(m)).state).toEqual(g);
    expect(()=>restore(contest("pairs"),encode(m))).toThrow();
  }
});

test("pairs · no aliases, activity entries, foreign tables or forged subscriptions",()=>{
  for(const key of ["裴秀","msgs-4367","msgs-16322-classic","msgs-16746-classic","msgs-12409-classic"])
    expect(()=>rankedPairs(key)).toThrow();
  const s=rankedPairs("msgs-4367-classic");
  for(const change of [{contest:"reserves" as const},{id:"contest-1-pairs"},{ranked:undefined},
    {ranked:{...s.ranked!,skills:[]}}, {rulePack:"{}"}])
    expect(()=>newMatch({...s,...change},5)).toThrow();
  const ordinary=newMatch(contest("pairs"),5);
  expect(ordinary.state.draft!.pool.flat().some(h=>h.versionKey!==undefined)).toBe(false);
  expect(load(encode(ordinary)).state).toEqual(ordinary.state);
  const skipped=choose(newMatch(s,5),1);
  expect(skipped.state.players[0].general?.versionKey).toBeUndefined();
  expect(load(encode(skipped)).state).toEqual(skipped.state);
});

test("pairs · cancel 爵制 without spending, stale and foreign commands preserve the pending payment",()=>{
  const key="msgs-4367-classic",m=at(key,7),before=JSON.stringify(m.state);
  for(const change of [{actor:1},{at:6},{index:99}]){
    const result=trySubmit(m,{type:"choose",actor:0,at:7,index:3,...change});
    expect(result.accepted).toBe(false);
    expect(result.match===m).toBe(true);
    expect(JSON.stringify(m.state)).toBe(before);
  }
  const back=choose(m,legalActions(m.state).length-1);
  expect(back.state.players).toEqual(m.state.players);
  expect(back.state.events).toEqual(m.state.events);
  expect(back.state.rng).toBe(m.state.rng);
  expect(choose(load(encode(m)),3).state.players[0].hand).toEqual([80,35,86,130]);
});

test("pairs · the two sealed 怃戎 orders look identical to the responder until confirmation",()=>{
  const m=at("msgs-13237-classic",6);
  const strike=choose(m,0),appeal=choose(m,1);
  expect(perspective(strike.state,1)).toEqual(perspective(appeal.state,1));
  expect(perspective(strike.state,0).actions).toEqual([]);
  const hit=choose(load(encode(strike)),0),wound=choose(load(encode(appeal)),0);
  expect(hit.state.players[1].hp).toBe(m.state.players[1].hp-1);
  expect(wound.state.players[0].hp).toBe(m.state.players[0].hp-1);
  expect(hit.state.players[0].hand.length).toBe(m.state.players[0].hand.length+1);
});

test("pairs · 戎备 is limited, 明伐 keeps the other hand secret and enforces a lost duel",()=>{
  const key="msgs-3670-classic";
  const armed=at(key,6);
  expect(Object.keys(armed.state.players[0].equipment).length).toBeGreaterThan(0);
  expect(legalActions(armed.state).some(a=>a.type==="activate" && a.name===key+"/sk-3676")).toBe(false);
  const m=at(key,56);
  expect(perspective(m.state,0).prompt).toEqual({kind:"pick",actor:1,title:"选择中",options:[]});
  const lost=choose(load(encode(m)),0);
  expect(lost.state.commandHero?.restricted).toBe(lost.state.turn.number);
  expect(legalActions(lost.state).some(a=>a.type==="play" && a.target!=null && a.target!==0)).toBe(false);
});

test("pairs · 筑舰 pays each eligible seat once, 断索 releases before fire and partner aid is optional",()=>{
  const key="msgs-4743-classic";
  const build=at(key,32,1),paid=choose(build,1);
  expect(paid.state.players.map((p,i)=>p.hand.length-build.state.players[i].hand.length)).toEqual([1,1,0,0]);
  const cut=at(key,73,1),fire=choose(cut,0);
  expect(fire.state.events.slice(-2).map(e=>e.type)).toEqual(["link","damage"]);
  expect(fire.state.players[0].linked).toBe(false);
  expect(fire.state.players[0].hp).toBe(cut.state.players[0].hp-1);
  const aid=at(key,109,1);
  expect(aid.state.prompt).toMatchObject({title:"同伴阵亡",actor:3});
  expect(choose(aid,0).state.players[3].hand.length).toBe(choose(aid,1).state.players[3].hand.length+1);
});

test("pairs · only a fresh, visible, correctly owned skill reaches the empty approved voice catalog",()=>{
  const key="msgs-4367-classic";
  const m=at(key,7),last=m.state.sequence;
  const pending=perspective(m.state,1);
  expect(rankedVoices(pending,0)).toEqual([]);
  const canceled=choose(m,legalActions(m.state).length-1);
  expect(rankedVoices(perspective(canceled.state,1),last)).toEqual([]);
  const paid=choose(m,3),v=perspective(paid.state,1);
  const event=v.events.find(e=>e.type==="skill" && e.origin?.skillId==="sk-4368");
  if(event?.type!=="skill" || !event.origin)throw Error("missing public skill");
  const calls=rankedVoices(v,last);
  expect(calls).toHaveLength(1);
  expect(calls[0].available).toBe(false);
  expect(rankedVoices(perspective(load(encode(paid)).state,1),paid.state.sequence)).toEqual([]);
  expect(rankedVoices({...v,players:v.players.map(p=>({...p,general:undefined}))},last)).toEqual([]);
  for(const change of [{actor:2},{origin:{...event.origin,skillId:"sk-4745"}},
    {origin:{...event.origin,versionKey:"msgs-4743-classic"}},{origin:undefined}])
    expect(rankedVoices({...v,events:[{...event,...change}]},last)).toEqual([]);
});
