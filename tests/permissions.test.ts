import { expect,test } from "nsh/test";
import type { Definition } from "../engine/ruleset/pack.ts";
import { definePack } from "../engine/ruleset/pack.ts";
import { authorize,command,project } from "../engine/kernel.ts";
import { legalActions } from "../engine/rules.ts";
import { printed } from "../engine/abilities/filters.ts";
import { choose,equip,hero,play,run,setup,take } from "./position.ts";

const ban=(id:number,point:Definition["point"],name:string):Definition=>({
  id,title:"限制",bindTo:"actor",point,requireAll:[{isCard:{name}}],replace:{fix:{n:0}},
});

test("a payment ban checks both materials before the weapon can convert them",()=>{
  const g=setup([["闪","桃","酒"]],[ban(701,"@canPay","桃")]);
  equip(g,0,"丈八蛇矛");
  const [a,b,c]=g.players[0].hand;
  const frame=project(g),offer=legalActions(g);
  const costs=offer.flatMap(x=>x.type==="play" && x.as==="杀"?[x.materials]:[]);
  expect(costs.length>0 && costs.every(xs=>xs?.includes(a) && xs.includes(c) && !xs.includes(b))).toBe(true);
  for(const pair of [[b,a],[a,b]]){
    const fake=command({type:"play",card:pair[0],actor:0,at:g.revision,target:1,materials:pair,as:"杀"});
    expect(()=>authorize(frame,fake)).toThrow();
  }
  expect(play(g,"杀",1).players[0].hand).toEqual([b]);
});

test("the virtual face is checked separately, including family guards and independent recast",()=>{
  const g=setup([["桃","铁索连环"]],[ban(702,"@canUse","杀"),ban(703,"@canRecast","铁索连环")]);
  hero(g,0,"关羽");g.players[0].hp=4;
  const [peach,link]=g.players[0].hand;
  const before=JSON.stringify(g);
  const offer=legalActions(g);
  expect(JSON.stringify(g)).toBe(before);
  expect(offer.some(a=>a.type==="play" && a.as==="杀" || a.type==="recast")).toBe(false);
  expect(()=>authorize(project(g),command({actor:0,at:g.revision,type:"play",card:peach,as:"杀",target:1}))).toThrow();
  expect(()=>authorize(project(g),command({actor:0,at:g.revision,type:"recast",card:link}))).toThrow();
  expect(play(g,"桃").players[0].hp).toBe(5);
  expect(play(g,"铁索连环",1).players[1].linked).toBe(true);
  const family={...ban(704,"@canUse",""),requireAll:[{family:{name:"锦囊"}}]};
  const other=setup([["铁索连环"]],[family]);
  expect(legalActions(other).map(a=>a.type)).toEqual(["recast","end"]);
  expect(run(other,a=>a.type==="recast","recast").players[0].hand.length).toBe(1);
});

test("response, rescue and counter bans leave legal ordinary uses intact",()=>{
  const g=setup([["杀"],["闪"]],[ban(705,"@canRespond","闪")]);
  expect(play(g,"杀",1).players[1].hp).toBe(3);
  const h=setup([["杀","桃"],["桃"]],[ban(706,"@canSave","桃")]);
  h.players[1].hp=1;h.players[0].hp=4;
  expect(play(h,"桃").players[0].hp).toBe(5);
  const terminal=play(h,"杀",1);
  expect(terminal.players[1].life).toBe("dead");
  const k=setup([["决斗"],["无懈可击"]],[ban(707,"@canCounter","无懈可击")]);
  expect(play(k,"决斗",1).players[1].hp).toBe(3);
});

test("a protected public item survives theft and dismantling without exposing hand identities",()=>{
  const g=setup([["顺手牵羊","过河拆桥"],["闪"]],[ban(708,"@canGain","青釭剑"),ban(709,"@canDiscard","青釭剑")]);
  equip(g,1,"青釭剑");
  for(const name of ["顺手牵羊","过河拆桥"]){
    const q=play(g,name,1);
    if(q.prompt?.kind!=="pick")throw Error();
    expect(q.prompt.options.map(o=>o.label)).toEqual(["随机手牌"]);
    expect(choose(q).players[1].equipment.weapon).toBe(g.players[1].equipment.weapon);
  }
});

test("actual suit and rank are scoped to the owner, including conversion and armor checks",()=>{
  const g=setup([[]],[
    {id:740,title:"红衣",point:"@suit",bindTo:{general:{name:"关羽"}},
      requireAll:[{isActor:{who:"owner"}}],replace:{fix:{n:1}}},
    {id:741,title:"定点",point:"@rank",bindTo:"actor",replace:{add:{n:500}}},
  ]);
  hero(g,0,"关羽");equip(g,1,"仁王盾");
  const id=take(g,"顺手牵羊","♠");
  g.players[0].hand=[id];
  const raw=g.scenario.cards[id];
  expect(printed(g,g.players[0],id)).toMatchObject({suit:"♥",rank:13});
  expect(printed(g,g.players[1],id).suit).toBe("♠");
  const hit=play(g,"杀",1);
  expect(hit.players[1].hp).toBe(3);
  expect(hit.scenario.cards[id].suit).toBe(raw.suit);
  expect(hit.scenario.cards[id].suit).toBe("♠");
});

test("per-target permission can extend a trick but cannot bypass an empty hand or 谦逊",()=>{
  const g=setup([["顺手牵羊"],[],["闪"],["杀"]],[
    {...ban(742,"@targetInRange","顺手牵羊"),replace:{fix:{n:1}}},
  ]);
  hero(g,3,"陆逊");
  expect(legalActions(g).flatMap(a=>a.type==="play"?[a.target]:[])).toEqual([2]);
  const q=play(g,"顺手牵羊",2);
  expect(choose(q).players[2].hand).toHaveLength(0);
});

test("generic range then face restriction, with no passive from a consumed weapon",()=>{
  const extend:Definition={id:743,title:"远袭",bindTo:{equipment:{name:"青龙偃月刀"}},point:"@inRange",
    requireAll:[{isActor:{who:"owner"}}],replace:{fix:{n:1}}};
  const g=setup([["杀","火杀"]],[extend,ban(744,"@targetInRange","火杀")]);
  equip(g,0,"青龙偃月刀");equip(g,2,"爪黄飞电");
  expect(legalActions(g).filter(a=>a.type==="play" && a.card===g.players[0].hand[1])).toEqual([]);
  expect(play(g,"杀",2).players[2].hp).toBe(3);
  const extra=setup([["杀"]],[{...extend,bindTo:"actor"}]);
  expect(play(extra,"杀",2).players[2].hp).toBe(3);
  const costs=setup([[]],[{...extend,bindTo:{equipment:{name:"朱雀羽扇"}}}]);
  hero(costs,0,"关羽");equip(costs,0,"朱雀羽扇");
  const id=costs.players[0].equipment.weapon!;
  const fake=command({actor:0,at:costs.revision,type:"play",card:id,as:"杀",target:2});
  expect(()=>authorize(project(costs),fake)).toThrow();
  expect(legalActions(costs).some(a=>a.type==="play" && a.target===2)).toBe(false);
});

test("normal and elemental attacks share a checked allowance, including a single debit for two targets",()=>{
  const rules:Definition[]=[
    {id:771,title:"奋战",point:"@cardUsable",bindTo:"actor",replace:{add:{n:1}}},
    {id:772,title:"牵制",point:"@selectTarget",bindTo:"actor",replace:{add:{n:1}}},
    {id:773,title:"远射",point:"@inRange",bindTo:"actor",replace:{fix:{n:1}}},
  ];
  const g=setup([["杀","火杀","雷杀"]],rules);
  const actions=legalActions(g).filter(a=>a.type==="play");
  expect(actions).toHaveLength(30);
  const [a,b,c]=g.players[0].hand;
  const forged=command({type:"play",card:a,actor:0,at:g.revision,target:1,extra:[2,3]});
  expect(()=>authorize(project(g),forged)).toThrow();
  const x=play(g,"杀",1,2);
  expect(x.players.map(p=>p.hp)).toEqual([5,3,3,4,4]);
  expect(x.turn.attacks).toBe(1);
  expect(x.discardPile).toEqual([a]);
  const y=play(x,"火杀",3);
  expect(y.turn.attacks).toBe(2);
  expect(y.discardPile).toEqual([a,b]);
  expect(legalActions(y).filter(a=>a.type==="play")).toHaveLength(0);
  expect(()=>authorize(project(y),command({type:"play",card:c,actor:0,at:y.revision,target:4}))).toThrow();
});

test("a hard attack cap applies even to unlimited use and a weapon cannot pay for its own extra attack",()=>{
  const stop:Definition={id:774,title:"休兵",point:"@cardUsable",bindTo:"actor",replace:{fix:{n:0}}};
  const g=setup([["杀"]],[stop]);hero(g,0,"张飞");
  expect(legalActions(g).map(a=>a.type)).toEqual(["end"]);
  const second=setup([["杀","杀"]],[{...stop,bindTo:{equipment:{name:"朱雀羽扇"}},replace:{fix:{n:2}}}]);
  hero(second,0,"关羽");equip(second,0,"朱雀羽扇");
  const h=play(second,"杀",1),id=h.players[0].equipment.weapon!;
  expect(legalActions(h).some(a=>a.type==="play" && a.card===id)).toBe(false);
  expect(play(h,"杀",1).turn.attacks).toBe(2);
});

test("all decision gates are binary, with no arithmetic or late effects",()=>{
  for(const point of ["@canUse","@canPay","@canSave","@canCounter","@inRange","@targetInRange",
    "@canRecast","@canRespond","@canGain","@canDiscard"] as const){
    const r=ban(710,point,"闪");
    expect(()=>definePack([{...r,replace:{add:{n:1}}}])).toThrow();
    expect(()=>definePack([{...r,replace:{fix:{n:2}}}])).toThrow();
    expect(()=>definePack([{...r,later:true}])).toThrow();
  }
});
