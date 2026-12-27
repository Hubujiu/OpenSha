import {expect,test} from "nsh/test";
import {activate,bench,fixture,hurt,pickSeat} from "./lab.ts";
import {can,choose,end,play,respond} from "./position.ts";
import {perspective} from "../engine/view.ts";

test("[nzry_jianxiang] 荐降 includes every tie for least hand size after card payment, once per target",()=>{
  const g=bench(["张飞","蒯良蒯越","吕布","关羽"],[["杀"],["闪"],[],["酒"]]);
  const q=play(g,"杀",1);
  if(q.prompt?.kind!=="pick")throw Error("recommend");
  expect(q.prompt.title).toBe("荐降");
  expect(q.prompt.options.map(o=>o.target)).toEqual([0,2,undefined]);
  const r=respond(pickSeat(q,2),"闪");
  expect(r.players[2].hand).toHaveLength(1);
  expect(r.events.filter(e=>e.type==="skill" && e.name==="荐降")).toHaveLength(1);
});

test("[nzry_shenshi] 审时 pays to a maximum hand, rewards actual death and waits for a successful rescue",()=>{
  const g=bench(["蒯良蒯越","张飞","吕布"],[["杀"],["闪"],[]]);
  g.players[1].hp=1;
  const q=activate(g,"审时");
  if(q.prompt?.kind!=="pick")throw Error("gift");
  expect(q.prompt.options.map(o=>o.target)).toEqual([1,undefined]);
  const a=choose(q);
  expect(a.players[1].life).toBe("dead");
  expect(a.players[0].yin).toBe(true);
  expect(a.prompt).toMatchObject({title:"审时 · 补至四张"});
  expect(pickSeat(a,0).players[0].hand).toHaveLength(4);
  const w=bench(["蒯良蒯越","张飞","吕布"],[["桃"],["杀"]]);
  w.players[1].hp=1;
  const r=respond(choose(activate(w,"审时")),"桃");
  expect(r.players[1].life).toBe("alive");
  expect(r.prompt?.kind).toBe("play");
  expect(r.players[0].hand).toHaveLength(0);
});

test("[nzry_shenshi] 审时 keeps the inspection and gift private and recognizes the card after it becomes equipment",()=>{
  const g=bench(["张飞","蒯良蒯越","吕布"],[["火攻"],["青釭剑"],[]]);
  g.players[1].yin=true;
  const q=choose(fixture(g,hurt(1,0)));
  const self=perspective(q,1),other=perspective(q,2);
  if(self.prompt?.kind!=="pick")throw Error("inspection");
  expect(self.prompt.title.includes("火攻")).toBe(true);
  expect(other.prompt).toEqual({kind:"pick",title:"选择中",actor:1,options:[]});
  expect(JSON.stringify(other.events).includes("火攻")).toBe(false);
  const t=choose(q);
  expect(t.players[1].yin).toBe(false);
  expect(can(t,"青釭剑")).toBe(true);
  const outsider=perspective(t,2);
  expect(JSON.stringify(outsider.turn).includes("核验")).toBe(false);
  expect(JSON.stringify(outsider.players).includes("青釭剑")).toBe(false);
  const equip=play(t,"青釭剑");
  expect(equip.players[0].equipment.weapon).toBe(g.players[1].hand[0]);
  expect(end(equip).players[1].hand).toHaveLength(6);
});

test("[nzry_shenshi] 审时 distinguishes two physical copies with the same name",()=>{
  const g=bench(["张飞","蒯良蒯越","吕布"],[["杀"],["杀"],[]]);
  g.players[1].yin=true;
  const q=choose(choose(fixture(g,hurt(1,0))));
  expect(q.players[0].hand).toHaveLength(2);
  const keep=play(q,"杀",2);
  expect(end(keep).players[1].hand).toHaveLength(6);
  q.players[0].hand.reverse();
  const spend=play(q,"杀",2);
  expect(end(spend).players[1].hand).toHaveLength(2);
});
