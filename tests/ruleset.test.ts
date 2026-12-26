import { expect, test } from "nsh/test";
import { actOn, askOwner, definePack, readPack, readTable, sequence, when } from "../engine/ruleset/pack.ts";
import type { Definition } from "../engine/ruleset/pack.ts";
import { agenda, modify, queryEvent, snapshot } from "../engine/ruleset/core.ts";
import { act, createGame } from "../engine/game.ts";
import { legalActions, distance } from "../engine/rules.ts";
import { encode, newMatch, restore, submit, trySubmit } from "../engine/match.ts";
import { identity } from "../standard/identity.ts";
import { authorize, certify, command, project } from "../engine/kernel.ts";
import { choose, end, play, run, setup } from "./position.ts";

const seat = (index:number)=>({seat:{index}});
const self = {who:"owner" as const};
const hurt = actOn({loseHp:{who:"owner",n:1}});
const log = actOn("announce");
const draw = actOn({draw:{who:"owner",n:1}});
const signal = (name:string)=>actOn({signal:{name}});
const active:Definition = {id:501,title:"发令",point:"主动发动",bindTo:"current",
  body:sequence(log,actOn({mark:{n:501}}),signal("集合"),draw)};
const reaction:Definition = {id:502,title:"应令",point:"signal/集合",bindTo:seat(1),body:askOwner(sequence(log,draw))};
const invoke = (g:ReturnType<typeof setup>,id=501)=>run(g,a=>a.type==="activate" && a.name==="rule#"+id,"invoke");
const events = (g:ReturnType<typeof setup>)=>g.events.flatMap(e=>e.type==="skill"?[e.name]:[]);

test("closed content is validated before creating any state",()=>{
  const source = definePack([active]);
  const pack = JSON.parse(source);
  const rule = pack.rules[0];
  const read = (r:unknown)=>readPack(JSON.stringify({...pack,rules:[r]}));
  for (const bad of [
    {...rule,body:{jump:0}}, {...rule,point:"unknown"}, {...rule,resolve:"alert"},
    {...rule,order:{...rule.order,priority:1.5}}, {...rule,id:-1},
    {...rule,body:{act:{effect:{draw:{who:"owner",n:-1}}}}},
    {...rule,body:{act:{effect:{takeJudgement:self}}}},
    {...rule,body:actOn({mark:{n:6}})},
    {...rule,point:"@damage",replace:{set:{n:1}}},
    {...rule,bindTo:{card:{name:"甲"}}}, {...rule,point:"discard",body:askOwner(draw)},
    {...rule,point:"@target",replace:{add:{n:1}},body:"skip"},
    {...rule,requireAll:[{privateCards:{owner:0}}]},
    {...rule,body:{act:{effect:{signal:{name:"a",point:"死亡"}}}}},
  ]) expect(()=>read(bad)).toThrow();
  expect(()=>readPack(JSON.stringify({...pack,rules:[rule,rule]}))).toThrow();
  expect(()=>createGame({...identity(5),rulePack:definePack([{...active,id:1}])},0)).toThrow();
  expect(Object.isFrozen(readPack(source).rules[0].order)).toBe(true);
});

test("an active rule pauses its actual parent, authenticates the answer, then resumes once",()=>{
  const initial=setup([], [reaction,active]);
  const use=legalActions(initial).find(a=>a.type==="activate")!;
  const g=invoke(initial);
  expect(g.prompt).toMatchObject({kind:"pick",actor:1,title:"应令"});
  expect(g.players[0].hand.length).toBe(0);
  const reply=legalActions(g)[0];
  const match={state:g,moves:[]};
  for(const bad of [{...reply,actor:0},{...reply,at:reply.at-1},{...reply,index:2}]){
    const outcome=trySubmit(match,bad);
    expect(outcome.accepted).toBe(false);
    expect(outcome.match).toBe(match);
  }
  const accepted=choose(g);
  const declined=choose(g,1);
  expect(accepted.players.slice(0,2).map(p=>p.hand.length)).toEqual([1,1]);
  expect(declined.players.slice(0,2).map(p=>p.hand.length)).toEqual([1,0]);
  expect(accepted.prompt?.kind).toBe("play");
  expect(accepted.ruleMarks).toEqual([{owner:0,id:501}]);
  expect(legalActions(accepted).some(a=>a.type==="activate")).toBe(false);
  expect(()=>authorize(project(accepted),command({...use,at:accepted.revision}))).toThrow();
  const before=project(initial), next=project(g);
  expect(()=>certify(before,{...next,book:[]},command(use))).toThrow();
  expect(()=>certify(before,{...next,flags:[]},command(use))).toThrow();
  expect(end(accepted).ruleMarks).toEqual([]);
});

test("mutual signals cannot re-enter the same key and a later sibling may trigger it again",()=>{
  const defs: Definition[] = [
    {...active,body:sequence(signal("A"),signal("A"),log)},
    {id:510,title:"甲",point:"signal/A",bindTo:seat(0),body:sequence(log,signal("B"))},
    {id:511,title:"乙",point:"signal/B",bindTo:seat(1),body:sequence(log,signal("A"))},
  ];
  const g=invoke(setup([],defs));
  expect(events(g)).toEqual(["甲","乙","甲","乙","发令"]);
  expect(g.stack.some(e=>e.kind==="bus")).toBe(false);
  const last=g.journal[g.journal.length-1];
  expect(last).toBe("finish");
});

test("a frozen window omits invalidated listeners without admitting newly valid ones",()=>{
  const g=setup([],[
    {id:520,point:"end",bindTo:seat(0),title:"高",priority:100,body:sequence(hurt,log)},
    {id:521,point:"end",bindTo:seat(0),title:"低",priority:1,body:when({injured:self},log)},
    {id:522,point:"end",bindTo:seat(0),title:"下次",requireAll:[{injured:self}],body:log},
    {id:523,point:"end",bindTo:seat(1),title:"失效",requireAll:[{living:{who:seat(3)}}],body:log},
    {id:524,point:"end",bindTo:seat(0),title:"移出",body:actOn({loseMaxHp:{who:seat(3),n:4}})},
    {id:525,point:"end",bindTo:seat(0),title:"最后",later:true,priority:999,body:log},
    {id:526,point:"end",bindTo:seat(2),title:"常规",body:log},
  ]);
  const next=end(g);
  expect(events(next)).toEqual(["高","低","常规","最后"]);
  expect(next.journal.some(x=>typeof x==="object" && "step" in x && "automatic" in x.step.label &&
    "omitted" in x.step.label.automatic.note && x.step.label.automatic.note.omitted.key.id===523)).toBe(true);
});

test("authority, delta and fixed limits are independent of registration order",()=>{
  const defs:Definition[]=[
    {id:530,title:"牌",bindTo:seat(0),layer:"card",priority:300,point:"@distance",replace:{set:{n:9}}},
    {id:531,title:"技",bindTo:seat(3),priority:-10,point:"@distance",replace:{set:{n:4}}},
    {id:532,title:"修正",bindTo:seat(1),point:"@distance",replace:{add:{n:-1}}},
    {id:533,title:"下限",bindTo:seat(4),layer:"equipment",point:"@distance",replace:{floor:{n:20}}},
    {id:534,title:"锁定",bindTo:seat(2),priority:20,point:"@distance",replace:{fix:{n:2}}},
  ];
  const v=snapshot(setup([])), e=queryEvent("@distance",0,2,2);
  const rules=readPack(definePack(defs)).rules;
  const result=modify(rules,v,e,1,65535);
  expect(result.result).toBe(2);
  expect(result.keys.map(k=>k.id)).toEqual([534,532,531,533,530]);
  expect(modify([...rules].reverse(),v,e,1,65535)).toEqual(result);
  expect(modify(rules.slice(0,3),v,e,1,65535).result).toBe(3);
  expect(agenda(rules,v,e)).toEqual([]);
});

test("distance changes are shared by command enumeration and identity authorization",()=>{
  const g=setup([["杀"]],[active,{id:541,title:"近身",point:"@distance",bindTo:"actor",requireAll:[{marked:{n:501}}],
    replace:{add:{n:-100}}}]);
  expect(distance(g,0,2)).toBe(2);
  const next=invoke(g);
  expect(distance(next,0,2)).toBe(1);
  expect(play(next,"杀",2).players[2].hp).toBe(3);
});

test("a cancelled wine consumes the opportunity without stranding a pending reservation",()=>{
  const g=play(setup([["酒","酒"]],[{id:542,title:"禁酒",point:"@target",bindTo:"actor",
    requireAll:[{isCard:{name:"酒"}}],replace:{fix:{n:0}}}]),"酒");
  expect(g.modes).toEqual([0,6]);
  expect(g.turn).toMatchObject({wine:false,drank:true,pending:false});
  expect(g.resolving).toEqual([]);
  expect(legalActions(g).some(a=>a.type==="play")).toBe(false);
});

test("a rescue closed by healing cannot shadow a new rescue of the same patient",()=>{
  const g=setup([["杀","桃"]],[{id:543,title:"重入求救",point:"濒死",bindTo:"actor",
    body:sequence(actOn({heal:{who:"actor",n:1}}),hurt)}]);
  g.players[1].hp=1;
  const wait=play(g,"杀",1);
  expect(wait.prompt).toMatchObject({kind:"rescue",target:1});
  expect(project(wait).windows.filter(w=>w.kind===1)).toHaveLength(1);
});

test("same-id save substitution fails but presentation-only edits are inert",()=>{
  const make=(defs:Definition[])=>({...identity(5),rulePack:definePack(defs)});
  const cfg=make([active,reaction]);
  let m=newMatch(cfg,1);
  while(m.state.draft) m=submit(m,legalActions(m.state)[0]);
  m=submit(m,legalActions(m.state).find(a=>a.type==="activate")!);
  const save=encode(m);
  const renamed=restore(make([{...reaction,title:"新文案"},active]),save);
  expect(renamed.state.prompt).toMatchObject({kind:"pick",title:"新文案"});
  expect(renamed.state.journal).toEqual(m.state.journal);
  expect(()=>restore(make([{...active,body:draw},reaction]),save)).toThrow();
});

test("a data-only physical card can solicit the target then return to the interrupted play",()=>{
  const pack=JSON.parse(definePack([
    {id:550,title:"试锋",point:"卡牌效果",bindTo:{card:{name:"试锋"}},
      body:sequence(signal("回应"),actOn({damage:{who:"target",n:1,element:"fire"}}))},
    {id:551,title:"迎击",point:"signal/回应",bindTo:"target",body:askOwner(draw)},
    {id:552,title:"坚守",point:"@damage",bindTo:{general:{name:"乙"}},requireAll:[{isTarget:self}],replace:{fix:{n:0}}},
  ]));
  const table={id:"test",version:1,initialHand:1,drawCount:0,pack,
    seats:[{name:"甲",team:0,hp:4},{name:"乙",team:1,hp:4}],
    cards:[{name:"试锋",aim:"other",copies:[1,2,3].map(rank=>({rank,suit:"♠"}))}]};
  const scenario=readTable(JSON.stringify(table));
  const g=createGame(scenario,1);
  const wait=act(g,legalActions(g).find(a=>a.type==="play")!);
  expect(wait.prompt).toMatchObject({kind:"pick",title:"迎击",actor:1});
  const final=choose(wait);
  expect(final.players[1].hp).toBe(4);
  expect(final.players[1].hand).toHaveLength(2);
  expect(final.discardPile).toHaveLength(1);
  expect(final.prompt).toMatchObject({kind:"play",actor:0});
  expect(()=>readTable(JSON.stringify({...table,cards:[{name:"未知",aim:"other",copies:[{rank:4,suit:"♠"}]}]}))).toThrow();
});
