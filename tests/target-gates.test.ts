import {expect,test} from "nsh/test";
import {createGame,act} from "../engine/game.ts";
import {definePack} from "../engine/ruleset/pack.ts";
import type {Definition} from "../engine/ruleset/pack.ts";
import {authorize,command,project} from "../engine/kernel.ts";
import {distance,legalActions} from "../engine/rules.ts";
import {contestDamage} from "../engine/contest/events.ts";
import {contest} from "../standard/contest.ts";
import {choose,end,equip,hero,pass,play,respond,run,setup,take} from "./position.ts";
const set=(point:Definition["point"],n:number,id=751,name?:string):Definition=>({
  id,title:"规则",point,bindTo:"actor",requireAll:name?[{isCard:{name}}]:[],replace:{fix:{n}},
});
const extra:Definition={...set("@cardUsableTarget",1),bindTo:{seat:{index:1}},
  requireAll:[{isTarget:{who:"owner"}}]};

test("extra attacks require a separate grant on every target and never widen ordinary range",()=>{
  const g=setup([["杀","火杀","雷杀"]],[extra,set("@selectTarget",2,752)]);
  const q=play(g,"杀",4);
  expect(legalActions(q).filter(a=>a.type==="play").map(a=>a.target)).toEqual([1,1]);
  const fake=command({type:"play",actor:0,at:q.revision,card:q.players[0].hand[0],target:1,extra:[4]});
  expect(()=>authorize(project(q),fake)).toThrow();
  const r=play(play(q,"火杀",1),"雷杀",1);
  expect(r.turn.attacks).toBe(3);
  expect(r.players.map(p=>p.hp)).toEqual([5,2,4,4,3]);
  const far=setup([["杀"]],[{...extra,bindTo:{seat:{index:2}}},set("@cardUsable",0,752)]);
  expect(legalActions(far).map(a=>a.type)).toEqual(["end"]);
});

test("an ally pays for the lord's granted target, but cannot bypass the lord's own use ban",()=>{
  const ban={...set("@canUse",0,753,"雷杀"),bindTo:{seat:{index:0}}};
  const start=setup([["杀"],[],["火杀","雷杀"]],[extra,ban]);
  hero(start,0,"刘备");hero(start,2,"赵云");
  const q=play(start,"杀",4);
  const ask=choose(run(q,a=>a.type==="activate" && a.name==="激将","援助"));
  expect(ask.prompt).toMatchObject({actor:2,kind:"assist",request:{target:1}});
  expect(legalActions(ask).filter(a=>a.type==="respond")).toHaveLength(1);
  const forged=command({type:"respond",actor:2,at:ask.revision,card:ask.players[2].hand[1]});
  expect(()=>authorize(project(ask),forged)).toThrow();
  const paid=respond(ask,"火杀");
  expect(paid.turn.attacks).toBe(2);
  expect(paid.players[1].hp).toBe(3);
  expect(paid.players[2].hand).toHaveLength(1);
});

test("attack-only distances leave theft and ordinary distance unchanged",()=>{
  const g=setup([["杀","顺手牵羊"],[],["桃"]],[set("@attackDistance",1)]);
  expect(distance(g,0,2)).toBe(2);
  expect(legalActions(g).filter(a=>a.type==="play" && a.target===2)).toHaveLength(1);
  const forged=command({type:"play",card:g.players[0].hand[1],actor:0,at:g.revision,target:2});
  expect(()=>authorize(project(g),forged)).toThrow();
  expect(play(g,"杀",2).players[2].hp).toBe(3);
});

test("replacement protects the currently worn slot and is not a ban on equipping other slots",()=>{
  const g=setup([["诸葛连弩","八卦阵"]],[set("@canReplace",0,754,"青釭剑")]);
  equip(g,0,"青釭剑");
  const [card]=g.players[0].hand;
  expect(legalActions(g).filter(a=>a.type==="play" && a.card===card)).toHaveLength(0);
  expect(()=>authorize(project(g),command({type:"play",actor:0,at:g.revision,target:null,card}))).toThrow();
  const x=play(g,"八卦阵");
  expect(x.players[0].equipment.weapon).toBe(g.players[0].equipment.weapon);
  expect(x.players[0].equipment.armor).toBe(g.players[0].hand[1]);
});

test("only giftable hand cards can enter a voluntary 仁德 transfer",()=>{
  const gate=set("@canGift",0,755,"闪");
  const g=setup([["闪","桃"]],[gate]);hero(g,0,"刘备");
  const q=run(g,a=>a.type==="activate" && a.name==="仁德","giving");
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.flatMap(o=>o.card==null?[]:[o.card])).toEqual([g.players[0].hand[1]]);
  const blocked=setup([["闪"]],[gate]);hero(blocked,0,"刘备");
  expect(legalActions(blocked).some(a=>a.type==="activate" && a.name==="仁德")).toBe(false);
});

test("counter protection distinguishes the original trick, its next counter and a delayed judgement",()=>{
  const direct=setup([["决斗"],["无懈可击"]],[set("@counterable",0,756,"决斗")]);
  expect(play(direct,"决斗",1).players[1].hp).toBe(3);
  const chain=setup([["决斗"],["无懈可击"],["无懈可击"]],[set("@counterable",0,756,"无懈可击")]);
  const done=respond(play(chain,"决斗",1),"无懈可击");
  expect(done.prompt?.kind).toBe("play");
  expect(done.players[2].hand).toHaveLength(1);
  expect(done.players[1].hp).toBe(4);
  const g=setup([["乐不思蜀"],["无懈可击"]],[set("@counterableJudge",0,757,"乐不思蜀")]);
  g.drawPile.push(take(g,"杀","♠"));
  const r=end(play(g,"乐不思蜀",1));
  expect(r.players[1].hand).toContain(g.players[1].hand[0]);
  expect(r.turn.seat).toBe(2);
  const no=setup([["乐不思蜀"],["无懈可击"]],[set("@counterable",0,757,"乐不思蜀")]);
  const ask=end(play(no,"乐不思蜀",1));
  expect(ask.prompt?.kind).toBe("counter");
  expect(pass(ask).players[1].delays).toHaveLength(0);
});

test("stratagem clamps each gain to its rule-defined charge capacity",()=>{
  for(const cap of [0,1,4,500]){
    let g=createGame(contest("stratagem",definePack([set("@maxCharge",cap)])),9);
    while(g.draft)g=act(g,legalActions(g)[0]);
    contestDamage(g,g.players[g.first],null,600);
    expect(g.contest!.rage[g.first]).toBe(Math.min(cap,255));
  }
});
