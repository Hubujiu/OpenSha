import {yieldBetweenActions} from "./yield.ts";
import { expect,test } from "nsh/test";
import { actors,laboratory,standardActors } from "../standard/lab.ts";
import { generals } from "../standard/identity.ts";
import { distance,legalActions,turnLimit } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { newMatch,encode,restore } from "../engine/match.ts";
import { automatic } from "../ui/session.ts";
import { choose,end,equip,hero,play,respond,setup,take } from "./position.ts";
import { activate,bench,fixture,hurt,pickCard,pickSeat } from "./lab.ts";

test("training keeps extra fixtures out of the character selector",()=>{
  expect(generals).toHaveLength(25);
  expect(standardActors).toHaveLength(33);
  expect(new Set(standardActors.flatMap(h=>h.skills)).size).toBe(52);
  expect(new Set(actors.map(h=>h.name)).size).toBe(actors.length);
  expect(()=>laboratory(["未知","关羽"])).toThrow();
  expect(()=>laboratory(["李典","李典"])).toThrow();
  expect(()=>laboratory(["华雄","袁术"],{captain:2})).toThrow();
});

for(const [idx,h] of actors.slice(25).entries()){
  test(h.name+" has a reproducible trial and a bound captain slot",async()=>{
    const s=laboratory([h.name,"郭嘉","关羽","吕布"],{captain:0});
    let m=newMatch(s,idx);
    while(m.state.prompt && m.state.revision<60) {
      checkState(m.state);
      m=automatic(m);
    }
    await yieldBetweenActions();
    expect(restore(s,encode(m))).toEqual(m);
    expect(()=>restore(laboratory([h.name,"郭嘉","关羽","吕布"]),encode(m))).toThrow();
  });
}

test("[rende] 仁德 across three separate recipients heals only at the second donation",()=>{
  let g=setup([["杀","闪","桃","酒"]]);
  hero(g,0,"刘备");g.players[0].hp=2;
  for(const seat of [1,2,3]){
    g=choose(pickSeat(choose(activate(g,"仁德")),seat));
    expect(g.players[0].hp).toBe(seat===1?2:3);
    expect(g.players[seat].hand).toHaveLength(1);
  }
  expect(g.events.filter(e=>e.type==="heal")).toHaveLength(1);
  expect(g.events.some(e=>e.type==="reveal")).toBe(false);
});

test("[xinfu_jijie] 机捷 privately takes bottom once, [xinfu_jiyuan] 急援 rewards an ally and never the giver",()=>{
  const g=bench(["伊籍","张飞","马超"]);
  const bottom=g.drawPile[0];
  const choosing=activate(g,"机捷");
  expect(choosing.resolving).toEqual([bottom]);
  expect(perspective(choosing,1).prompt).toMatchObject({title:"选择中",options:[]});
  const keep=pickSeat(choosing,0);
  expect(keep.players[0].hand).toEqual([bottom]);
  expect(keep.prompt?.kind).toBe("play");
  const give=pickSeat(choosing,1);
  expect(give.prompt).toMatchObject({actor:0,title:"急援"});
  expect(give.players[1].hand).toEqual([bottom]);
  const next=choose(give);
  expect(next.players[1].hand).toHaveLength(2);
  expect(next.players[0].hand).toHaveLength(0);
  expect(legalActions(next).some(a=>a.type==="activate" && a.name==="机捷")).toBe(false);
  expect(next.events.some(e=>e.type==="reveal")).toBe(false);
});

test("[xinfu_jiyuan] 急援 may draw a life-saving peach before rescue priority is offered",()=>{
  const g=bench(["关羽","伊籍","张飞"]);
  g.players[2].hp=1;
  g.drawPile.push(take(g,"桃"));
  const offered=fixture(g,hurt(2,0));
  expect(offered.prompt).toMatchObject({actor:1,title:"急援"});
  const n=choose(offered);
  expect(n.prompt).toMatchObject({kind:"rescue",actor:2,target:2});
  expect(respond(n,"桃").players[2].hp).toBe(1);
  expect(choose(offered,1).players[2].life).toBe("dead");
});

test("[xunxun] 恂恂 places exactly two on top, two on bottom and preserves the order of both",()=>{
  const g=bench(["关羽","李典"]);
  const [a,b,c,d]=g.drawPile.slice(-4).reverse();
  const question=end(g);
  expect(question.prompt).toMatchObject({title:"恂恂",actor:1});
  expect(choose(question,1).players[1].hand).toEqual([a,b]);
  let n=choose(question);
  expect(perspective(n,0).prompt).toMatchObject({title:"选择中",options:[]});
  n=choose(n,6); // D to top
  n=choose(n,2); // B to top
  expect(n.prompt?.kind==="pick" && n.prompt.options.every(o=>o.label.startsWith("底"))).toBe(true);
  n=choose(choose(n));
  expect(n.players[1].hand).toEqual([d,b]);
  expect(n.drawPile.slice(0,2)).toEqual([c,a]);
  expect(n.resolving).toHaveLength(0);
});

test("[wangxi] 忘隙 gives a separate choice for each point in either direction and ignores self damage",()=>{
  for(const [source,target] of [[0,1],[1,0]]){
    const g=bench(["关羽","李典"]);
    const q=fixture(g,hurt(target,source,2));
    expect(q.prompt).toMatchObject({actor:1,title:"忘隙"});
    const first=choose(q,1);
    expect(first.prompt).toMatchObject({actor:1,title:"忘隙"});
    const n=choose(first);
    expect(n.players.map(p=>p.hand.length)).toEqual([1,1]);
    expect(n.prompt?.kind).toBe("play");
    expect(fixture(g,hurt(1,1)).prompt?.kind).toBe("play");
  }
});

test("[shenzhi] 神智 uses pre-payment HP, [stdshushen] 淑慎 observes the recipient's current hand after each point",()=>{
  const g=bench(["关羽","甘夫人","马超"],[[],["闪","酒"]]);
  g.players[1].hp=2;
  const costs=g.players[1].hand.slice();
  const ask=end(g);
  expect(ask.prompt).toMatchObject({actor:1,title:"神智"});
  const aid=choose(ask);
  expect(aid.discardPile).toEqual(costs);
  expect(aid.players[1].hp).toBe(3);
  expect(aid.prompt).toMatchObject({actor:1,title:"淑慎"});
  const n=pickSeat(aid,2);
  expect(n.players[2].hand).toHaveLength(2);
  expect(n.players[1].hand).toHaveLength(2);
  const x=bench(["关羽","甘夫人","马超"]);x.players[1].hp=1;
  const y=fixture(x,{kind:"heal",actor:1,amount:9});
  expect(pickSeat(pickSeat(y,2),2).players[2].hand).toHaveLength(3);
  const z=bench(["关羽","甘夫人"],[[],["酒"]]);z.players[1].hp=2;
  expect(choose(end(z)).players[1].hp).toBe(2);
});

test("[stdxiaoguo] 骁果 requires a basic cost then offers equipment from hand and table or damage",()=>{
  const g=bench(["张飞","乐进"],[["仁王盾"],["杀","决斗"]]);
  equip(g,0,"赤兔");
  const q=end(g);
  expect(q.prompt).toMatchObject({title:"骁果",actor:1});
  expect(legalActions(q)).toHaveLength(2);
  const n=choose(q);
  expect(legalActions(n)).toHaveLength(3);
  expect(choose(n,2).players[0].hp).toBe(3);
  expect(pickCard(n,g.players[0].equipment.offensive!).players[0].equipment.offensive).toBe(undefined);
  expect(pickCard(n,g.players[0].hand[0]).players[0].hand).toHaveLength(0);
  expect(choose(q,1).players[0].hp).toBe(4);
});

test("[stdkuangfu] 狂斧 compares HP after damage and triggers only on the first slash hit",()=>{
  const g=bench(["潘凤","张飞"],[["杀","杀"]]);
  equip(g,0,"诸葛连弩");
  const n=play(g,"杀",1);
  expect(n.players[0].hand).toHaveLength(3);
  expect(play(n,"杀",1).players[0].hand).toHaveLength(2);
  const q=bench(["潘凤","华雄"]);
  q.players[0].hand.push(take(q,"杀","♠"));
  expect(play(q,"杀",1).players[0].hp).toBe(3);
  expect(fixture(q,hurt(1,0)).players[0].hp).toBe(4);
});

test("[yaowu] 耀武 checks a red physical cost, lets the attacker choose and precedes lethal damage",()=>{
  const g=bench(["关羽","华雄"]);
  g.players[0].hp=3;g.players[1].hp=1;
  g.players[0].hand.push(take(g,"杀","♥"));
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({actor:0,title:"耀武"});
  expect(q.players[1].hp).toBe(1);
  expect(choose(q,0).players[0].hand).toHaveLength(1);
  expect(choose(q,1).players[0].hp).toBe(4);
  const n=bench(["张飞","华雄"]);
  n.players[0].hand.push(take(n,"杀","♠"));
  expect(play(n,"杀",1).players[0].hand).toHaveLength(0);
});

test("[reyicong] 义从 uses directional distance modifiers and the two-HP threshold",()=>{
  const g=bench(["张飞","马超","公孙瓒","华雄"]);
  expect(distance(g,2,0)).toBe(1);
  expect(distance(g,0,2)).toBe(2);
  g.players[2].hp=2;
  expect(distance(g,0,2)).toBe(3);
  expect(distance(g,2,0)).toBe(1);
  expect(distance(g,3,2)).toBe(2);
});

test("[rewangzun] 妄尊 requires strictly higher HP and reduces only a visible commander's current limit",()=>{
  const g=bench(["张飞","华雄","袁术"],[],1);
  const n=end(g);
  expect(n.players[2].hand).toHaveLength(2);
  expect(turnLimit(n,n.players[1])).toBe(5);
  expect(turnLimit(n,n.players[0])).toBe(4);
  const q=bench(["张飞","华雄","袁术"]);
  expect(end(q).players[2].hand).toHaveLength(1);
  q.players[1].hp=4;
  expect(end(q).players[2].hand).toHaveLength(0);
});

test("[retongji] 同疾 pays a legal discard, cannot target its source, bypass range or redirect twice",()=>{
  const g=bench(["张飞","关羽","袁术","马超"],[["杀"],["酒"]]);
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({actor:1,kind:"pick"});
  const n=choose(q);
  expect(n.players[1].hp).toBe(4);
  expect(n.players[1].hand).toHaveLength(0);
  expect(n.players[2].hp).toBe(3);
  expect(choose(q,1).players[1].hp).toBe(3);
  const remote=bench(["张飞","关羽","马超","袁术"],[["杀"],["酒"]]);
  expect(play(remote,"杀",1).players[1].hp).toBe(3);
  const own=bench(["袁术","关羽","张飞"],[["杀"],["酒"]]);
  expect(play(own,"杀",1).players[1].hp).toBe(3);
});
