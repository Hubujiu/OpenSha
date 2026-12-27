import {expect,test} from "nsh/test";
import {fixture,hurt} from "./lab.ts";
import {choose,end} from "./position.ts";
import {has,distance,legalActions} from "../engine/rules.ts";
import {createGame} from "../engine/game.ts";
import {perspective} from "../engine/view.ts";
import {certifyTrial} from "../engine/abilities/certify.ts";
import {copySubscriptions} from "../engine/ruleset/copy.ts";
import {basePack} from "../engine/generated.ts";
import type {Game} from "../engine/model.ts";
import {laboratory} from "../standard/lab.ts";

const names=["张飞","左慈","吕布","夏侯惇"];
function open(seed:number) {
  const g=createGame(laboratory(names),seed);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  return g;
}
function select(g:Game,text:string) {
  if(g.prompt?.kind!=="pick")throw Error("Expected a mask menu");
  return choose(g,g.prompt.options.findIndex(o=>o.label===text));
}

test("[huashen] 化身 offers exactly two private, unoccupied sources and never transfers a captain skill",()=>{
  const g=open(20);
  expect(g.prompt).toMatchObject({title:"化身 · 开局",actor:1});
  expect(perspective(g,1).masks).toEqual([{name:"马超",skills:["马术","铁骑"]},{name:"刘备",skills:["仁德"]}]);
  const hidden=perspective(g,0);
  expect(hidden.masks).toBe(undefined);
  expect(hidden.prompt).toMatchObject({options:[]});
  expect(JSON.stringify(hidden.players[1])).not.toContain("马超");
  const q=select(g,"马超 · 马术");
  expect(distance(q,1,3)).toBe(1);
  expect(q.players[1].general).toMatchObject({name:"左慈",faction:"蜀",gender:"男",hp:3});
  expect(q.players[1].maxHp).toBe(3);
  expect(has(q.players[1],"马术")).toBe(true);
  expect(has(q.players[1],"铁骑")).toBe(false);
  expect(perspective(q,3).players[1].mask).toEqual({name:"马超",skill:"马术"});
  const next=select(end(q),"刘备 · 仁德");
  expect(has(next.players[1],"马术")).toBe(false);
  expect(has(next.players[1],"激将")).toBe(false);
  expect(distance(next,1,3)).toBe(2);
  expect(legalActions(next).some(a=>a.type==="activate" && a.name==="仁德")).toBe(true);
});

test("[huashen] 化身 copies a portable decision with a fresh marker then exchanges gender at turn end",()=>{
  const g=select(open(33),"大乔 · 流离");
  expect(g.players[1].general?.gender).toBe("女");
  const start=end(g);
  expect(start.prompt).toMatchObject({title:"化身 · 回合开始"});
  const draw=select(start,"周瑜 · 英姿");
  expect(draw.prompt).toMatchObject({title:"英姿",actor:1});
  const active=choose(draw);
  expect(active.players[1].hand).toHaveLength(3);
  expect(active.ruleMarks).toContainEqual({owner:1,id:206});
  expect(has(active.players[1],"反间")).toBe(false);
  const finish=end(active);
  expect(finish.prompt).toMatchObject({title:"化身 · 回合结束"});
  const out=select(finish,"大乔 · 国色");
  expect(out.players[1].general?.gender).toBe("女");
  expect(has(out.players[1],"英姿")).toBe(false);
  expect(has(out.players[1],"国色")).toBe(true);
  expect(has(out.players[1],"流离")).toBe(false);
  expect(()=>copySubscriptions(basePack.rules,200,{general:{name:"左慈"}},{7:"英姿"})).toThrow();
});

test("[xinsheng] 新生 grants an independent optional draw per actual damage and never repeats a portrait",()=>{
  const g=select(open(0),"孙权 · 制衡");
  g.players[1].shield=1;
  const start=fixture(g,hurt(1,2,3));
  expect(start.prompt).toMatchObject({title:"新生 · 余 2 次"});
  expect(start.masks?.owed).toBe(2);
  const one=choose(start);
  expect(one.masks?.owed).toBe(1);
  expect(one.masks?.cards).toHaveLength(3);
  expect(start.masks?.cards).toHaveLength(2);
  const two=choose(one);
  const collection=perspective(two,1).masks!.map(m=>m.name);
  expect(new Set(collection).size).toBe(4);
  expect(collection.every(n=>!names.includes(n))).toBe(true);
  expect(perspective(two,0).masks).toBe(undefined);
  expect(two.masks?.owed).toBe(0);
  const no=choose(choose(start,1),1);
  expect(no.masks?.cards).toEqual(g.masks?.cards);
  expect(no.masks?.owed).toBe(0);
  expect(fixture(no,{kind:"heal",actor:1,amount:1},{kind:"loseHp",target:1,amount:1}).masks?.owed).toBe(0);
});

test("[huashen] 化身 protects the owner and the face even against forged host records",()=>{
  const g=open(20),a=legalActions(g)[0],q=choose(g);
  certifyTrial(g,q,a);
  const forged={...q,players:q.players.map(p=>p.seat===1?{...p,mask:{name:"刘备",skill:"激将"}}:p)};
  expect(()=>certifyTrial(g,forged,a)).toThrow();
  const mint={...q,masks:{...q.masks!,cards:[...q.masks!.cards,13]}};
  expect(()=>certifyTrial(g,mint,a)).toThrow();
});

test("[huashen] 化身 is cleared on loss of the base loadout",()=>{
  const g=createGame(laboratory(["张飞","左慈","蔡文姬","夏侯惇"]),33);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  const active=choose(g);
  expect(active.players[1].mask).toBeDefined();
  const q=fixture(active,hurt(2,1,3));
  expect(q.players[1].mask).toBe(undefined);
  expect(q.players[1].general).toEqual(g.scenario.seats[1].general);
  expect(perspective(q,1).masks).toBe(undefined);
  expect(has(q.players[1],"化身")).toBe(false);
});
