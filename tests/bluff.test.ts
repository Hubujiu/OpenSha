import {expect,test} from "nsh/test";
import {activate,bench,fixture,hurt,pickCard} from "./lab.ts";
import {can,choose,end,pass,play,respond} from "./position.ts";
import {perspective} from "../engine/view.ts";
import {has,legalActions} from "../engine/rules.ts";
import type {Game} from "../engine/model.ts";

function select(g:Game,text:string) {
  if(g.prompt?.kind!=="pick")throw Error("Expected a menu for "+text);
  return choose(g,g.prompt.options.findIndex(o=>o.label===text));
}
function claim(g:Game,card:number,text:string) {
  return select(pickCard(activate(g,"蛊惑"),card),text);
}
const enabled=(g:Game)=>legalActions(g).some(a=>a.type==="activate" && a.name==="蛊惑");

test("[xinfu_guhuo] 蛊惑 hides the sealed card and the first challenge stops polling",()=>{
  const attempt=(name:string)=>{
    const g=bench(["于吉","张飞","关羽"],[[name]]);
    return claim(g,g.players[0].hand[0],"无中生有");
  };
  const real=attempt("无中生有"),fake=attempt("闪");
  expect(fake.players[0].hand).toEqual([]);
  expect(fake.prompt).toMatchObject({actor:1,title:"蛊惑 · 于吉声明无中生有"});
  expect(perspective(fake,1)).toEqual(perspective(real,1));
  expect(perspective(fake,2)).toEqual(perspective(real,2));
  const q=select(fake,"质疑");
  expect(q.players[0].hand).toEqual([]);
  expect(q.discardPile).toEqual(fake.resolving);
  expect(q.prompt).toMatchObject({kind:"play",actor:0});
  expect(q.events.filter(e=>e.type==="reveal")).toHaveLength(1);
  expect(enabled(q)).toBe(false);
  const accepted=select(select(fake,"不质疑"),"不质疑");
  expect(accepted.players[0].hand).toHaveLength(2);
  expect(accepted.events.filter(e=>e.type==="reveal")).toEqual([]);
  expect(accepted.discardPile).toEqual(fake.resolving);
});

test("[xinfu_guhuo] 蛊惑 masks the public use, nested attack and event while an unchallenged card is on the table",()=>{
  const attempt=(card:string)=>{
    const g=bench(["于吉","张飞"],[[card],["闪"]]);
    return select(claim(g,g.players[0].hand[0],"火杀 → 张飞"),"不质疑");
  };
  const left=attempt("青釭剑"),right=attempt("八卦阵");
  expect(left.prompt).toMatchObject({kind:"evade",actor:1,nature:"fire"});
  expect(perspective(left,1)).toEqual(perspective(right,1));
  const done=respond(left,"闪");
  expect(done.veil).toBe(undefined);
  expect(done.players[1].hp).toBe(4);
  expect(done.turn.attacks).toBe(1);
  expect(done.discardPile).toContain(left.resolving[0]);
});

test("[chanyuan] 缠怨 disables native and portable abilities only at one HP, and permanently prevents another challenge",()=>{
  const g=bench(["于吉","张飞","关羽"],[["无中生有","杀"],["杀","杀"],["闪"]]);
  const truth=select(claim(g,g.players[0].hand[0],"无中生有"),"质疑");
  expect(truth.players[0].hand).toHaveLength(3);
  expect(has(truth.players[1],"缠怨")).toBe(true);
  expect(has(truth.players[1],"咆哮")).toBe(true);
  expect(has(truth.players[2],"缠怨")).toBe(false);
  const weakened=fixture(truth,hurt(1,2,3));
  expect(has(weakened.players[1],"咆哮")).toBe(false);
  const back=fixture(weakened,{kind:"heal",actor:1,amount:1});
  expect(has(back.players[1],"咆哮")).toBe(true);
  const next=play(end(back),"杀",0);
  const asked=claim(next,next.players[0].hand[0],"闪");
  expect(asked.prompt).toMatchObject({kind:"pick",actor:2});
  const d=select(asked,"不质疑");
  expect(d.players[0].hp).toBe(3);
  const a=bench(["于吉","周瑜","张飞"],[["无中生有"]]);
  const marked=select(claim(a,a.players[0].hand[0],"无中生有"),"质疑");
  const low=fixture(marked,hurt(1,2,2));
  expect(end(low).players[1].hand).toHaveLength(2);
  const inspired=end(marked);
  expect(inspired.prompt).toMatchObject({title:"英姿",actor:1});
  expect(choose(inspired).players[1].hand).toHaveLength(3);
});

test("[xinfu_guhuo] 蛊惑 may be declined before payment and a false response offers regular cards again",()=>{
  const g=bench(["张飞","于吉","关羽"],[["杀"],["杀","闪"]]);
  const q=play(g,"杀",1);
  const cancel=select(activate(q,"蛊惑"),"取消");
  expect(cancel.players[1].hand).toEqual(g.players[1].hand);
  expect(enabled(cancel)).toBe(true);
  const ask=claim(cancel,q.players[1].hand[0],"闪");
  const denied=select(ask,"质疑");
  expect(denied.prompt?.kind).toBe("evade");
  expect(enabled(denied)).toBe(false);
  expect(respond(denied,"闪").players[1].hp).toBe(3);
  expect(pass(denied).players[1].hp).toBe(2);
});

test("[xinfu_guhuo] 蛊惑 preserves a suspended rescue and pays for a true reply only once",()=>{
  const g=bench(["张飞","于吉","关羽"],[[],["桃"]]);
  const q=fixture(g,hurt(2,0,4));
  expect(q.prompt).toMatchObject({kind:"rescue",actor:1,target:2});
  const peach=q.players[1].hand[0];
  const paid=select(claim(q,peach,"桃"),"质疑");
  expect(paid.players[2]).toMatchObject({life:"alive",hp:1});
  expect(paid.discardPile.filter(id=>id===peach)).toHaveLength(1);
  expect(paid.players[0].resent).toBe(true);
});

test("[xinfu_guhuo] 蛊惑 never exposes a face-down counter inside the next priority window",()=>{
  const first=(name:string)=>{
    const g=bench(["张飞","于吉"],[["无中生有","无懈可击"],[name]]);
    return select(claim(play(g,"无中生有"),g.players[1].hand[0],"无懈可击"),"不质疑");
  };
  const left=first("青釭剑"),right=first("八卦阵");
  expect(left.prompt).toMatchObject({kind:"counter",actor:0,cancelled:true});
  expect(perspective(left,0)).toEqual(perspective(right,0));
  expect(respond(left,"无懈可击").players[0].hand).toHaveLength(2);
  expect(pass(left).players[0].hand).toHaveLength(1);
});

test("[xinfu_guhuo] 蛊惑 respects a hand lock and the active player's rescue restriction",()=>{
  const g=bench(["贾诩","于吉","张飞"],[["杀"],["桃"]]);
  const lost=fixture(g,hurt(2,0,4));
  expect(lost.players[2].life).toBe("dead");
  g.turn.lockedHand=1;
  const hit=play(g,"杀",1);
  expect(hit.players[1].hp).toBe(2);
  expect(hit.players[1].hand).toHaveLength(1);
});

test("[xinfu_guhuo] 蛊惑 cannot invent equipment, delays, recasts or another counted attack",()=>{
  const g=bench(["于吉","张飞","关羽"],[["杀","闪"]]);
  const q=play(g,"杀",1);
  expect(can(q,"杀")).toBe(false);
  const menu=pickCard(activate(q,"蛊惑"),q.players[0].hand[0]);
  if(menu.prompt?.kind!=="pick")throw Error("Missing declaration");
  expect(menu.prompt.options.some(o=>/杀 →|闪电|乐不思蜀|重铸|八卦阵|兵粮寸断/.test(o.label))).toBe(false);
  const lie=select(claim(g,g.players[0].hand[0],"雷杀 → 张飞"),"质疑");
  expect(lie.turn.attacks).toBe(0);
  expect(lie.players[1].hp).toBe(4);
  expect(lie.players[1].resent).toBe(undefined);
});
