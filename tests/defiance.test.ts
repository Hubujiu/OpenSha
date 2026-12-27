import {expect,test} from "nsh/test";
import {bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {choose,play,respond,take} from "./position.ts";
import type {Game} from "../engine/model.ts";
import {canCover} from "../engine/abilities/authority.ts";
import {legalActions,turnLimit} from "../engine/rules.ts";
import {certifyTrial} from "../engine/abilities/certify.ts";

function arrange(g:Game,...ranks:number[]){
  const cards=ranks.map(n=>take(g,"杀",undefined,n));
  g.drawPile.push(...[...cards].reverse());
  return cards;
}

test("[gzbuqu] 不屈 pays exactly one distinct scar per missing point, including negative health",()=>{
  const g=bench(["张飞","周泰","吕布"]);
  const [first,second,third]=arrange(g,2,3,4);
  g.players[1].hp=1;
  const start=fixture(g,hurt(1,0,2));
  expect(start.prompt).toMatchObject({actor:1,title:"不屈"});
  const q=choose(start);
  expect(q.players[1]).toMatchObject({life:"alive",hp:-1,fields:[first,second]});
  expect(turnLimit(q,q.players[1])).toBe(0);
  expect(q.events.some(e=>e.type==="dying")).toBe(false);
  const t=choose(fixture(q,{kind:"loseHp",amount:1,target:1}));
  expect(t.players[1]).toMatchObject({life:"alive",hp:-2,fields:[first,second,third]});
  const a=pickCard(fixture(t,{kind:"heal",actor:1,amount:2}),first);
  expect(a.prompt).toMatchObject({actor:1,title:"不屈 · 移去一张创"});
  const back=pickCard(a,second);
  expect(back.players[1]).toMatchObject({life:"alive",hp:0,fields:[third]});
  expect(fixture(back,{kind:"heal",actor:1,amount:1}).players[1]).toMatchObject({hp:1,fields:[]});
  expect(choose(start,1).players[1].life).toBe("dead");
});

test("[gzbuqu] 不屈 duplicates open a real rescue and removing the repeated rank can close it at negative HP",()=>{
  const g=bench(["张飞","周泰","关羽"],[["桃"]]);
  const [x,y,z]=arrange(g,7,7,8);
  g.players[1].hp=1;
  const q=choose(fixture(g,hurt(1,0,3)));
  expect(q.players[1].life).toBe("dying");
  expect(q.prompt).toMatchObject({kind:"rescue",actor:0,target:1});
  const paid=respond(q,"桃");
  const safe=pickCard(paid,x);
  expect(safe.players[1]).toMatchObject({life:"alive",hp:-1,fields:[y,z]});
  expect(safe.prompt?.kind).toBe("play");
  const failed=pickCard(paid,z);
  expect(failed.players[1].life).toBe("dead");
  expect(failed.discardPile).toContain(x);
  expect(failed.discardPile).toContain(y);
});

test("[gzbuqu] 不屈 is unaffected by absorbed damage and removed by 断肠 even below zero",()=>{
  const g=bench(["周泰","蔡文姬","吕布","关羽"],[["杀"]]);
  g.players[0].hp=g.players[1].hp=1;
  const ids=arrange(g,4,5);
  const q=choose(fixture(g,hurt(0,2,2)));
  q.players[0].shield=1;
  const protectedSeat=fixture(q,hurt(0,2));
  expect(protectedSeat.players[0]).toMatchObject({shield:0,life:"alive",hp:-1,fields:ids});
  const done=play(protectedSeat,"杀",1);
  expect(done.players[0]).toMatchObject({life:"dead",silenced:true,fields:[]});
  for(const id of ids)expect(done.discardPile).toContain(id);
});

test("[gzbuqu] 不屈 rejects a forged receipt even when the final cards are correct",()=>{
  const g=bench(["张飞","周泰","吕布"]);
  arrange(g,7,8);
  g.players[1].hp=1;
  const q=fixture(g,hurt(1,0,2));
  const t=choose(q);
  const action=legalActions(q).find(a=>a.type==="choose" && a.index===0)!;
  certifyTrial(q,t,action);
  t.changes[1].find(d=>d.kind===6)!.amount--;
  expect(()=>certifyTrial(q,t,action)).toThrow();
});

test("[nzry_kuizhu] 溃诛 handles a negative-HP seat exactly once without spending above the budget",()=>{
  expect(canCover([-2,4],2)).toBe(true);
  expect(canCover([-2,4],0)).toBe(true);
  expect(canCover([-2,4],1)).toBe(false);
  const g=bench(["孙亮","周泰","关羽"]);
  g.players[1].hp=1;
  arrange(g,7,8,9);
  const q=choose(fixture(g,hurt(1,null,2)));
  const targets=choose(fixture(q,{kind:"authority",actor:0,name:"溃诛",n:3}),1);
  const next=pickSeat(targets,1);
  if(next.prompt?.kind!=="pick")throw Error("missing target");
  expect(next.prompt.options.map(o=>o.target)).toEqual([2]);
  const done=choose(pickSeat(next,2));
  expect(done.players[1].hp).toBe(-2);
  expect(done.players[2].hp).toBe(3);
});
