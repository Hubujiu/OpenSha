import {expect,test} from "nsh/test";
import {asFace,actOn,askOwner} from "../engine/ruleset/pack.ts";
import {carried} from "../engine/conversions.ts";
import {can,choose,end,hero,pass,play,respond,setup,take} from "./position.ts";
const alias=(name:string,to:Parameters<typeof asFace>[0],id=960)=>({
  id,bindTo:"actor" as const,point:"@cardName" as const,title:"试验",replace:asFace(to),
  requireAll:[{isCard:{name}}],
});

test("an alias transfers between judging zones without duplicate lightning or changing physical identity",()=>{
  const g=setup([["杀","闪电"]],[alias("杀","闪电")]),id=g.players[0].hand[0];
  let q=play(g,"闪电",0);
  expect(can(q,"闪电")).toBe(false);
  expect(q.receipts).toEqual([{id,kind:2}]);
  for(let n=0;n<4;n++)q=end(q);
  q.drawPile.push(take(q,"桃"));
  q=end(q);
  expect(q.players[1].delays).toMatchObject([{card:id,as:"闪电"}]);
  expect(q.receipts).toEqual([{id,kind:2}]);
  q.drawPile.push(take(q,"杀","♠",8));
  q=end(q);
  expect(q.discardPile).toContain(id);
  expect(q.receipts).toEqual([]);
  expect(q.players[1].hp).toBe(1);
  expect(q.scenario.cards[id].name).toBe("杀");
});

test("a suit change authorizes 国色 through judgement and a converted counter remains tied to its owner",()=>{
  const g=setup([["杀"],["闪"],["无懈可击"]],[alias("闪","无懈可击"),
    {id:961,point:"@suit",title:"方片",bindTo:"actor",replace:{fix:{n:3}},requireAll:[{isCard:{name:"杀"}}]}]);
  hero(g,0,"大乔");
  const [id]=g.players[0].hand,[answer]=g.players[1].hand;
  const placed=play(g,"乐不思蜀",1);
  expect(placed.receipts).toEqual([{id,kind:0}]);
  const chain=respond(end(placed),"无懈可击");
  expect(chain.prompt).toMatchObject({kind:"counter",actor:2});
  expect(chain.receipts).toEqual([{id,kind:0},{id:answer,kind:3}]);
  const finish=pass(chain);
  expect(finish.discardPile).toContain(answer);
  expect(finish.receipts).toEqual([]);
  expect(finish.turn.seat).toBe(1);
});

test("a converted chain works immediately and after a counter prompt, including two targets",()=>{
  for(const q of [false,true]) {
    const g=setup([["杀"],q?["无懈可击"]:[]],[alias("杀","铁索连环")]);
    let w=play(g,"铁索连环",1,2);
    if(q)w=pass(pass(w));
    expect(w.players.map(p=>p.linked)).toEqual([false,true,true,false,false]);
    expect(w.receipts).toEqual([]);
  }
});

test("a converted wine can be suspended before its effect and cannot be reused after it resolves",()=>{
  const g=setup([["杀","闪"]],[alias("杀","酒"),
    {id:962,title:"试饮",point:"使用时",bindTo:"actor",requireAll:[{isCard:{name:"酒"}}],
      body:askOwner(actOn("announce"))}]);
  const paused=play(g,"酒");
  expect(paused.turn.pending).toBe(true);
  expect(paused.receipts).toEqual([{id:g.players[0].hand[0],kind:4}]);
  const final=choose(paused);
  expect(final.turn).toMatchObject({wine:true,pending:false,drank:true});
  expect(final.receipts).toEqual([]);
});

test("leaving processing expires a receipt even when the same id returns within a single revision",()=>{
  const old=[{id:75,kind:1}],move=(src:number,dst:number)=>({id:75,src,dst,bottom:false});
  expect(carried(old,[move(2,5),move(5,2)])).toEqual(old);
  expect(carried(old,[move(2,1),move(1,0),move(0,2)])).toEqual([]);
  expect(carried(old,[move(2,3),move(3,2)])).toEqual([]);
  expect(carried([{id:75,kind:3}],[move(2,5)])).toEqual([]);
});
