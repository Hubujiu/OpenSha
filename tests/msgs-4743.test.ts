import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {equip} from "./position.ts";
import {fleet,fleetPhase,wangJun} from "./set-trials.ts";

test("[msgs-4743-classic-sk-4744] 筑舰 self, atomic refusal, stale, replay and public payload",()=>{
  const g=bench(["张飞","赵云","吕布"]);
  equip(g,0,"青龙偃月刀");equip(g,1,"八卦阵");
  const s=fleetPhase(g,wangJun.versionKey),seq=g.sequence;
  const saved=JSON.stringify([g,s]);
  for(const targets of [[],[0],[0,0],[0,2]])expect(fleet(g,s,seq,"sk-4744",targets)).toBe(false);
  expect(fleet(g,s,seq-1,"sk-4744",[0,1])).toBe(false);
  expect(fleet(g,{...s,versionKey:"msgs-4367-classic"},seq,"sk-4744",[0,1])).toBe(false);
  expect(JSON.stringify([g,s])).toBe(saved);
  const [copy,state]=JSON.parse(saved);
  expect(fleet(g,s,seq,"sk-4744",[1,0])).toBe(true);
  expect(fleet(copy,state,seq,"sk-4744",[0,1])).toBe(true);
  expect(JSON.stringify([g,s])).toBe(JSON.stringify([copy,state]));
  expect(g.stack.slice(-2)).toEqual([{kind:"draw",actor:1,count:1,distribution:800001},{kind:"draw",actor:0,count:1,distribution:800001}]);
  expect("card" in g.events[g.events.length-1]).toBe(false);
  expect(fleet(g,s,g.sequence,"sk-4744",[0,1])).toBe(false);
});

test("[msgs-4743-classic-sk-4745] 断索 resets only selected before ordered fire",()=>{
  const g=bench(["张飞","赵云","吕布"]);
  const s=fleetPhase(g,wangJun.versionKey);
  expect(fleet(g,s,g.sequence,"sk-4745",[1])).toBe(false);
  for(const p of g.players)p.linked=true;
  g.players[1].faceDown=true;
  expect(fleet(g,s,g.sequence,"sk-4745",[1,0])).toBe(true);
  expect(g.players.map(p=>p.linked)).toEqual([false,false,true]);
  expect(g.players[1].faceDown).toBe(false);
  expect(g.stack.slice(-2)).toEqual([1,0].map(target=>({kind:"damage",source:0,target,damage:1,nature:"fire",spread:true})));
  expect(fleet(g,s,g.sequence,"sk-4745",[2])).toBe(false);
});
