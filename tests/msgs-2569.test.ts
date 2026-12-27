import { expect,test } from "nsh/test";
import { withYiji,yiji } from "../engine/abilities/msgs-2569.ts";
import { laboratory } from "../standard/lab.ts";
import { newMatch,encode,restore,submit,trySubmit } from "../engine/match.ts";
import { legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { fixture,hurt } from "./lab.ts";
import { choose,respond,take } from "./position.ts";

const base=laboratory(["刘备","马超","关羽"]);
const table=withYiji(base,yiji.versionKey,0);

test("msgs-2569-classic [sk-2537] 机捷 private bottom, mandatory recipient, optional activation, restore and once per phase",()=>{
  expect(()=>withYiji(base,"msgs-2569-alt",0)).toThrow();
  expect(()=>withYiji(table,yiji.versionKey,1)).toThrow();
  const m=newMatch(table,11),g=m.state,bottom=g.drawPile[0];
  expect(g.players[0].general?.portable).toEqual(["msgs-2569-classic/sk-2537","msgs-2569-classic/sk-2538"]);
  const use=legalActions(g).find(a=>a.type==="activate"&&a.name==="机捷")!;
  const end=legalActions(g).find(a=>a.type==="end")!;
  expect(submit(m,end).state.events.some(e=>e.type==="skill"&&e.name==="机捷")).toBe(false);
  const pending=submit(m,use);
  expect(pending.state.resolving).toEqual([bottom]);
  expect(perspective(pending.state,1).prompt).toMatchObject({title:"选择中",options:[]});
  expect(perspective(pending.state,1).actions).toEqual([]);
  const saved=encode(pending);
  expect(()=>restore(base,saved)).toThrow();
  const back=restore(table,saved);
  expect(back.state.resolving).toEqual([bottom]);
  expect(trySubmit(back,use).accepted).toBe(false);
  const [keep,give]=legalActions(back.state);
  expect(trySubmit(back,{...keep,actor:1}).accepted).toBe(false);
  const me=submit(back,keep);
  expect(me.state.players[0].hand.includes(bottom)).toBe(true);
  expect(me.state.prompt?.kind).toBe("play");
  expect(legalActions(me.state).some(a=>a.type==="activate"&&a.name==="机捷")).toBe(false);
  const ally=submit(back,give);
  expect(ally.state.players[1].hand.includes(bottom)).toBe(true);
  expect(ally.state.events.some(e=>e.type==="reveal")).toBe(false);
  expect(ally.state.prompt).toMatchObject({actor:0,title:"急援"});
  const [yes,no]=legalActions(ally.state);
  const done=submit(ally,yes);
  expect(done.state.players[1].hand.length).toBe(g.players[1].hand.length+2);
  expect(submit(ally,no).state.players[1].hand.length).toBe(g.players[1].hand.length+1);
  expect(restore(table,encode(done)).state.players[1].hand).toEqual(done.state.players[1].hand);
});

test("msgs-2569-classic [sk-2538] 急援 after a multi-card gift, once, to the other seat only",()=>{
  const g=newMatch(table,11).state;
  const gift=fixture(g,{kind:"gift",actor:0,target:2,cards:g.players[0].hand.slice(0,2)});
  expect(gift.prompt).toMatchObject({actor:0,title:"急援"});
  const yes=choose(gift);
  expect(yes.players[2].hand.length).toBe(g.players[2].hand.length+3);
  expect(yes.prompt?.kind).toBe("play");
  expect(yes.players[0].hand.length).toBe(g.players[0].hand.length-2);
  const other=fixture(g,{kind:"gift",actor:1,target:0,cards:g.players[1].hand.slice(0,1)});
  expect(other.prompt?.kind).toBe("play");
});

test("msgs-2569-classic [sk-2538] 按版本订阅濒死，含自身，先摸牌再求桃",()=>{
  for(const target of [0,2]){
    const g=newMatch(table,11).state;
    for(const p of g.players)g.drawPile.push(...p.hand.splice(0));
    g.players[target].hp=1;
    g.drawPile.push(take(g,"桃"));
    const dying=fixture(g,hurt(target,1));
    expect(dying.prompt).toMatchObject({actor:0,title:"急援"});
    expect(choose(dying,1).players[target].life).toBe("dead");
    const after=choose(dying);
    expect(after.prompt).toMatchObject({kind:"rescue",actor:target,target});
    expect(respond(after,"桃").players[target].hp).toBe(1);
  }
});
