import {expect,test} from "nsh/test";
import {bench,fixture,hurt,pickSeat} from "./lab.ts";
import {can,choose,end,equip,play,run} from "./position.ts";
import {turnLimit} from "../engine/rules.ts";
import {canCover} from "../engine/abilities/authority.ts";

const discard=(g:ReturnType<typeof bench>)=>run(g,a=>a.type==="discard","discard");

test("[drlt_yongsi] 庸肆 counts living factions and distinguishes zero, one and two damage",()=>{
  const start=bench(["张飞","袁术·雷","吕布","关羽","曹操"]);
  const y=end(start);
  expect(y.players[1].hand).toHaveLength(3);
  expect(end(y).players[1].hand).toHaveLength(4);
  const g=bench(["袁术·雷","张飞"],[["闪","闪","杀","桃"]]);
  g.players[0].hp=3;
  const once=end(fixture(g,hurt(1,0)));
  expect(once.prompt).toMatchObject({kind:"discard",count:1});
  expect(turnLimit(once,once.players[0])).toBe(3);
  const twice=end(fixture(g,hurt(1,0,2)));
  expect(twice.prompt).toMatchObject({kind:"discard",count:3});
  expect(turnLimit(twice,twice.players[0])).toBe(1);
  const standard=bench(["袁术","张飞"]);
  expect(end(standard).players[0].hand).toHaveLength(0);
});

test("[drlt_weidi] 伪帝 gives one per distinct faction ally before the compulsory discard",()=>{
  const g=bench(["袁术·雷","张飞","吕布","华雄"],[["杀","杀","杀","闪","闪","闪","桃"]],0);
  const start=end(g);
  expect(start.prompt).toMatchObject({title:"伪帝"});
  const second=pickSeat(start,2);
  if(second.prompt?.kind!=="pick")throw Error("second gift");
  expect(second.prompt.options.map(o=>o.target).filter(t=>t!==undefined)).toEqual([3,3,3,3,3,3]);
  const last=pickSeat(second,3);
  expect(last.prompt).toMatchObject({kind:"discard",count:1});
  expect(last.turn.compulsory).toBe(undefined);
  const t=discard(last);
  expect(t.players[0].hand).toHaveLength(4);
  expect(t.players[2].hand).toHaveLength(1);
  expect(t.players[3].hand).toHaveLength(1);
  const other=bench(["袁术·雷","吕布"],[["闪","闪","杀","杀","桃"]],1);
  expect(end(other).prompt).toMatchObject({kind:"discard",count:1});
});

test("[nzry_zhizheng] 掣政 checks the victim's reach, prevents damage but allows targeting, and counts use once",()=>{
  const g=bench(["孙亮","张飞","吕布","关羽"],[["决斗"],[],["闪"]]);
  expect(can(g,"决斗",2)).toBe(true);
  const q=play(g,"决斗",2);
  expect(q.players[2].hp).toBe(4);
  expect(end(q).turn.seat).toBe(1);
  const drop=end(g);
  expect(drop.prompt).toMatchObject({title:"掣政"});
  expect(choose(drop).players[2].hand).toHaveLength(0);
  equip(g,2,"青釭剑");
  expect(play(g,"决斗",2).players[2].hp).toBe(3);
});

test("[nzry_lijun] 立军 transfers the same slash after settlement and adds a single optional use",()=>{
  const g=bench(["孙权","孙亮","张飞"],[["杀","杀","杀"]],1);
  const first=play(g,"杀",2);
  expect(first.prompt).toMatchObject({title:"立军",actor:0});
  expect(first.players[2].hp).toBe(3);
  expect(first.resolving).toEqual([g.players[0].hand[0]]);
  const granted=choose(first);
  expect(granted.prompt).toMatchObject({title:"立军 · 增援",actor:1});
  expect(granted.players[1].hand).toEqual([g.players[0].hand[0]]);
  expect(granted.resolving).toHaveLength(0);
  expect(can(choose(granted,1),"杀",2)).toBe(false);
  const twice=choose(granted);
  expect(twice.players[0].hand).toHaveLength(3);
  expect(can(twice,"杀",2)).toBe(true);
  const q=play(twice,"杀",2);
  expect(q.prompt).toMatchObject({kind:"play"});
  expect(can(q,"杀",2)).toBe(false);
  expect(q.players[2].hp).toBe(2);
});

test("[nzry_kuizhu] 溃诛 offers only exact sums of distinct targets and finishes the entire group",()=>{
  const g=bench(["孙亮","张飞","关羽"],[["杀","杀","杀","杀","杀","杀"]]);
  g.players[1].hp=1;g.players[2].hp=2;
  const q=discard(discard(discard(end(g))));
  expect(q.prompt).toMatchObject({title:"溃诛"});
  const start=choose(q,1);
  expect(start.prompt).toMatchObject({title:"溃诛 · 剩余体力 3"});
  const part=pickSeat(start,1);
  if(part.prompt?.kind!=="pick")throw Error("missing remainder");
  expect(part.prompt.options.map(o=>o.target)).toEqual([2]);
  const hit=pickSeat(part,2);
  expect(hit.players[1].life).toBe("dead");
  expect(hit.players[2].hp).toBe(1);
  expect(hit.players[0].hp).toBe(3);
  const first=pickSeat(choose(q),0);
  if(first.prompt?.kind!=="pick")throw Error("stop");
  const draw=choose(first,first.prompt.options.length-1);
  expect(draw.players[0].hand).toHaveLength(4);
});

test("[nzry_kuizhu] 溃诛 excludes unreachable budgets including accidental duplicate payment",()=>{
  const g=bench(["孙亮","张飞","关羽"],[["杀","杀","杀","杀","杀"]]);
  g.players[1].hp=1;
  const q=discard(discard(end(g)));
  if(q.prompt?.kind!=="pick")throw Error("choice");
  expect(q.prompt.options.map(o=>o.label)).toEqual(["摸牌","放弃"]);
  expect(canCover([1,5,7],2)).toBe(false);
  expect(canCover([1,1,5,7],2)).toBe(true);
  expect(canCover([1,5,7],-1)).toBe(false);
});
