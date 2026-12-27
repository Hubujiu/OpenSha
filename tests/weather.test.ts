import {expect,test} from "nsh/test";
import {createGame} from "../engine/game.ts";
import type {DamageEffect,Game} from "../engine/model.ts";
import {checkState} from "../engine/invariants.ts";
import {perspective} from "../engine/view.ts";
import {rule} from "../engine/vm.ts";
import {laboratory} from "../standard/lab.ts";
import {choose,end,pass,run} from "./position.ts";
import {fixture,hurt,pickCard,pickSeat} from "./lab.ts";

const start=()=>createGame(laboratory(["诸葛亮·神","张飞","关羽","马超"]),17);
function last(g:Game){
  if(g.prompt?.kind!=="pick")throw Error("missing choice");
  return choose(g,g.prompt.options.length-1);
}
function finishTurn(g:Game){
  let q=end(g);
  while(q.prompt?.kind==="discard")q=run(q,a=>a.type==="discard","discard");
  return q;
}
const fire=(target:number,nature:"fire"|"thunder"="fire"):DamageEffect=>
  ({kind:"damage",source:1,target,nature,damage:1,spread:true});

test("[qixing] 七星 and 明任 wait for the mandatory opening 化身 declaration (seed 165)",()=>{
  const g=createGame(laboratory(["左慈","司马懿","陆抗","诸葛亮·神","孙亮","卢植"]),165);
  expect(g.prompt?.actor).toBe(0);
  const a=choose(g);
  expect(a.players[0].mask?.skill).toBeTruthy();
  expect(a.prompt).toMatchObject({actor:3,title:"七星 · 选手牌"});
  const b=last(a);
  expect(b.prompt).toMatchObject({actor:5,title:"明任 · 选择任"});
  expect(choose(b).turn.number).toBe(1);
});

test("[qixing] 七星 deals seven private stars and allows a disjoint exchange before turn one and after drawing",()=>{
  const g=start(),p=g.players[0];
  const [x,y,z]=p.fields!;
  expect(p.fields).toHaveLength(7);
  expect(g.turn.number).toBe(0);
  expect(p.hand).toHaveLength(4);
  expect(perspective(g,1).players[0].fieldCount).toBe(7);
  expect(perspective(g,1).players[0].fields).toBe(undefined);
  expect(perspective(g,0).players[0].fields).toEqual(p.fields);
  const a=pickCard(g,p.hand[0]);
  expect(a.prompt).toMatchObject({title:"七星 · 选星"});
  expect(perspective(a,1).prompt).toMatchObject({options:[],title:"选择中"});
  const b=pickCard(pickCard(a,x),p.hand[1]);
  if(b.prompt?.kind!=="pick")throw Error("missing exchange");
  expect(b.prompt.options.some(o=>o.card===x)).toBe(false);
  const c=pickCard(b,y);
  expect(c.players[0].fields).toEqual(p.fields);
  const d=last(c);
  expect(d.players[0].fields).toEqual([...p.fields!.slice(2),...p.hand.slice(0,2)]);
  expect(d.players[0].hand).toHaveLength(6);
  expect(d.turn.number).toBe(1);
  expect(d.events.some(e=>e.type==="reveal")).toBe(false);
  expect(d.prompt).toMatchObject({title:"七星 · 选手牌"});
  const e=last(pickCard(pickCard(d,x),z));
  expect(e.players[0].fields).toHaveLength(7);
  expect(e.players[0].hand).toContain(z);
  expect(e.players[0].hand.includes(x)).toBe(false);
  expect(e.prompt?.kind).toBe("play");
  expect(perspective(e,1).events.some(t=>"card" in t && t.card===x)).toBe(false);
  checkState(e);
});

test("[kuangfeng] 狂风 amplifies only fire, consumes a chosen star and expires before a skipped turn",()=>{
  const g=finishTurn(last(last(start()))),card=g.players[0].fields![4];
  const q=pickSeat(pickCard(g,card),2);
  const r=last(q);
  expect(r.players[0].fields).toHaveLength(6);
  expect(r.discardPile).toContain(card);
  expect(r.sky).toEqual({owner:0,wind:2,fog:[]});
  const s=fixture(r,fire(2),fire(3),hurt(1,2));
  expect(s.players.map(p=>p.hp)).toEqual([3,3,2,3]);
  s.players[0].faceDown=true;
  const reset=finishTurn(finishTurn(finishTurn(s)));
  expect(reset.turn.seat).toBe(1);
  expect(reset.sky).toBe(undefined);
  expect(fixture(reset,fire(2)).players[2].hp).toBe(1);
});

test("[dawu] 大雾 reserves distinct cards before asking for distinct targets and leaves lightning intact",()=>{
  const g=finishTurn(last(last(start())));
  const [x,y,z]=g.players[0].fields!;
  const wind=pickSeat(pickCard(g,x),2);
  const pair=pickCard(pickCard(wind,y),z);
  expect(pair.players[0].fields).toHaveLength(6);
  const picked=pickSeat(last(pair),2);
  if(picked.prompt?.kind!=="pick")throw Error("missing target");
  expect(picked.prompt.options.some(o=>o.target===2)).toBe(false);
  expect(picked.players[0].fields).toHaveLength(6);
  const set=pickSeat(picked,3);
  expect(set.players[0].fields).toHaveLength(4);
  expect(set.sky).toEqual({owner:0,wind:2,fog:[2,3]});
  set.players[2].shield=1;
  const hits=fixture(set,fire(2),hurt(3,1),fire(3,"thunder"),fire(1));
  expect(hits.players[2].shield).toBe(1);
  expect(hits.players.map(p=>p.hp)).toEqual([3,3,4,3]);
  expect(hits.players[3].shield).toBe(0);
  let gone=fixture(hits,{kind:"loseHp",target:0,amount:3});
  while(gone.prompt?.kind==="rescue")gone=pass(gone);
  expect(gone.players[0].life).toBe("dead");
  expect(gone.sky).toBe(undefined);
});

test("[dawu] 大雾 and 狂风 use the checked expression for all combinations, including no damage",()=>{
  for(const n of [0,1,2,255])for(const kind of [0,1,2])for(const wind of [0,1])for(const fog of [0,1]){
    expect(rule("weather",n,kind,wind,fog)).toBe(!n?0:kind===2?n:fog?0:n+(kind===1?wind:0));
  }
});
