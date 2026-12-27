import {expect,test} from "nsh/test";
import {asFace,chooseBotAction,definePack,legalActions,perspective} from "../engine/index.ts";
import type {Definition} from "../engine/index.ts";
import {authorize,command,project} from "../engine/kernel.ts";
import {end,equip,hero,play,respond,run,setup} from "./position.ts";

const rule=(id:number,point:Definition["point"],name:string,n:number):Definition=>({
  id,point,bindTo:"actor",title:"试验",requireAll:[{isCard:{name}}],replace:{fix:{n}},
});
const alias=(name:string,to:Parameters<typeof asFace>[0])=>({
  ...rule(900,"@cardName",name,0),replace:asFace(to),
});

test("a hand alias changes use and response while the card ledger retains its original id",()=>{
  const g=setup([["杀"]],[alias("杀","无中生有")]);
  const id=g.players[0].hand[0];
  expect(legalActions(g)).toContainEqual({type:"play",card:id,as:"无中生有",actor:0,at:g.revision,target:null});
  expect(()=>authorize(project(g),command({type:"play",actor:0,at:g.revision,card:id,target:1}))).toThrow();
  const x=play(g,"无中生有");
  expect(x.players[0].hand).toHaveLength(2);
  expect(x.discardPile).toEqual([id]);
  expect(x.scenario.cards[id].name).toBe("杀");
  const q=play(setup([["杀"],["决斗"]],[alias("决斗","闪")]),"杀",1);
  expect(respond(q,"闪").players[1].hp).toBe(4);
});

test("an aliased recast spends a physical card and a restricted payment cannot disguise itself",()=>{
  const g=setup([["桃"]],[alias("桃","铁索连环")]);
  const x=run(g,a=>a.type==="recast","alias recast");
  expect(x.discardPile).toEqual(g.players[0].hand);
  expect(x.players[0].hand).toHaveLength(1);
  const blocked=setup([["桃"]],[alias("桃","铁索连环"),rule(901,"@canPay","桃",0)]);
  expect(legalActions(blocked).map(a=>a.type)).toEqual(["end"]);
  expect(()=>definePack([rule(903,"@cardName","杀",22)])).toThrow();
  expect(()=>definePack([{...alias("杀","闪"),replace:{add:{n:1}}}])).toThrow();
});

test("a card cannot equip itself through a converted face, and aliases are scoped to held cards",()=>{
  const g=setup([["朱雀羽扇"]],[alias("朱雀羽扇","杀")]);
  const id=g.players[0].hand[0];
  const x=play(g,"杀",1);
  expect(x.players[0].equipment.weapon).toBe(undefined);
  expect(x.discardPile).toEqual([id]);
  const y=setup([["杀"]],[alias("朱雀羽扇","无中生有")]);
  equip(y,0,"朱雀羽扇");
  expect(legalActions(y).some(a=>a.type==="play"&&a.as==="无中生有")).toBe(false);
  expect(legalActions(y).some(a=>a.type==="play"&&a.as==="火杀")).toBe(true);
});

test("an elemental override is decided before armor immunity and propagated to a linked group",()=>{
  const g=setup([["杀"]],[rule(904,"@nature","杀",1)]);
  equip(g,1,"藤甲");
  g.players[1].linked=g.players[2].linked=true;
  const x=play(g,"杀",1);
  expect(x.players[1].hp).toBe(2);
  expect(x.players[2].hp).toBe(2);
  expect(x.events.filter(e=>e.type==="damage").map(e=>e.type==="damage"?e.nature:null)).toEqual(["fire","fire"]);
  const n=setup([["火杀"]],[rule(904,"@nature","火杀",0)]);
  equip(n,1,"藤甲");
  expect(play(n,"火杀",1).players[1].hp).toBe(4);
});

test("bot priorities see only public seats and offered actions, never the opposing hand faces",()=>{
  const g=setup([["杀","无中生有"],["桃"],["闪"]],[rule(905,"@aiOrder","杀",255)]);
  hero(g,0,"张飞");
  const a=perspective(g,0);
  const x=chooseBotAction(a);
  expect(x).toMatchObject({type:"play",card:g.players[0].hand[0]});
  [g.players[1].hand,g.players[2].hand]=[g.players[2].hand,g.players[1].hand];
  const b=perspective(g,0);
  expect(b).toEqual(a);
  expect(chooseBotAction(b)).toEqual(x);
  expect(perspective(g,1).advice).toBe(undefined);
  expect(legalActions(g)).toEqual(a.actions);
});

test("bot keep and response weights affect priority without granting any actions",()=>{
  const g=setup([["闪","杀","杀","杀","杀","杀"]],[rule(906,"@aiValue","闪",0)]);
  const discard=end(g);
  expect(chooseBotAction(perspective(discard,0))).toMatchObject({type:"discard",card:g.players[0].hand[0]});
  const h=setup([["杀"],["闪"]],[rule(907,"@aiUseful","闪",0)]);
  const ask=play(h,"杀",1);
  expect(chooseBotAction(perspective(ask,1)).type).toBe("pass");
  expect(respond(ask,"闪").players[1].hp).toBe(4);
});
