import { expect,test } from "nsh/test";
import { activate,bench,fixture,hurt,pickCard,pickSeat } from "./lab.ts";
import { choose,end,equip,pass,play,respond,run,take } from "./position.ts";
import type { Game } from "../engine/model.ts";
import { has,item,legalActions } from "../engine/rules.ts";
import { publicSkills } from "../engine/abilities/loadout.ts";
import { perspective } from "../engine/view.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { encode,newMatch,restore,submit,trySubmit } from "../engine/match.ts";
import { laboratory } from "../standard/lab.ts";

const lord="吕布·神";
const ready=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate" && a.name===name);

test("[baonu] 狂暴 starts at two and counts settled damage on both sides, never shields or direct losses",()=>{
  const g=bench([lord,"张飞","关羽"]);
  expect(g.players[0]).toMatchObject({hp:5,maxHp:5,rage:2});
  g.players[1].shield=1;
  equip(g,1,"白银狮子");
  const q=fixture(g,hurt(1,0),hurt(1,0,3),hurt(0,null,2),hurt(2,1),{kind:"loseHp",target:0,amount:1});
  expect(q.players.map(p=>p.hp)).toEqual([2,3,3]);
  expect(q.players[0].rage).toBe(5);
  expect(ready(q,"神愤")).toBe(false);
  const t=fixture(q,hurt(0,0));
  expect(t.players[0].rage).toBe(7);
  expect(ready(t,"神愤")).toBe(true);
});

test("[baonu] 狂暴 waits for rescue and expires with the owner, including an unfinished 无前",()=>{
  const g=bench([lord,"张飞","关羽"],[["桃"]]);
  const q=pickSeat(activate(g,"无前"),1);
  const dying=fixture(q,hurt(0,1,5));
  expect(dying.prompt?.kind).toBe("rescue");
  expect(dying.players[0].rage).toBe(0);
  const saved=respond(dying,"桃");
  expect(saved.players[0]).toMatchObject({hp:1,rage:5,breaches:[1]});
  const dead=pass(dying);
  expect(dead.players[0].life).toBe("dead");
  expect(dead.players[0].rage).toBe(undefined);
  expect(dead.players[0].breaches).toBe(undefined);
  expect(has(dead.players[0],"无双")).toBe(false);
});

test("[baonu] 狂暴 credits a 银月枪 hit while the wielder's own rescue is still pending",()=>{
  const g=bench(["张飞",lord,"关羽"],[["杀"]]);
  equip(g,1,"银月枪");
  g.players[1].hand.push(take(g,"酒","♠",9));
  g.players[1].hp=1;
  const dying=play(g,"杀",1),held=respond(dying,"酒");
  expect(held.players[1]).toMatchObject({life:"dying",hp:0,rage:2});
  expect(held.prompt).toMatchObject({title:"银月枪 · 选择目标"});
  const saved=pickSeat(held,0);
  expect(saved.settledHits).toEqual([{source:1,target:0,amount:1},{source:0,target:1,amount:1}]);
  expect(saved.players[1]).toMatchObject({life:"alive",hp:1,rage:4});
  expect(choose(held,2).players[1]).toMatchObject({life:"alive",hp:1,rage:3});
});

test("[wumou] 无谋 charges once before all targets and allows a deliberate life payment",()=>{
  const g=bench([lord,"张飞","关羽"],[["铁索连环"]]);
  const q=play(g,"铁索连环",1,2);
  expect(q.prompt).toMatchObject({kind:"pick",title:"无谋",actor:0});
  expect(q.players.some(p=>p.linked)).toBe(false);
  expect(perspective(q,1).prompt).toMatchObject({title:"选择中",options:[]});
  expect(legalActions(q)).toHaveLength(2);
  const paid=choose(q);
  expect(paid.players.map(t=>t.linked)).toEqual([false,true,true]);
  expect(paid.players[0]).toMatchObject({rage:1,hp:5});
  expect(paid.events.filter(e=>e.type==="skill" && e.name==="无谋")).toHaveLength(1);
  expect(choose(q,1).players[0]).toMatchObject({rage:2,hp:4});
});

test("[wumou] 无谋 taxes a counter outside the turn, including a counter that is itself cancelled",()=>{
  const g=bench(["关羽",lord,"张飞"],[["无中生有"],["无懈可击"],["无懈可击"]]);
  const q=respond(play(g,"无中生有"),"无懈可击");
  expect(q.prompt).toMatchObject({actor:1,title:"无谋"});
  expect(q.resolving).toHaveLength(2);
  const t=respond(choose(q),"无懈可击");
  expect(t.players[0].hand).toHaveLength(2);
  expect(t.players[1]).toMatchObject({rage:1,hp:5});
  expect(t.resolving).toHaveLength(0);
});

test("[wumou] 无谋 with no marks can cause dying before a draw and a successful rescue resumes the same use",()=>{
  const g=bench([lord,"张飞","关羽"],[["无中生有"],["桃"]]);
  g.players[0].hp=1;
  const empty=pickSeat(activate(g,"无前"),1);
  expect(chooseBotAction(perspective(empty,0)).type).toBe("end");
  const q=play(empty,"无中生有");
  expect(q.prompt).toMatchObject({kind:"rescue",actor:1,target:0});
  expect(q.players[0].hand).toHaveLength(0);
  expect(q.resolving).toEqual(g.players[0].hand);
  const saved=respond(q,"桃");
  expect(saved.players[0]).toMatchObject({hp:1,rage:0,breaches:[1]});
  expect(saved.players[0].hand).toHaveLength(2);
  const dead=pass(q);
  expect(dead.players[0]).toMatchObject({life:"dead",hand:[]});
  expect(dead.resolving).toHaveLength(0);
});

test("[wumou] 无谋 skips delayed tricks, recasts and virtual attacks but loses HP with no mark",()=>{
  const g=bench([lord,"张飞"],[["乐不思蜀","铁索连环","过河拆桥","决斗","无中生有"]]);
  equip(g,0,"丈八蛇矛");
  let t=play(g,"乐不思蜀",1);
  t=run(t,a=>a.type==="recast","recast");
  const pair=t.players[0].hand.slice(0,2);
  t=run(t,a=>a.type==="play" && a.as==="杀" && a.materials?.[0]===pair[0] && a.materials[1]===pair[1],"pair attack");
  expect(t.players[0]).toMatchObject({hp:5,rage:3});
  expect(t.events.some(e=>e.type==="skill" && e.name==="无谋")).toBe(false);
  const empty=pickSeat(activate(g,"无前"),1);
  expect(play(empty,"无中生有").players[0]).toMatchObject({hp:4,rage:0});
});

test("[ol_wuqian] 无前 cancels for free and admits each other seat only once before the next turn",()=>{
  const g=bench([lord,"张飞","关羽"]);
  g.players[0].rage=6;
  const q=activate(g,"无前");
  const declined=choose(q,2);
  expect(declined.players[0].rage).toBe(6);
  expect(ready(declined,"无前")).toBe(true);
  const first=pickSeat(q,1);
  expect(first.players[0]).toMatchObject({rage:4,breaches:[1]});
  expect(has(first.players[0],"无双")).toBe(true);
  expect(publicSkills(first.players[0])).toContain("无双");
  const next=activate(first,"无前");
  if(next.prompt?.kind!=="pick")throw Error("Expected target menu");
  expect(next.prompt.options.map(o=>o.target)).toEqual([2,undefined]);
  const both=pickSeat(next,2);
  expect(both.players[0]).toMatchObject({rage:2,breaches:[1,2]});
  expect(ready(both,"无前")).toBe(false);
  const later=end(both);
  expect(later.players[0].breaches).toBe(undefined);
  expect(has(later.players[0],"无双")).toBe(false);
  expect(publicSkills(later.players[0]).includes("无双")).toBe(false);
});

test("[ol_wuqian] 无前 doubles slash and duel responses globally but suppresses armor only on chosen seats",()=>{
  const g=bench([lord,"张飞","关羽"],[["杀","决斗"],["闪","闪"],["杀","杀"]]);
  equip(g,1,"八卦阵");
  equip(g,2,"藤甲");
  const active=pickSeat(activate(g,"无前"),1);
  expect(ready(active,"无前")).toBe(false);
  expect(item(active,active.players[1],"armor")).toBe(undefined);
  expect(item(active,active.players[2],"armor")).toBe("藤甲");
  const one=respond(play(active,"杀",1),"闪");
  expect(one.prompt).toMatchObject({kind:"evade",actor:1});
  expect(pass(one).players[1].hp).toBe(3);
  expect(respond(one,"闪").players[1].hp).toBe(4);
  const duel=play(active,"决斗",2);
  expect(duel.prompt).toMatchObject({kind:"duel",needed:2,actor:2});
  expect(pass(respond(duel,"杀")).players[2].hp).toBe(3);
  const next=end(active);
  expect(item(next,next.players[1],"armor")).toBe("八卦阵");
});

test("[ol_wuqian] 无前 suppresses damage and departure armor effects without removing equipment",()=>{
  const g=bench([lord,"张飞","关羽"]);
  equip(g,1,"白银狮子");
  const id=g.players[1].equipment.armor!;
  const q=pickSeat(activate(g,"无前"),1);
  const hit=fixture(q,hurt(1,2,2));
  expect(hit.players[1].hp).toBe(2);
  expect(hit.players[1].equipment.armor).toBe(id);
  const removed=fixture(hit,{kind:"discard",actor:1,card:id});
  expect(removed.players[1].hp).toBe(2);
  expect(removed.discardPile).toContain(id);
});

test("[ol_shenfen] 神愤 is optional, pays six once, then resolves damage, equipment, private hands and a flip",()=>{
  const g=bench([lord,"张飞","关羽"],[["闪"],["杀","闪","杀","酒","桃"],["杀","杀"]]);
  equip(g,1,"木牛流马");
  equip(g,2,"白银狮子");
  g.players[1].storage.push(take(g,"桃"));
  g.players[0].rage=12;
  const q=activate(g,"神愤");
  const declined=choose(q,1);
  expect(declined.players[0].rage).toBe(12);
  expect(ready(declined,"神愤")).toBe(true);
  const t=choose(q);
  expect(t.prompt).toMatchObject({kind:"pick",actor:1,title:"神愤 · 0/4"});
  expect(t.players.map(p=>p.hp)).toEqual([5,3,4]);
  expect(t.players[0]).toMatchObject({rage:8,faceDown:false});
  expect(t.players.map(p=>p.equipment)).toEqual([{},{},{}]);
  expect(t.discardPile).toHaveLength(3);
  expect(t.discardPile).toContain(g.players[1].storage[0]);
  const events=t.events.filter(e=>e.type==="damage" || e.type==="discard" || e.type==="heal");
  expect(events.map(e=>e.type)).toEqual(["damage","damage","discard","discard","heal"]);
  expect(events.map(e=>"actor" in e?e.actor:null)).toEqual([1,2,1,2,2]);
  const hand=t.players[1].hand;
  let u=t;
  for(const id of hand.slice(0,4)){
    expect(perspective(u,0).prompt).toMatchObject({title:"选择中",options:[]});
    expect(perspective(u,2).actions).toHaveLength(0);
    expect(u.players[1].hand).toEqual(hand);
    expect(u.players[2].hand).toHaveLength(2);
    u=pickCard(u,id);
  }
  expect(u.players.map(t=>t.hand.length)).toEqual([1,1,0]);
  expect(u.players[1].hand).toEqual([hand[4]]);
  expect(u.players[0].faceDown).toBe(true);
  expect(u.discardPile).toHaveLength(9);
  expect(ready(u,"神愤")).toBe(false);
  expect(ready(u,"无前")).toBe(true);
});

test("[ol_shenfen] 神愤 pauses through a rescue before stripping gear and clears rage on 断肠",()=>{
  const g=bench([lord,"蔡文姬","张飞"],[[],["桃"],["杀"]]);
  g.players[0].rage=8;
  g.players[1].hp=1;
  equip(g,2,"藤甲");
  const active=pickSeat(activate(g,"无前"),1);
  const q=choose(activate(active,"神愤"));
  expect(q.prompt).toMatchObject({kind:"rescue",target:1});
  expect(q.players[2].hp).toBe(4);
  expect(q.players[2].equipment).toEqual(g.players[2].equipment);
  expect(q.players[0].rage).toBe(0);
  const t=pass(q);
  expect(t.players[1].life).toBe("dead");
  expect(t.players[0].silenced).toBe(true);
  expect(t.players[0].rage).toBe(undefined);
  expect(t.players[0].breaches).toBe(undefined);
  expect(t.players[2]).toMatchObject({hp:3,hand:[],equipment:{}});
  expect(t.players[0].faceDown).toBe(true);
  expect(respond(q,"桃").players[0].rage).toBe(2);
});

test("[ol_shenfen] 神愤 counts hands after equipment-loss reactions and flips an already turned general face up",()=>{
  const g=bench([lord,"孙尚香","张飞"],[[],["杀","杀","闪"],["杀"]]);
  g.players[0].rage=6;
  g.players[0].faceDown=true;
  equip(g,1,"八卦阵");
  equip(g,2,"青釭剑");
  const q=choose(activate(g,"神愤"));
  expect(q.prompt).toMatchObject({kind:"pick",actor:1,title:"枭姬"});
  expect(q.players[2].equipment).toEqual(g.players[2].equipment);
  let t=choose(q);
  expect(t.players[1].hand).toHaveLength(5);
  expect(t.players[2].equipment).toEqual({});
  for(let n=0;n<4;n++)t=choose(t);
  expect(t.players[1].hand).toHaveLength(1);
  expect(t.players[0].faceDown).toBe(false);
});

test("[wumou] 无谋 and [ol_wuqian] 无前 replay pending costs, restore the same grant and reject a forged choice",()=>{
  const scenario=laboratory([lord,"关羽","张飞","马超"]);
  const m=newMatch(scenario,1);
  const trick=legalActions(m.state).find(a=>a.type==="play" && scenario.cards[a.card].name==="铁索连环")!;
  const pending=submit(m,trick);
  expect(pending.state.prompt).toMatchObject({kind:"pick",title:"无谋"});
  const replay=restore(scenario,encode(pending));
  expect(replay).toEqual(pending);
  expect(trySubmit(replay,{type:"choose",index:2,actor:0,at:1}).accepted).toBe(false);
  const paid=submit(replay,{type:"choose",index:1,actor:0,at:1});
  const menu=submit(paid,{type:"activate",name:"无前",actor:0,at:2});
  const granted=submit(menu,{type:"choose",index:0,actor:0,at:3});
  expect(granted.state.players[0].rage).toBe(0);
  expect(restore(scenario,encode(granted))).toEqual(granted);
});
