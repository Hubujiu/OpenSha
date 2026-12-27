import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { answer,awaken,challenge,choices,cues,discarded,jiang,jiangView,opening,
  permits,startJiang,turnStart } from "../engine/abilities/msgs-12529.ts";
import { bench,fixture } from "./lab.ts";
import { equip,pass } from "./position.ts";

const t=(seq:number)=>({key:jiang.tiaoxin,owner:0,seq});
const z=(seq:number)=>({key:jiang.zhiji,owner:0,seq});
const base=()=>bench(["姜维","张飞","关羽","吕布","刘备"],[[],["酒"],["杀"]]);
const prepare=(g:Game):Game=>({...g,turn:{...g.turn,phase:"prepare",number:g.turn.number+1}});

test("12529/15413: private 4/4, cancel, invalid seats, phase quota, discard count and cap",()=>{
  const g=base(),s=startJiang(0);
  expect(opening).toEqual({hp:4,shield:1});
  expect(jiangView(s,0)).toMatchObject({charge:4});
  expect("charge" in jiangView(s,1)).toBe(false);
  for(const ids of [[],[0],[2,2],[5]])expect(challenge(g,s,t(1),1,ids)).toBe(undefined);
  expect(challenge(g,s,z(1),1,[1])).toBe(undefined);
  expect(s).toEqual(startJiang(0));
  expect(challenge(g,s,t(1),1,[3])).toEqual({address:cues.challenge});
  expect(answer(g,s,t(2),3,g.revision,-1)).toEqual([]);
  expect(challenge(g,s,t(3),1,[1])).toBe(undefined);
  expect(challenge(g,s,t(3),2,[1,2,3,4])).toBe(undefined);
  discarded(g,s,t(3),0,3);
  expect(s.charge).toBe(3);
  const q:Game={...g,turn:{...g.turn,phase:"discard"}};
  discarded(q,s,t(3),1,2);
  expect(s.charge).toBe(3);
  discarded(q,s,t(4),0,3);
  expect(s.charge).toBe(4);
});

test("12529/15413: ordered private offers, actual gift and distant slash, stale choice and replay",()=>{
  const g=base(),s=startJiang(0);
  equip(g,1,"青釭剑");
  challenge(g,s,t(1),1,[2,1]);
  expect(choices(g,s,2)).toEqual([]);
  expect(choices(g,s,1)).toHaveLength(2);
  expect(answer(g,s,t(2),1,g.revision+1,0)).toBe(undefined);
  expect(answer(g,s,t(2),1,g.revision,-1)).toBe(undefined);
  const q=fixture(g,...answer(g,s,t(2),1,g.revision,0)!);
  expect(q.players[0].hand).toEqual(g.players[1].hand);
  const copy=JSON.parse(JSON.stringify(s));
  const hit=answer(q,s,t(3),2,q.revision,0)!;
  expect(answer(q,copy,t(3),2,q.revision,0)).toEqual(hit);
  expect(hit[0].kind).toBe("launch");
  let done=fixture(q,...hit);
  if(done.prompt?.kind==="evade")done=pass(done);
  expect(done.players[0].hp).toBe(g.players[0].hp-1);
  expect(done.players[2].hand).toEqual([]);
  expect(s.queue).toEqual([]);
});

test("12529/12531: four selected, compulsory max HP loss once, marked uses until owner turn",()=>{
  const g=bench(["姜维","张飞","关羽","吕布","刘备"],[["闪"]]),s=startJiang(0);
  expect(awaken(prepare(g),s,z(1),[2])).toBe(undefined);
  challenge(g,s,t(1),1,[1,2,3,4]);
  for(let i=1;i<=4;i++)answer(g,s,t(i+1),i,g.revision,-1);
  expect(awaken(g,s,z(6),[2])).toBe(undefined);
  const next=prepare(g);
  const result=awaken(next,s,z(6),[2,3])!;
  expect(result.address).toEqual(cues.awaken);
  const done=fixture(g,...result.steps);
  expect(done.players[0].maxHp).toBe(g.players[0].maxHp-1);
  expect(permits(s,2,3,"use")).toBe(false);
  expect(permits(s,2,0,"use")).toBe(true);
  expect(permits(s,2,2,"use")).toBe(true);
  expect(permits(s,2,3,"playOut")).toBe(true);
  turnStart(next,s,z(7));
  expect(s.marks).toEqual([2,3]);
  turnStart(prepare(next),s,z(8));
  expect(permits(s,2,3,"use")).toBe(true);
  expect(awaken(prepare(next),s,z(9),[1])).toBe(undefined);
});
