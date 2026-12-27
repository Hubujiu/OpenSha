import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { compareMenu } from "../engine/abilities/msgs-3664.ts";
import { answer,cues,prevents,qian,recordLoss,shixia,startQian,turnClosed,zhenfu } from "../engine/abilities/msgs-12848.ts";
import { bench,fixture } from "./lab.ts";
import { equip } from "./position.ts";

function setup(a:number,b:number){
  const g=bench(["张飞","赵云","关羽"]),s=startQian(0);
  for(const [seat,rank] of [[0,a],[1,b]]){
    const index=g.drawPile.findIndex(c=>g.scenario.cards[c].rank===rank);
    g.players[seat].hand.push(g.drawPile.splice(index,1)[0]);
  }
  return {g,s};
}
const end=(g:Game):Game=>({...g,turn:{...g.turn,phase:"end"}});

test("12848/12853: no cost on cancellation, sealed comparison, identity owner only until rival turn closes",()=>{
  const {g,s}=setup(11,5);
  expect(shixia(g,s,qian.shixia,g.revision,null)).toBe(undefined);
  expect(shixia(g,s,qian.zhenfu,g.revision,1)).toBe(undefined);
  expect(shixia(g,s,qian.shixia,g.revision,1)).toEqual(cues.compare);
  const before=JSON.stringify(g);
  answer(g,s,g.revision,0,g.players[0].hand[0]);
  expect(JSON.stringify(g)).toBe(before);
  expect(compareMenu(g,s,2)).toEqual([]);
  const copy=JSON.parse(JSON.stringify(s));
  expect(answer(g,copy,g.revision,1,g.players[1].hand[0])).toEqual([]);
  expect(prevents(copy,1,0,2)).toBe(true);
  expect(prevents(copy,1,2,2)).toBe(false);
  expect(prevents(copy,null,0,1)).toBe(false);
  expect(prevents(copy,2,0,1)).toBe(false);
  turnClosed(g,copy);
  expect(prevents(copy,1,0,1)).toBe(true);
  g.turn.seat=1;
  g.turn.number++;
  turnClosed(g,copy);
  expect(prevents(copy,1,0,1)).toBe(false);
});

test("12848/12853: loss and tie discard after comparison, actual discard enables shield, decline closes",()=>{
  for(const rank of [3,8]){
    const {g,s}=setup(rank,8);
    equip(g,0,"青釭剑");
    const card=g.players[0].equipment.weapon!;
    shixia(g,s,qian.shixia,g.revision,1);
    answer(g,s,g.revision,0,g.players[0].hand[0]);
    const steps=answer(g,s,g.revision,1,g.players[1].hand[0])!;
    expect(steps).toEqual([{kind:"discard",actor:0,card}]);
    expect(zhenfu(end(g),s,qian.zhenfu,g.revision,1)).toBe(undefined);
    const t=fixture(g,...steps);
    const discard=t.events.find(e=>e.type==="discard" && e.card===card)!;
    recordLoss(t,s,discard);
    expect(zhenfu(t,s,qian.zhenfu,t.revision,1)).toBe(undefined);
    expect(zhenfu(end(t),s,qian.zhenfu,t.revision,0)).toBe(undefined);
    const declined=JSON.parse(JSON.stringify(s));
    expect(zhenfu(end(t),declined,qian.zhenfu,t.revision,null)).toBe(undefined);
    expect(zhenfu(end(t),declined,qian.zhenfu,t.revision,1)).toBe(undefined);
    expect(zhenfu(end(t),s,qian.zhenfu,t.revision,2)).toEqual({address:cues.shield,target:2,amount:1});
  }
});

test("12848/12854: a stolen card is not a discard, a forced discard is eligible",()=>{
  const {g,s}=setup(3,7);
  const take={type:"take",turn:g.turn.number,seq:1,actor:1,target:0,card:g.players[0].hand[0]} as const;
  recordLoss(g,s,{...take,obtain:true});
  expect(zhenfu(end(g),s,qian.zhenfu,g.revision,1)).toBe(undefined);
  recordLoss(g,s,{...take,obtain:false});
  expect(zhenfu(end(g),s,qian.zhenfu,g.revision,1)?.amount).toBe(1);
});
