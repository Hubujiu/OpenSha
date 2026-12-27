import { expect, test } from "nsh/test";
import { activate, bench, pickCard, pickSeat } from "./lab.ts";
import { choose, end, equip, play, respond, run, take } from "./position.ts";
import { distance, legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import type { Game } from "../engine/model.ts";

const available=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate" && a.name===name);
const drop=(g:Game,id:number)=>run(g,a=>a.type==="discard" && a.card===id,"discard");

test("[qingnang] 青囊 trades one hand card for one health and cannot choose an uninjured target",()=>{
  const g=bench(["华佗","关羽","张飞"],[["杀","闪"]]);
  g.players[1].hp=2;
  equip(g,0,"雌雄双股剑");
  const q=activate(g,"青囊");
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.filter(o=>o.card!=null)).toHaveLength(2);
  const target=choose(q);
  if(target.prompt?.kind!=="pick")throw Error();
  expect(target.prompt.options.map(o=>o.target)).toEqual([1,undefined]);
  const x=choose(pickSeat(target,1));
  expect(x.players[1].hp).toBe(3);
  expect(x.discardPile).toEqual([g.players[0].hand[0]]);
  expect(available(x,"青囊")).toBe(false);
});

test("[zhijian] 直谏 fills another seat's open slot and draws once without replacing",()=>{
  const g=bench(["张昭张纮","关羽","张飞"],[["朱雀羽扇","桃"]]);
  equip(g,1,"青龙偃月刀");
  const id=g.players[0].hand[0],top=g.drawPile.at(-1)!;
  const q=activate(g,"直谏");
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.map(x=>x.target)).toEqual([2,undefined]);
  const x=pickSeat(q,2);
  expect(x.players[2].equipment.weapon).toBe(id);
  expect(x.players[1].equipment).toEqual(g.players[1].equipment);
  expect(x.players[0].hand).toEqual([g.players[0].hand[1],top]);
  const blocked=bench(["张昭张纮","关羽"],[["八卦阵"]]);
  equip(blocked,1,"仁王盾");
  expect(available(blocked,"直谏")).toBe(false);
});

test("[guzheng] 固政 claims only this discard phase and the owner keeps exactly the chosen card",()=>{
  const g=bench(["张飞","关羽","张昭张纮"],[["闪","杀","桃","决斗","桃","杀"]]);
  const [a,b]=g.players[0].hand;
  const stale=take(g,"闪");g.discardPile.push(stale);
  const first=drop(end(g),a);
  expect(first.prompt).toMatchObject({kind:"discard",count:1});
  const offers=drop(first,b);
  if(offers.prompt?.kind!=="pick")throw Error();
  expect(offers.prompt.options.map(x=>x.card)).toEqual([a,b,undefined]);
  const x=pickCard(offers,b);
  expect(x.players[0].hand.includes(b)).toBe(true);
  expect(x.players[2].hand).toEqual([a]);
  expect(x.discardPile).toEqual([stale]);
  const declined=choose(offers,2);
  expect(declined.discardPile).toEqual([stale,a,b]);
  expect(declined.players[2].hand.length).toBe(0);
});

test("[qizhi] 奇制 excludes targets, separates hidden losses and restores the victim's hand count",()=>{
  const g=bench(["王基","张飞","关羽"],[["杀","闪"],["桃"],["杀","闪"]]);
  const q=play(g,"杀",1);
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.map(o=>o.target)).toEqual([0,2,undefined]);
  expect(q.prompt.options[1].card).toBe(undefined);
  expect(perspective(q,2).prompt).toMatchObject({options:[]});
  const x=pickSeat(q,2);
  expect(x.players[1].hp).toBe(3);
  expect(x.players[2].hand).toHaveLength(2);
  expect(x.players[2].hand.includes(g.drawPile.at(-1)!)).toBe(true);
  expect(x.turn.flags.filter(f=>f==="奇制")).toHaveLength(1);
});

test("[qizhi] 奇制 is once per group and [jinqu] 进趋 sets a hand-only quota after the draw",()=>{
  const g=bench(["王基","张飞","关羽"],[["万箭齐发","闪"]]);
  equip(g,0,"青釭剑");
  const q=play(g,"万箭齐发");
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.every(o=>o.target==null || o.target===0)).toBe(true);
  const x=pickCard(q,g.players[0].hand[1]);
  expect(x.prompt?.kind).toBe("play");
  const y=choose(end(x));
  expect(y.players[0].hand).toHaveLength(3);
  const z=choose(choose(y));
  expect(z.players[0].hand).toHaveLength(1);
  expect(z.players[0].equipment).toEqual(g.players[0].equipment);
  expect(z.turn.flags.includes("奇制")).toBe(false);
});

test("[jianchu] 鞬出 reads the discarded card family even when hidden, [mashu] 马术 extends targeting",()=>{
  const g=bench(["庞德","关羽","张飞","吕布"],[["杀"],[],["闪"]]);
  equip(g,2,"青龙偃月刀");
  expect(distance(g,0,2)).toBe(1);
  const x=play(g,"杀",2);
  const forced=choose(x,1);
  expect(forced.players[2].hand).toEqual(g.players[2].hand);
  expect(forced.players[2].hp).toBe(3);
  expect(forced.discardPile).toHaveLength(2);
  const gift=choose(x);
  expect(gift.players[2].hand).toEqual(g.players[0].hand);
  expect(gift.resolving).toHaveLength(0);
  expect(gift.discardPile).toEqual(g.players[2].hand);
  const defended=respond(choose(x,2),"闪");
  expect(defended.players[2].hp).toBe(4);
  const hidden=bench(["庞德","张飞"],[["杀"],["青釭剑"]]);
  const y=choose(play(hidden,"杀",1));
  expect(y.players[1].hand).toEqual([]);
  expect(y.discardPile).toHaveLength(2);
});

test("[tiaoxin] 挑衅 checks reverse reach, allows a converted attack, or discards on refusal",()=>{
  const g=bench(["姜维","关羽","吕布","张飞"],[["闪"],["桃"],["闪"]]);
  const q=activate(g,"挑衅");
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.some(o=>o.target===2)).toBe(false);
  const challenge=pickSeat(q,1);
  const attack=choose(challenge);
  expect(attack.prompt).toMatchObject({kind:"evade",actor:0});
  const defended=respond(attack,"闪");
  expect(defended.turn.attacks).toBe(0);
  expect(available(defended,"挑衅")).toBe(false);
  const no=choose(choose(challenge,1));
  expect(no.players[1].hand).toHaveLength(0);
  expect(no.players[0].hp).toBe(4);
  expect(available(no,"挑衅")).toBe(false);
});
