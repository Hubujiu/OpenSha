import {test,expect} from "nsh/test";
import {encode,legalActions,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {has} from "../engine/abilities/loadout.ts";
import {issueRanked} from "../engine/contest/pilot.ts";
import {contest} from "../standard/contest.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {load} from "../ui/session.ts";
import {rankedVoices} from "../ui/ranked-voice.ts";
import {sun,sunDecision,sunMode} from "./sun-pilot.ts";

const s=rankedPairs(sun);
function at(n:number,seed=5){
  let m=newMatch(s,seed);
  while(m.state.revision<n)m=submit(m,sunDecision(m.state));
  return m;
}

test("S12 SP孙尚香 · exact classic seat, revision and private recovery choices",()=>{
  expect(s.id).toBe("contest-pairs-pilot-1-msgs-3004-classic-41422");
  const stale={...s.ranked!,revision:41421};
  expect(()=>issueRanked(contest("pairs"),stale)).toThrow();
  expect(()=>issueRanked(contest("pairs"),{...s.ranked!,name:"孙尚香"})).toThrow();
  const m=at(42),g=m.state,save=encode(m),actions=legalActions(g);
  expect(load(save).state).toEqual(g);
  expect(()=>restore(sunMode,save)).toThrow();
  expect(g.players[1].general?.versionKey).toBe(sun);
  expect(g.h108a?.patients).toEqual([1]);
  expect(perspective(g,3).prompt).toMatchObject({title:"选择中",options:[]});
  expect("h108a" in perspective(g,3)).toBe(false);
  for(const change of [{at:41},{actor:3},{index:3}]){
    const r=trySubmit(m,{...actions[0],...change});
    expect(r.accepted).toBe(false);
    expect(r.match===m).toBe(true);
    expect(encode(m)).toBe(save);
  }
  const pass=submit(m,actions[2]).state,self=submit(m,actions[1]).state;
  const patient=submit(restore(s,save),actions[0]).state;
  expect(pass.h108a?.patients).toEqual([1]);
  expect(rankedVoices(perspective(pass,0),g.sequence)).toEqual([]);
  expect(self.players[1].hand.length-pass.players[1].hand.length).toBe(1);
  expect(self.h108a?.patients).toEqual([1]);
  expect(patient.players[3].hand.length-pass.players[3].hand.length).toBe(2);
  expect(patient.h108a?.patients).toEqual([1,3]);
});

test("S12 SP孙尚香 · 返乡 once, even if the same input advances past her turn",()=>{
  const m=at(38,7),g=m.state;
  expect(g.h108a?.patients).toEqual([3]);
  expect(has(g.players[0],sun+"/sk-3007")).toBe(false);
  const t=submit(load(encode(m)),sunDecision(g)).state;
  expect(t.turn.seat).toBe(1);
  expect(t.players[0].maxHp).toBe(4);
  expect(t.players[0].hp).toBe(g.players[0].hp+1);
  expect(has(t.players[0],sun+"/sk-3641")).toBe(false);
  expect(has(t.players[0],sun+"/sk-3007")).toBe(true);
  expect(rankedVoices(perspective(t,1),g.sequence)).toMatchObject([{actor:0,origin:{skillId:"sk-3642"},available:false}]);
  const later=at(160,7).state;
  expect(later.players[0].spent?.filter(k=>k===sun+"/sk-3642")).toHaveLength(1);
});

test("S12 SP孙尚香 · 枭姬 real equipment loss, decline or draw exactly twice after restore",()=>{
  const m=at(83),g=m.state,actions=legalActions(g);
  expect(g.h108a?.offer).toBe("loss");
  expect(g.transfers.some(t=>t.src===8 && t.dst===1)).toBe(true);
  const pass=submit(m,actions[1]).state,draw=submit(load(encode(m)),actions[0]).state;
  expect(draw.players[1].hand.length-pass.players[1].hand.length).toBe(2);
  expect(rankedVoices(perspective(pass,0),g.sequence)).toEqual([]);
  expect(rankedVoices(perspective(draw,0),g.sequence)).toMatchObject([{actor:1,
    origin:{versionKey:sun,skillId:"sk-3007",sourceId:"derived",branchId:"base"},available:false}]);
});
