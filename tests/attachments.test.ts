import { expect,test } from "nsh/test";
import { bench,fixture,hurt,pickCard } from "./lab.ts";
import { choose,end,equip,play,respond,run,take } from "./position.ts";
import { distance,distances,has,legalActions } from "../engine/rules.ts";
import { checkState } from "../engine/invariants.ts";
import { checkTransfers,locations } from "../engine/ledger.ts";
import { attached,hand,stored,table } from "../engine/movement.ts";
import { perspective } from "../engine/view.ts";
import { pay } from "../engine/abilities/payment.ts";
import { rule } from "../engine/vm.ts";

test("[tuntian] 屯田 triggers once per off-turn loss and accepts the final replacement judgement",()=>{
  const g=bench(["张飞","邓艾","司马懿"],[["杀"],["闪"],["杀"]]);
  const heart=take(g,"桃","♥");
  g.drawPile.push(heart);
  const q=respond(play(g,"杀",1),"闪");
  expect(q.prompt).toMatchObject({actor:1,title:"屯田"});
  const replace=choose(q);
  const id=g.players[2].hand[0];
  const x=pickCard(replace,id);
  expect(x.players[1].fields).toEqual([id]);
  expect(x.discardPile.includes(heart)).toBe(true);
  expect(locations(x)[id]).toBe(attached(1));
  expect(perspective(x,0).players[1].fields).toEqual([id]);
  expect(x.players[1].hand).toHaveLength(0);
  const no=choose(replace,1);
  expect(no.players[1].fields).toBe(undefined);
  expect(no.discardPile.includes(heart)).toBe(true);
});

test("[tuntian] 屯田 counts a two-card payment as one event and ignores ordinary use on own turn",()=>{
  const g=bench(["张飞","邓艾"],[[],["闪","杀"]]);
  g.drawPile.push(take(g,"杀","♣"));
  const q=choose(choose(fixture(g,pay(1,"弃置",2))));
  const done=choose(q);
  expect(done.players[1].fields).toHaveLength(1);
  expect(done.events.filter(e=>e.type==="skill" && e.name==="屯田")).toHaveLength(1);
  expect(done.prompt?.kind).toBe("play");
  const own=play(bench(["邓艾","张飞"],[["杀"]]),"杀",1);
  expect(own.prompt?.kind).toBe("play");
  expect(own.players[0].fields).toBe(undefined);
});

test("[zaoxian] 凿险 awakens on the third field, [jixi] 急袭 pays only one and returns no hidden material",()=>{
  const g=bench(["张飞","邓艾","关羽"],[[],[],["闪"]]);
  const [a,b,c]=[take(g,"杀"),take(g,"杀"),take(g,"杀")];
  g.players[1].fields=[a,b,c];
  const awakened=end(g);
  const p=awakened.players[1];
  expect(p).toMatchObject({hp:3,maxHp:3,spent:["凿险"]});
  expect(has(p,"急袭")).toBe(true);
  const handBefore=p.hand.slice();
  const q=run(awakened,x=>x.type==="play" && x.target===2 && x.as==="顺手牵羊" && x.card===a,"field");
  expect(q.players[1].fields).toEqual([b,c]);
  expect(q.players[1].hand).toEqual(handBefore);
  expect(locations(q)[a]).toBe(table);
  const done=choose(q);
  expect(done.players[1].hand).toEqual([...handBefore,...g.players[2].hand]);
  expect(done.discardPile).toEqual([a]);
  const low=bench(["张飞","邓艾"]);
  low.players[1].fields=[take(low,"杀"),take(low,"杀")];
  expect(end(low).players[1].spent).toBe(undefined);
});

test("[jixi] 急袭 pays distance at selection time and cannot borrow the unpaid cached distance",()=>{
  const g=bench(["邓艾","关羽","张飞","吕布","马超","许褚"],[[],["闪"],["杀"],["闪"]]);
  const p=g.players[0],a=take(g,"杀"),b=take(g,"杀");
  p.spent=["凿险"];p.maxHp=p.hp=3;p.fields=[a,b];
  const measure=distances(g);
  expect(measure(0,3)).toBe(1);
  expect(measure(0,3,a)).toBe(2);
  expect(measure(0,3)).toBe(1);
  expect(distance(g,0,2,b)).toBe(1);
  const targets=legalActions(g).flatMap(x=>x.type==="play" && x.card===a?[x.target]:[]);
  expect(targets).toEqual([1,2]);
  expect(p.hand.length+p.storage.length).toBe(0);
});

test("attachment ledger rejects direct hand transfers and death clears both attachments and treasure",()=>{
  const g=bench(["张飞","邓艾","关羽"]);
  const p=g.players[1];p.hp=1;
  equip(g,1,"木牛流马");
  const a=take(g,"杀"),b=take(g,"闪");
  p.fields=[a];p.storage=[b];
  checkState(g);
  expect(locations(g)[b]).toBe(stored(1));
  expect(locations(g)[a]).toBe(attached(1));
  expect(perspective(g,0).storage).toEqual([]);
  const stolen={...g,players:g.players.map(q=>q===p?{...p,fields:[],hand:[a]}:q),
    transfers:[{id:a,src:attached(1),dst:hand(1),bottom:false}]};
  expect(()=>checkTransfers(g,stolen)).toThrow();
  expect(rule("attachmentPath",7,3)).toBe(0);
  const dead=fixture(g,hurt(1,0));
  expect(dead.players[1].life).toBe("dead");
  expect(dead.players[1].storage).toEqual([]);
  expect(dead.players[1].fields).toEqual([]);
  expect(dead.discardPile.includes(a) && dead.discardPile.includes(b)).toBe(true);
});
