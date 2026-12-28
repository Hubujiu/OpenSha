import {test,expect} from "nsh/test";
import {encode,legalActions,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {issueRanked} from "../engine/contest/pilot.ts";
import {contest} from "../standard/contest.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {load} from "../ui/session.ts";
import {rankedVoices} from "../ui/ranked-voice.ts";
import {renDecision} from "./h4b-ren-policy.ts";
import {renHero,renSkill} from "../engine/abilities/h4b-ren.ts";

const s=rankedPairs(renHero.versionKey),sp=rankedPairs("msgs-3833-classic");
function at(n:number){
  let m=newMatch(s,0);
  while(m.state.revision<n)m=submit(m,renDecision(m.state));
  return m;
}

test("S12 曹仁 · exact revision and private choice, reject SP substitution",()=>{
  expect(s.id).toBe("contest-pairs-pilot-1-msgs-1990-classic-34822");
  for(const change of [{revision:41427},{name:"SP曹仁"},{skills:sp.ranked!.skills}]){
    expect(()=>issueRanked(contest("pairs"),{...s.ranked!,...change})).toThrow();
  }
  const m=at(14),g=m.state,save=encode(m),a=legalActions(g);
  expect(load(save).state).toEqual(g);
  expect(()=>restore(sp,save)).toThrow();
  expect(g.players[0].general?.versionKey).toBe(renHero.versionKey);
  expect(perspective(g,0).prompt).toMatchObject({kind:"pick",title:"据守 · 摸三张并翻面"});
  for(const seat of [1,2,3]){
    expect(perspective(g,seat).prompt).toMatchObject({title:"选择中",options:[]});
    expect(perspective(g,seat).actions).toEqual([]);
  }
  for(const change of [{at:13},{actor:1},{index:2}]){
    const r=trySubmit(m,{...a[0],...change});
    expect(r.accepted).toBe(false);
    expect(r.match===m).toBe(true);
    expect(encode(m)).toBe(save);
  }
  const pass=submit(m,a[1]).state,use=submit(restore(s,save),a[0]).state;
  expect(pass.players[0].hand).toEqual(g.players[0].hand);
  expect(pass.players[0].faceDown).toBe(false);
  expect(rankedVoices(perspective(pass,1),g.sequence)).toEqual([]);
  expect(use.players[0].hand.length).toBe(g.players[0].hand.length+3);
  expect(use.players[0].faceDown).toBe(true);
  expect(rankedVoices(perspective(use,1),g.sequence)[0]).toMatchObject({
    actor:0,available:false,origin:{versionKey:renHero.versionKey,skillId:renSkill.id,sourceId:"printed",branchId:"base"}
  });
});

test("S12 曹仁 · face up skips one turn and can offer again",()=>{
  const m=at(43),g=m.state;
  expect(g.players[0].faceDown).toBe(true);
  const t=submit(load(encode(m)),renDecision(g)).state;
  expect(t.players[0].faceDown).toBe(false);
  expect(t.turn.number).toBe(g.turn.number+2);
  expect(t.turn.seat).toBe(2);
  expect(rankedVoices(perspective(t,1),g.sequence)).toEqual([]);
  expect(at(57).state.prompt).toMatchObject({actor:0,title:"据守 · 摸三张并翻面"});
});
