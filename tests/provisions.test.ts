import {expect,test} from "nsh/test";
import {validTokens} from "../engine/abilities/tokens.ts";
import {activate,bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {choose,end,equip,play,run} from "./position.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {rule} from "../engine/vm.ts";

test("[nzry_feijun] 飞军 compares hand sizes after spending and [nzry_binglve] 兵略 only pays on first contact",()=>{
  const g=bench(["王平","张飞"],[["杀"],["闪"]]);
  const [cost]=g.players[0].hand,[gift]=g.players[1].hand;
  const q=pickCard(activate(g,"飞军"),cost);
  expect(q.players[0].hand).toEqual([]);
  expect(q.prompt).toMatchObject({actor:1});
  expect(perspective(q,0).prompt).toMatchObject({options:[]});
  const r=pickCard(q,gift);
  expect(r.players[0].hand).toHaveLength(3);
  expect(r.players[0].hand).toContain(gift);
  expect(r.players[0].raided).toEqual([1]);
  expect(legalActions(r).some(a=>a.type==="activate"&&a.name==="飞军")).toBe(false);
  const seen=bench(["王平","张飞"],[["杀"],["闪"]]);
  seen.players[0].raided=[1];
  const again=choose(choose(activate(seen,"飞军")));
  expect(again.players[0].hand).toHaveLength(1);
  expect(again.players[0].raided).toEqual([1]);
});

test("[nzry_feijun] 飞军 can pay worn armor to force the target to discard equipment, never hand cards",()=>{
  const g=bench(["王平","张飞"]);
  equip(g,0,"仁王盾");equip(g,1,"青釭剑");
  const a=g.players[0].equipment.armor!,b=g.players[1].equipment.weapon!;
  const q=pickCard(activate(g,"飞军"),a);
  expect(q.prompt).toMatchObject({title:"飞军 · 弃置装备"});
  const r=pickCard(q,b);
  expect(r.players[1].equipment.weapon).toBe(undefined);
  expect(r.discardPile).toEqual([a,b]);
});

test("[nzry_huaiju] 怀橘 prevents one entire damage event per token and [nzry_yili] 遗礼 transfers protection",()=>{
  const g=bench(["张飞","陆绩","吕布"]);
  expect(g.players[1].oranges).toBe(3);
  const r=fixture(g,hurt(1,0,3));
  expect(r.players[1]).toMatchObject({hp:3,oranges:2});
  const offer=end(r);
  expect(offer.players[1].hand).toHaveLength(3);
  const q=pickSeat(offer,2);
  expect(q.players.map(p=>p.oranges??0)).toEqual([0,1,1]);
  const t=end(q);
  expect(t.players[2].hand).toHaveLength(3);
  const u=fixture(t,hurt(2,1,3),hurt(2,1,1));
  expect(u.players[2]).toMatchObject({oranges:0,hp:3});
  expect(t.players[2].oranges).toBe(1);
});

test("[nzry_zhenglun] 整论 skips the entire draw and supplies exactly one token before the next play",()=>{
  const g=bench(["张飞","陆绩"]);
  const empty=fixture(g,hurt(1,0),hurt(1,0),hurt(1,0));
  const q=end(empty);
  expect(q.prompt).toMatchObject({title:"整论"});
  const r=choose(q);
  expect(r.turn.skipped).toEqual(["draw"]);
  expect(r.players[1].oranges).toBe(1);
  expect(r.players[1].hand).toHaveLength(0);
  expect(choose(q,1).players[1].hand).toHaveLength(2);
  expect(choose(r,1).players[1].hp).toBe(2);
});

test("[drlt_zhengu] 镇骨 equalizes immediately, recomputes after discard and expires on schedule",()=>{
  const g=bench(["郝昭","张飞"],[["闪","桃","酒"]]);
  let q=pickSeat(end(g),1);
  expect(q.turn.seat).toBe(1);
  expect(q.players[1].hand).toHaveLength(5);
  expect(q.players[0].orders).toHaveLength(1);
  q=run(end(q),a=>a.type==="discard","compulsory discard");
  expect(q.prompt).toMatchObject({kind:"pick",title:"镇骨 · 0/1",actor:1});
  const done=choose(q);
  expect(done.players[1].hand).toHaveLength(3);
  expect(done.players[0].orders).toHaveLength(0);
  for(let n=0;n<=12;n++)for(let m=0;m<=12;m++)
    expect(m+rule("equalize",5,n,m)).toBe(Math.min(5,n));
});

test("[drlt_zhengu] 镇骨 keeps both orders over an extra turn and closes even on a face-down turn",()=>{
  const g=bench(["郝昭","张飞","吕布"],[["酒"]]);
  let q=fixture(g,{kind:"extraTurn",target:0});
  q=pickSeat(end(q),1);
  expect(q.turn).toMatchObject({seat:0,extra:true});
  expect(q.players[0].orders).toEqual([{target:1,turn:1}]);
  expect(q.players[1].hand).toHaveLength(1);
  q.players[1].faceDown=true;
  const t=pickSeat(end(q),2);
  expect(t.turn.seat).toBe(2);
  expect(t.players[1].hand).toHaveLength(3);
  expect(t.players[2].hand).toHaveLength(5);
  expect(t.players[0].orders).toEqual([{target:2,turn:2}]);
  expect(q.players[0].orders).toEqual([{target:1,turn:1}]);
});

test("[nzry_yili] 遗礼 reserves one payment over a rescue window and cannot mint fruit twice",()=>{
  const g=bench(["张飞","陆绩","吕布"],[["桃"]]);
  g.players[1].hp=1;
  const q=end(g);
  const r=choose(q,1);
  expect(r.players[1].life).toBe("dying");
  expect(r.tokens).toEqual([{kind:2,actor:1,target:0}]);
  expect(r.players[0].oranges).toBe(undefined);
  const success=run(r,a=>a.type==="respond","peach");
  expect(success.players[0].oranges).toBe(1);
  expect(validTokens(r,success)).toBe(true);
  expect(validTokens(r,{...success,tokens:[...success.tokens!,...success.tokens!]})).toBe(false);
  expect(validTokens(r,{...success,tokens:[]})).toBe(false);
  let declined=r;
  while(declined.prompt?.kind==="rescue")declined=run(declined,a=>a.type==="pass","decline");
  expect(declined.players[1].life).toBe("dead");
  expect(declined.players[0].oranges).toBe(undefined);
});

test("[xinfu_fuyin] 父荫 tests the first slash or duel, including the case when the comparison fails",()=>{
  const g=bench(["张飞","诸葛瞻"],[["杀","杀"]]);
  const ward=play(g,"杀",1);
  expect(ward.players[1].hp).toBe(3);
  expect(play(ward,"杀",1).players[1].hp).toBe(2);
  const miss=bench(["张飞","诸葛瞻"],[["决斗","杀"],["酒","酒"]]);
  expect(play(miss,"决斗",1).players[1].hp).toBe(2);
  const r=bench(["张飞","诸葛瞻"],[["决斗"]]);
  expect(play(r,"决斗",1).players[1].hp).toBe(3);
});

test("[xinfu_zuilun] 罪论 keeps the exact number privately and returns remaining cards in specified order",()=>{
  const g=bench(["诸葛瞻","张飞"],[[],["酒"]]);
  const [a,b,c]=g.drawPile.slice(-3).reverse();
  let q=choose(end(g));
  expect(q.prompt).toMatchObject({title:"罪论 · 保留 2 张"});
  expect(perspective(q,1).prompt).toMatchObject({options:[]});
  q=pickCard(pickCard(q,b),a);
  expect(q.resolving).toHaveLength(3);
  const final=choose(q);
  expect(final.players[0].hand).toEqual([b,a]);
  expect(final.players[1].hand[1]).toBe(c);
  expect(final.resolving).toHaveLength(0);
});

test("[xinfu_zuilun] 罪论 zero achievements lose HP once for each selected seat and never create damage",()=>{
  const g=bench(["诸葛瞻","张飞","吕布"],[["闪"]]);
  g.turn.threw=true;
  const q=choose(choose(choose(choose(end(g)))));
  expect(q.prompt).toMatchObject({title:"罪论 · 各失去一点体力"});
  const done=pickSeat(q,2);
  expect(done.players.map(p=>p.hp)).toEqual([2,4,3]);
  expect(done.events.filter(e=>e.type==="damage")).toHaveLength(0);
});
