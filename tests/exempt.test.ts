import {expect,test} from "nsh/test";
import {definePack,fallback,legalActions,perspective} from "../engine/index.ts";
import type {Definition} from "../engine/index.ts";
import {authorize,command,project} from "../engine/kernel.ts";
import {choose,end,hero,run,setup} from "./position.ts";

const cap:Definition={id:850,title:"轻装",point:"@handLimit",bindTo:"actor",replace:{fix:{n:2}}};
const exempt:Definition={id:851,title:"轻甲",point:"@ignoredHand",bindTo:"actor",
  requireAll:[{isCard:{name:"闪"}}],replace:{fix:{n:1}}};
const kept:Definition={id:852,title:"留药",point:"@discardable",bindTo:"actor",
  requireAll:[{isCard:{name:"桃"}}],replace:{fix:{n:0}}};
const rules=[cap,exempt,kept];

test("the mandatory countdown offers only payable cards and the fallback skips an exempt first card",()=>{
  const g=setup([["闪","桃","桃","杀","决斗","闪"]],rules);
  const [a,b,,c,d]=g.players[0].hand;
  const q=end(g);
  expect(q.prompt).toMatchObject({kind:"discard",count:2});
  expect(legalActions(q).map(x=>x.type==="discard"?x.card:-1)).toEqual([c,d]);
  expect(fallback(q)).toMatchObject({type:"discard",card:c});
  for(const id of [a,b]){
    const illegal=command({actor:0,at:q.revision,type:"discard",card:id});
    expect(()=>authorize(project(q),illegal)).toThrow();
  }
  const next=run(q,x=>x.type==="discard"&&x.card===d,"second choice");
  expect(next.prompt).toMatchObject({kind:"discard",count:1});
  expect(legalActions(next)).toHaveLength(1);
  const done=run(next,x=>x.type==="discard","last");
  expect(done.turn.seat).toBe(1);
  expect(done.players[0].hand).toEqual(g.players[0].hand.filter(x=>x!==c && x!==d));
});

test("protected cards leave both 克己 choices available without inventing a discard debt",()=>{
  const g=setup([["桃","桃","桃","闪","闪"]],rules);
  hero(g,0,"吕蒙");
  const free=end(g);
  expect(free.prompt).toMatchObject({kind:"pick",title:"克己",actor:0});
  for(const branch of [0,1]){
    const next=choose(free,branch);
    expect(next.turn.seat).toBe(1);
    expect(next.players[0].hand).toEqual(g.players[0].hand);
  }
  const partial=setup([["桃","桃","桃","闪","杀"]],rules);
  hero(partial,0,"吕蒙");
  const q=end(partial);
  expect(q.prompt).toMatchObject({title:"克己"});
  expect(choose(q).turn.seat).toBe(1);
  const owed=choose(q,1);
  expect(owed.prompt).toMatchObject({kind:"discard",count:1});
  expect(run(owed,x=>x.type==="discard","only").players[0].hand.length).toBe(4);
});

test("discard exceptions cannot reveal hidden card identities in the public hand limit",()=>{
  const g=setup([["桃","闪","闪","杀"],["杀","杀","决斗","闪"]],rules);
  const before=perspective(g,2);
  [g.players[0].hand,g.players[1].hand]=[g.players[1].hand,g.players[0].hand];
  expect(perspective(g,2)).toEqual(before);
  expect(before.players[0].limit).toBe(2);
  for(const rule of [kept,exempt])for(const guard of [{handAtLeast:{who:"actor" as const,n:4}},{marked:{n:1}},{unmarked:{n:1}}])
    expect(()=>definePack([{...rule,requireAll:[guard]}])).toThrow();
});
