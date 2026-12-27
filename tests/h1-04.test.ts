import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {perspective} from "../engine/view.ts";
import {h1Trials,recordSkill,saveTrial,loadTrial} from "../engine/abilities/h1-04.ts";

test("H1 04 rejects identity, swapped stage, stale cancellation and foreign saves",()=>{
  const g=bench(["张飞","黄盖","赵云"]);
  for(const r of h1Trials){
    const b={...r,owner:0,matchId:"trial",scenarioRevision:"lab-4",cursor:3};
    const decode=(x:unknown)=>x===7?7:undefined;
    const raw=saveTrial(g,b,7)!;
    expect(loadTrial(g,b,raw,decode)).toBe(7);
    expect(saveTrial(g,{...b,mode:"身份"},7)).toBe(undefined);
    for(const patch of [{stage:1},{owner:1},{matchId:"other"},{scenarioRevision:"old"},
      {revision:0},{cursor:4},{versionKey:"msgs-4367-classic"}]){
      expect(loadTrial(g,{...b,...patch},raw,decode)).toBe(undefined);
    }
    expect(loadTrial(g,b,"{",decode)).toBe(undefined);
    expect(loadTrial(g,b,saveTrial(g,b,8)!,decode)).toBe(undefined);
    expect(loadTrial({...g,sequence:g.sequence+1},b,raw,decode)).toBe(undefined);
  }
});

test("H1 04 only emits exact printed origins with public fields",()=>{
  const g=bench(["张飞","黄盖","赵云"]);
  const seq=g.sequence;
  expect(recordSkill(g,0,h1Trials[0].versionKey,"sk-16344","base")).toBe(false);
  expect(recordSkill(g,0,h1Trials[0].versionKey,"sk-16747","base")).toBe(false);
  g.players[0].concealed=true;
  expect(recordSkill(g,0,h1Trials[0].versionKey,"sk-16747","use")).toBe(false);
  g.players[0].concealed=false;
  expect(g.sequence).toBe(seq);
  for(const r of h1Trials)for(const [skillId,name,branches] of r.skills)for(const branchId of branches){
    const versionKey=r.versionKey;
    expect(recordSkill(g,0,versionKey,skillId,branchId)).toBe(true);
    const e=perspective(g,1).events.at(-1);
    expect(JSON.stringify(e)).toBe(JSON.stringify({type:"skill",actor:0,name,
      origin:{versionKey,skillId,sourceId:"printed",branchId},seq:g.sequence,turn:g.turn.number}));
  }
  expect(g.sequence).toBe(seq+12);
});
