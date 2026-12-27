import {expect,test} from "nsh/test";
import {activate,bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {choose,end,equip,pass,run,take} from "./position.ts";
import {legalActions,turnLimit} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {createGame} from "../engine/game.ts";
import {laboratory} from "../standard/lab.ts";

function hands(mine:number){
  const g=bench(["甘宁·神","张飞","关羽"]);
  const ids=(["♠","♥","♣","♦"] as const).map(s=>take(g,"杀",s));
  g.players[0].hand=ids.slice(0,mine);
  g.players[1].hand=ids.slice(mine);
  g.players[1].hand.push(take(g,"闪","♥"));
  return {g,ids};
}

test("[drlt_poxi] 魄袭 inspects privately and requires one hand card per suit, including the zero-to-four branches",()=>{
  for(let mine=0;mine<=4;mine++){
    const {g,ids}=hands(mine);
    const start=pickSeat(activate(g,"魄袭"),1);
    expect(perspective(start,2).prompt).toMatchObject({title:"选择中",options:[]});
    const next=ids.reduce((q,id,k)=>{
      if(k===2){
        if(q.prompt?.kind!=="pick")throw Error("Missing third card");
        expect(q.prompt.options.some(o=>o.card===g.players[1].hand.at(-1))).toBe(false);
        expect(q.players[0].hand).toEqual(g.players[0].hand);
        expect(q.players[1].hand).toEqual(g.players[1].hand);
      }
      return pickCard(q,id);
    },start);
    expect(next.players[0].maxHp).toBe(mine===0?5:6);
    expect(next.players[0].hp).toBe(mine===3?4:3);
    expect(next.players[0].hand).toHaveLength(mine===4?4:0);
    expect(next.players[1].hand).toHaveLength(1);
    expect(next.prompt?.kind).toBe(mine===1?"pick":"play");
    expect(turnLimit(next,next.players[0])).toBe(next.players[0].hp+1-Number(mine===1));
    expect(next.discardPile).toHaveLength(4);
    expect(legalActions(next).some(a=>a.type==="activate" && a.name==="魄袭")).toBe(false);
  }
});

test("[drlt_poxi] 魄袭 may inspect with too few suits, spends its once-per-turn right but discards nothing",()=>{
  const g=bench(["甘宁·神","张飞"],[["杀"],["闪"]]);
  const menu=pickSeat(activate(g,"魄袭"),1);
  if(menu.prompt?.kind!=="pick")throw Error("missing hand");
  expect(menu.prompt.title.includes("闪")).toBe(true);
  const t=choose(menu);
  expect(t.discardPile).toHaveLength(0);
  expect(legalActions(t).some(a=>a.type==="activate" && a.name==="魄袭")).toBe(false);
});

test("[drlt_jieying] 劫营 starts at three of six HP, moves all three benefits, recovers only the remaining hand",()=>{
  const start=createGame(laboratory(["甘宁·神","关羽","马超"]),31);
  expect(start.players[0]).toMatchObject({maxHp:6,hp:3});
  expect(start.players[0].hand).toHaveLength(7);
  const g=bench(["甘宁·神","关羽","马超"],[[],["杀","杀"]]);
  equip(g,1,"青釭剑");
  const grant=pickSeat(end(g),1);
  expect(grant.camp).toEqual({owner:0,holder:1});
  expect(grant.players[1].hand).toHaveLength(5);
  expect(turnLimit(grant,grant.players[0])).toBe(3);
  expect(turnLimit(grant,grant.players[1])).toBe(5);
  let t=grant;
  for(const id of g.players[1].hand){
    t=run(t,a=>a.type==="play" && a.card===id && a.target===2,"camp attack");
  }
  expect(t.turn.attacks).toBe(2);
  const collected=end(t);
  expect(collected.players[0].hand).toEqual(t.players[1].hand);
  expect(collected.players[1].hand).toHaveLength(0);
  expect(collected.players[1].equipment).toEqual(g.players[1].equipment);
  expect(collected.camp).toBe(undefined);
  expect(collected.events.filter(e=>e.type==="take")).toHaveLength(0);
  const renewed=end(collected);
  expect(renewed.camp).toEqual({owner:0,holder:0});
});

test("[drlt_jieying] 劫营 collects on a skipped turn and expires without collection after either seat dies",()=>{
  const g=bench(["甘宁·神","关羽","马超"],[[],["闪"]]);
  g.players[1].faceDown=true;
  const skipped=pickSeat(end(g),1);
  expect(skipped.turn.seat).toBe(2);
  expect(skipped.players[0].hand).toEqual(g.players[1].hand);
  expect(skipped.camp).toBe(undefined);
  g.players[1].faceDown=false;
  const t=pickSeat(end(g),1);
  for(const seat of [0,1]){
    let q=fixture(t,hurt(seat,2,5));
    while(q.prompt?.kind==="rescue")q=pass(q);
    expect(q.players[seat].life).toBe("dead");
    expect(q.camp).toBe(undefined);
    expect(q.players[0].hand).toHaveLength(0);
  }
});
