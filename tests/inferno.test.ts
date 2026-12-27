import {expect,test} from "nsh/test";
import {activate,bench,pickCard,pickSeat} from "./lab.ts";
import {choose,end,run,take} from "./position.ts";
import {legalActions} from "../engine/rules.ts";
import type {Game} from "../engine/model.ts";

function base(){
  const g=bench(["周瑜·神","张飞","关羽","马超"]);
  g.players[0].hand=["♠","♣","♥","♦"].map(s=>take(g,"杀",s as "♠"|"♣"|"♥"|"♦"));
  return g;
}

test("[yeyan] 业炎 disperses one fire point per distinct target once, at no hand or health cost",()=>{
  const g=base(),q=pickSeat(choose(activate(g,"业炎")),1);
  if(q.prompt?.kind!=="pick")throw Error("missing option");
  expect(q.prompt.options.some(o=>o.target===1)).toBe(false);
  const r=pickSeat(pickSeat(q,2),3);
  expect(r.players.map(p=>p.hp)).toEqual([4,3,3,3]);
  expect(r.players[0].hand).toEqual(g.players[0].hand);
  expect(r.players[0].spent).toEqual(["业炎"]);
  expect(legalActions(r).some(a=>a.type==="activate" && a.name==="业炎")).toBe(false);
  expect(r.events.filter(e=>e.type==="damage" && e.nature==="fire")).toHaveLength(3);
});

test("[yeyan] 业炎 charges four distinct suits before health loss, can split 2+1 or concentrate 2 or 3",()=>{
  const g=base(),extra=take(g,"闪","♥");
  g.players[0].hand.push(extra);
  let q=choose(activate(g,"业炎"),1);
  for(const card of g.players[0].hand.slice(0,4)){
    q=pickCard(q,card);
    if(q.prompt?.kind!=="pick")throw Error("missing prompt");
    if(card===g.players[0].hand[2])expect(q.prompt.options.some(o=>o.card===extra)).toBe(false);
  }
  expect(q.players[0].hand).toEqual(g.players[0].hand);
  const ready=pickSeat(q,1);
  const split=pickSeat(ready,2);
  expect(split.players.map(p=>p.hp)).toEqual([1,2,3,4]);
  expect(split.discardPile).toHaveLength(4);
  expect(split.players[0].hand).toEqual([extra]);
  expect(split.changes[0]).toEqual([{kind:1,amount:3}]);
  if(ready.prompt?.kind!=="pick")throw Error("missing split option");
  const full=choose(ready,ready.prompt.options.findIndex(o=>o.label==="集中三点"));
  expect(full.players.map(p=>p.hp)).toEqual([1,1,4,4]);
  const reduced=choose(ready,ready.prompt.options.findIndex(o=>o.label==="确定 2 点"));
  expect(reduced.players.map(p=>p.hp)).toEqual([1,2,4,4]);
  expect(full.events.findIndex(e=>e.type==="loseHp")).toBeLessThan(full.events.findIndex(e=>e.type==="damage"));
});

test("[yeyan] 业炎 cancelling costs nothing, and committed fire survives a fatal sacrifice",()=>{
  const g=base();
  g.players[0].hp=3;
  const before=activate(g,"业炎");
  const cancel=choose(before,2);
  expect(cancel.players[0].spent).toBe(undefined);
  expect(cancel.players[0].hand).toEqual(g.players[0].hand);
  const offer=g.players[0].hand.reduce((s,id)=>pickCard(s,id),choose(before,1));
  const dead=pickSeat(pickSeat(offer,1),2);
  expect(dead.players[0].life).toBe("dead");
  expect(dead.players.map(p=>p.hp)).toEqual([0,2,3,4]);
  expect(dead.turn.seat).toBe(1);
});

function discardAll(g:Game){
  let q=end(g);
  while(q.prompt?.kind==="discard")q=run(q,a=>a.type==="discard","mandatory discard");
  return q;
}
test("[qinyin] 琴音 needs two compulsory discards and applies recovery or direct loss to all seats, self included",()=>{
  const g=base();
  g.players[0].hp=3;
  expect(discardAll(g).turn.seat).toBe(1);
  g.players[0].hp=2;
  g.players[1].hp=2;
  const q=discardAll(g);
  expect(q.prompt).toMatchObject({title:"琴音",actor:0});
  const mend=choose(q);
  expect(mend.players.map(p=>p.hp)).toEqual([3,3,4,4]);
  const cost=choose(q,1);
  expect(cost.players.map(p=>p.hp)).toEqual([1,1,3,3]);
  expect(cost.events.filter(e=>e.type==="damage")).toHaveLength(0);
  expect(cost.events.filter(e=>e.type==="loseHp")).toHaveLength(4);
});
