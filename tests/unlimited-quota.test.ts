import {expect,test} from "nsh/test";
import {authorize,command,project} from "../engine/kernel.ts";
import {legalActions,slashBudget} from "../engine/rules.ts";
import {cardAllowance} from "../engine/ruleset/permissions.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import type {Definition} from "../engine/ruleset/pack.ts";
import type {Edit} from "../engine/ruleset/language.ts";
import {bench} from "./lab.ts";
import {equip,hero,play,setup,take} from "./position.ts";

const cap=(replace:Edit,id=98101,priority=0):Definition=>({
  id,title:"次数约束",point:"@cardUsable",bindTo:"actor",replace,priority,
});
function forged(g:ReturnType<typeof setup>,card=g.players[0].hand[0]){
  return command({type:"play",actor:0,at:g.revision,card,target:1});
}

test("咆哮 is a removable skill-bound rule, with no native unlimited fallback",()=>{
  const g=setup([["杀"]]);hero(g,0,"张飞");
  g.turn.attacks=70000;
  expect(slashBudget(g,g.players[0]).unlimited).toBe(true);
  expect(legalActions(g).some(a=>a.type==="play")).toBe(true);
  authorize(project(g),forged(g));
  const rule=g.rules.rules.find(r=>r.id===9)!;
  expect(rule).toMatchObject({point:"@unlimitedUse",bindTo:{skill:{name:"咆哮"}},body:"skip"});
  const without={...g,rules:readPack(JSON.stringify({version:1,rules:g.rules.rules.filter(r=>r.id!==9),
    labels:g.rules.labels.filter(r=>r.id!==9)}))};
  expect(slashBudget(without,without.players[0]).unlimited).toBe(false);
  expect(legalActions(without).some(a=>a.type==="play")).toBe(false);
  expect(()=>authorize(project(without),forged(without))).toThrow();
});

test("a skill's unlimited grant stays scoped to its owner and the shared slash face",()=>{
  const g=setup([["杀"]]);hero(g,0,"张飞");hero(g,1,"关羽");
  const view=snapshot(g),face={name:"杀",family:"基本"};
  expect(cardAllowance(g.rules.rules,view,0,face,1)).toEqual({limit:null,granted:true});
  expect(cardAllowance(g.rules.rules,view,1,face,1)).toEqual({limit:1,granted:false});
  expect(cardAllowance(g.rules.rules,view,0,{name:"桃",family:"基本"},1)).toEqual({limit:1,granted:false});
  const q=setup([["杀","火杀","雷杀"]]);hero(q,0,"张飞");
  const done=play(play(play(q,"杀",1),"火杀",1),"雷杀",1);
  expect(done.turn.attacks).toBe(3);
  expect(done.players[1].hp).toBe(1);
});

test("unlimited use respects the strongest zero cap and ordinary use prohibitions",()=>{
  const lower=[cap({set:{n:65535}},98102),cap({add:{n:65535}},98103),cap({floor:{n:65535}},98104)];
  const g=setup([["杀"]],[cap({fix:{n:0}},98101,100),...lower]);hero(g,0,"张飞");
  expect(slashBudget(g,g.players[0])).toMatchObject({limit:0,unlimited:false});
  expect(legalActions(g).map(a=>a.type)).toEqual(["end"]);
  expect(()=>authorize(project(g),forged(g))).toThrow();
  const stop:Definition={id:98105,title:"禁用",point:"@canUse",bindTo:"actor",replace:{fix:{n:0}}};
  const banned=setup([["杀"]],[stop]);hero(banned,0,"张飞");
  expect(legalActions(banned).map(a=>a.type)).toEqual(["end"]);
  expect(()=>authorize(project(banned),forged(banned))).toThrow();
});

test("explicit setters, ceilings and fixes finitely cap an unlimited source",()=>{
  for(const replace of [{set:{n:2}},{ceiling:{n:2}},{fix:{n:2}}] as Edit[]){
    const g=setup([["杀","火杀","雷杀"]],[cap(replace)]);hero(g,0,"张飞");
    const q=play(play(g,"杀",1),"火杀",1);
    expect(q.turn.attacks).toBe(2);
    expect(legalActions(q).some(a=>a.type==="play")).toBe(false);
    expect(()=>authorize(project(q),forged(q))).toThrow();
  }
  const g=setup([["杀"]],[cap({add:{n:-65535}}),cap({floor:{n:65535}},98102)]);hero(g,0,"张飞");
  expect(slashBudget(g,g.players[0]).unlimited).toBe(true);
  expect(cardAllowance(g.rules.rules,snapshot(g),0,{name:"杀",family:"基本"},1)).toEqual({limit:null,granted:true});
});

test("a binary unlimited-use prohibition cannot be reopened by a weaker skill setter",()=>{
  const stop:Definition={id:98106,title:"禁无限",point:"@unlimitedUse",bindTo:"actor",
    priority:100,replace:{fix:{n:0}}};
  const g=setup([["杀","杀"]],[stop]);hero(g,0,"张飞");
  const q=play(g,"杀",1);
  expect(slashBudget(q,q.players[0])).toMatchObject({limit:1,unlimited:false});
  expect(legalActions(q).some(a=>a.type==="play")).toBe(false);
  expect(()=>authorize(project(q),forged(q))).toThrow();
  for(const replace of [{set:{n:2}},{add:{n:1}}] as Edit[])
    expect(()=>definePack([{...stop,replace}])).toThrow();
});

test("司敌 reduces finite allowance while explicit zero caps still bind 咆哮",()=>{
  for(const name of ["关羽","张飞"]){
    const g=setup([["杀"]]);hero(g,0,name);g.turn.flags.push("sidi/1642");
    expect(legalActions(g).some(a=>a.type==="play")).toBe(name==="张飞");
    if(name==="张飞")authorize(project(g),forged(g));
    else expect(()=>authorize(project(g),forged(g))).toThrow();
  }
  const g=setup([["杀"]],[cap({fix:{n:0}})]);hero(g,0,"张飞");g.turn.flags.push("sidi/1642");
  expect(legalActions(g).some(a=>a.type==="play")).toBe(false);
  expect(()=>authorize(project(g),forged(g))).toThrow();
  const restored=setup([["杀","杀"]],[cap({add:{n:1}})]);hero(restored,0,"关羽");restored.turn.flags.push("sidi/1642");
  const used=play(restored,"杀",1);
  expect(used.turn.attacks).toBe(1);
  expect(used.modes).toEqual([2]);
  expect(legalActions(used).some(a=>a.type==="play")).toBe(false);
});

test("paid equipment loses both native and declarative unlimited-use authority",()=>{
  const source:Definition={id:98107,title:"武器无限",point:"@unlimitedUse",
    bindTo:{equipment:{name:"朱雀羽扇"}},replace:{set:{n:1}}};
  const g=setup([["杀"]],[source]);hero(g,0,"关羽");equip(g,0,"朱雀羽扇");
  const q=play(g,"杀",1),id=q.players[0].equipment.weapon!;
  expect(slashBudget(q,q.players[0]).unlimited).toBe(true);
  expect(slashBudget(q,q.players[0],id).unlimited).toBe(false);
  expect(legalActions(q).some(a=>a.type==="play" && a.card===id)).toBe(false);
  const action=command({type:"play",actor:0,at:q.revision,card:id,as:"杀",target:1});
  expect(()=>authorize(project(q),action)).toThrow();
  const native=setup([["杀"]]);hero(native,0,"关羽");
  const crossbow=take(native,"诸葛连弩","♦");native.players[0].equipment.weapon=crossbow;
  const used=play(native,"杀",1);
  expect(slashBudget(used,used.players[0]).unlimited).toBe(true);
  expect(slashBudget(used,used.players[0],crossbow).unlimited).toBe(false);
  expect(()=>authorize(project(used),command({type:"play",actor:0,at:used.revision,card:crossbow,as:"杀",target:1}))).toThrow();
});

test("training recomputes the skill source after hiding, withholding and silence",()=>{
  const g=bench(["张飞","关羽"],[["杀"]]),p=g.players[0];
  expect(slashBudget(g,p).unlimited).toBe(true);
  p.silenced=true;expect(slashBudget(g,p).unlimited).toBe(false);p.silenced=false;
  p.concealed=true;expect(slashBudget(g,p).unlimited).toBe(false);p.concealed=false;
  p.withheld="咆哮";expect(slashBudget(g,p).unlimited).toBe(false);delete p.withheld;
  p.pressure=1;expect(slashBudget(g,p).unlimited).toBe(true);delete p.pressure;
  expect(slashBudget(g,p).unlimited).toBe(true);
});
