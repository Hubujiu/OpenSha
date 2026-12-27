import {expect,test} from "nsh/test";
import {bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {can,choose,end,equip,play,respond,take} from "./position.ts";
import {distance,has,item,legalActions} from "../engine/rules.ts";
import {agenda,snapshot} from "../engine/ruleset/core.ts";
import {perspective} from "../engine/view.ts";
import type {Game} from "../engine/model.ts";

const decline=(g:Game)=>{
  if(g.prompt?.kind!=="pick")throw Error("No options");
  return choose(g,g.prompt.options.length-1);
};

test("[xinshensu] 神速 skips two phases, pays exactly one item and flips for three separate virtual attacks",()=>{
  const g=bench(["张飞","夏侯渊","吕布","赵云"],[[],["八卦阵"]]);
  const cost=g.players[1].hand[0],n=g.drawPile.length;
  expect(distance(g,1,3)).toBe(2);
  const a=pickSeat(end(g),3);
  expect(a.players[3].hp).toBe(3);
  expect(a.turn.skipped).toEqual(["judge","draw"]);
  expect(a.turn.attacks).toBe(0);
  expect(a.drawPile).toHaveLength(n);
  expect(a.discardPile).toHaveLength(0);
  const b=pickCard(a,cost);
  expect(b.discardPile).toEqual([cost]);
  expect(b.turn.skipped).toEqual(["judge","draw","play"]);
  const c=pickSeat(b,3);
  expect(c.players[1].faceDown).toBe(true);
  expect(c.players[3].hp).toBe(2);
  expect(c.turn.seat).toBe(2);
  expect(c.events.filter(e=>e.type==="skip" && e.actor===1)).toHaveLength(4);
  expect(c.resolving).toHaveLength(0);
});

test("[xinshensu] 神速 can be declined and a long-range attack accepts a normal response",()=>{
  const g=bench(["张飞","夏侯渊","吕布","赵云"],[[],[],[],["闪"]]);
  const q=end(g),normal=decline(q);
  expect(normal.players[1].hand).toHaveLength(2);
  const after=respond(pickSeat(q,3),"闪");
  expect(after.players[3].hp).toBe(4);
  expect(after.players[3].hand).toHaveLength(0);
  expect(after.resolving).toHaveLength(0);
});

test("[shuangxiong] 双雄 uses the final judgement color after a replacement and expires on the next turn",()=>{
  const g=bench(["张飞","颜良文丑","司马懿"]);
  const p=g.players[1],red=take(g,"桃","♥"),black=take(g,"杀","♠"),swap=take(g,"闪","♦");
  p.hand=[red,black];g.players[2].hand=[swap];
  const first=take(g,"杀","♠");g.drawPile.push(first);
  const q=end(g);
  expect(decline(q).players[1].hand).toHaveLength(4);
  const r=pickCard(choose(q),swap);
  expect(r.discardPile).toContain(first);
  expect(r.players[1].hand).toEqual([red,black,swap]);
  const duels=legalActions(r).filter(a=>a.type==="play"&&a.as==="决斗");
  expect(duels.map(a=>a.type==="play"&&a.card)).toEqual([black,black]);
  const done=end(play(r,"决斗",0));
  expect(done.players[0].hp).toBe(3);
  expect(done.turn.flags.includes("双雄红")).toBe(false);
});

test("[qiaobian] 巧变 pays a hand card before taking up to two distinct opponents' cards",()=>{
  const g=bench(["张飞","张郃","吕布"],[["闪","闪"],["杀"],["桃"]]);
  const [cost]=g.players[1].hand;
  const after=pickCard(decline(end(g)),cost);
  expect(after.discardPile).toEqual([cost]);
  const first=pickSeat(after,0);
  if(first.prompt?.kind!=="pick")throw Error("Expected second theft");
  expect(first.prompt.options.some(o=>o.target===0)).toBe(false);
  expect(perspective(first,0).prompt).toMatchObject({options:[]});
  const next=pickSeat(first,2);
  expect(next.players.map(p=>p.hand.length)).toEqual([1,2,0]);
  expect(next.turn.skipped).toEqual(["draw"]);
  expect(next.prompt).toMatchObject({title:"巧变 · 跳过出牌"});
  expect(decline(first).players[1].hand).toHaveLength(1);
});

test("[qiaobian] 巧变 carries hidden cargo with its intact treasure without revealing face-down cards",()=>{
  const g=bench(["张飞","张郃","吕布","赵云"],[[],["闪"]]);
  const cost=g.players[1].hand[0];
  equip(g,0,"木牛流马");g.players[0].storage=[take(g,"桃"),take(g,"杀")];
  const treasure=g.players[0].equipment.treasure!,cargo=g.players[0].storage;
  const move=pickCard(decline(decline(end(g))),cost);
  expect(move.prompt).toMatchObject({title:"巧变 · 移动场上的牌"});
  const done=pickSeat(move,2);
  expect(done.players[2].equipment.treasure).toBe(treasure);
  expect(done.players[2].storage).toEqual(cargo);
  expect(done.players[0].storage).toEqual([]);
  expect(perspective(done,1).storage).toEqual([]);
  expect(perspective(done,2).storage).toEqual(cargo);
  expect(done.discardPile).toEqual([cost]);
});

test("[qiaobian] 巧变 preserves delayed-trick provenance and cannot place a duplicate or cross 谦逊",()=>{
  const g=bench(["张飞","张郃","吕布","赵云","陆逊"],[[],["闪"]]);
  const card=take(g,"乐不思蜀"),cost=g.players[1].hand[0];
  g.players[0].delays.push({card,source:3});
  g.players[2].delays.push({card:take(g,"乐不思蜀"),source:0});
  const q=pickCard(decline(decline(end(g))),cost);
  if(q.prompt?.kind!=="pick")throw Error();
  const options=q.prompt.options;
  expect(options.filter(o=>o.card===card).map(o=>o.target)).toEqual([1,3]);
  const done=choose(q,options.findIndex(o=>o.card===card && o.target===3));
  expect(done.players[3].delays).toEqual([{card,source:3}]);
  expect(done.players[0].delays).toEqual([]);
});

test("[beige] 悲歌 follows actual slash damage and each suit affects the correct seat",()=>{
  for(const suit of ["♠","♥","♣","♦"] as const){
    const g=bench(["张飞","吕布","蔡文姬"],[["杀","杀","酒"],[],["闪"]]);
    const top=take(g,suit==="♥"?"桃":suit==="♦"?"闪":"杀",suit);
    g.drawPile.push(top);
    let r=choose(play(g,"杀",1));
    if(suit==="♣")r=choose(choose(r));
    expect(r.players[2].hand).toHaveLength(0);
    expect(r.players[1].hp).toBe(suit==="♥"?4:3);
    expect(r.players[1].hand).toHaveLength(suit==="♦"?2:0);
    expect(r.players[0].faceDown).toBe(suit==="♠");
    expect(r.players[0].hand).toHaveLength(suit==="♣"?0:2);
    expect(r.discardPile).toContain(top);
  }
  const h=bench(["张飞","吕布","蔡文姬"],[[],[],["闪"]]);
  expect(fixture(h,hurt(1,0)).prompt?.kind).toBe("play");
});

test("[duanchang] 断肠 removes all current character powers but leaves equipment, identity and history intact",()=>{
  const g=bench(["张飞","蔡文姬","吕布"],[["杀","杀"]]);
  g.players[1].hp=1;equip(g,0,"青釭剑");
  const r=play(g,"杀",1);
  expect(r.players[1].life).toBe("dead");
  expect(r.players[0].silenced).toBe(true);
  expect(r.players[0].general?.name).toBe("张飞");
  expect(item(r,r.players[0],"weapon")).toBe("青釭剑");
  expect(has(r.players[0],"咆哮")).toBe(false);
  expect(can(r,"杀",2)).toBe(false);
  const other=bench(["张飞","蔡文姬","周瑜"]);
  const lost=fixture(other,hurt(1,2,3));
  expect(agenda(lost.rules.rules,snapshot(lost),{point:"draw",actor:2,target:null,name:"",family:"",amount:0,card:null})).toEqual([]);
  const noSource=fixture(g,hurt(1,null));
  expect(has(noSource.players[0],"咆哮")).toBe(true);
});
