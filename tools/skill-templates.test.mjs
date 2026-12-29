import assert from "node:assert/strict";
import {test} from "node:test";
import {catalogHero} from "../content/hero-catalog.ts";
import {builtinSkillLibrary} from "../content/skill-library.ts";
import {wuSkillLibrary,wuBan} from "../content/wu-skill-library.ts";
import {basePack} from "../engine/generated.ts";
import {testGuard} from "../engine/ruleset/core.ts";
import {compileProgram,programSize} from "../engine/skill-dsl/compiler.ts";
import {compileSkillLibrary} from "../engine/skill-dsl/library.ts";
import {compilerLimits as limits} from "../engine/skill-dsl/language.ts";
import {expandTemplates} from "../engine/skill-dsl/templates.ts";

const compile=lib=>compileSkillLibrary(JSON.stringify(lib));
const invoke=body=>({invoke:{body}});
const draw=who=>({act:{effect:{draw:{who,n:1}}}});
const announce={act:{effect:"announce"}};
const template=(start=1,n=2)=>({forCards:{
  cases:Array.from({length:n},(_,i)=>({id:start+i,name:"card-"+i})),
  rule:{point:"prepare",bindTo:{skill:{name:"example"}},order:{layer:0,priority:0,later:false},
    requireAll:[{isActor:{who:"owner"}}],replace:null,body:invoke(draw("owner"))},
}});
const library=rules=>({version:2,heroes:[{versionKey:"example-v2",runtimeName:"example",skills:[{
  key:"example",title:"example",source:{url:"https://github.com/Hubujiu/OpenSha",revision:null},rules,
}]}]});

test("installed templates preserve the Lean rules and all four extension clauses",()=>{
  const stock=compile(builtinSkillLibrary);
  assert.deepEqual(stock.pack.rules,basePack.rules.filter(r=>r.id!==5));
  const wu=compile(wuSkillLibrary);
  assert.deepEqual(wu.pack.rules,JSON.parse(catalogHero(wuBan).identity.rulePack).rules);
  assert.deepEqual(wu.heroes[0].skills[0].ruleIds,[134081,134082,134083,134084]);
});

test("invoke announces only on acceptance and inherits the lexical seat",()=>{
  const bound=draw({seat:{index:3}});
  assert.deepEqual(compileProgram({forSeats:{seats:[3],body:invoke(draw("target"))}}),
    {ask:{yes:{seq:{first:announce,rest:bound}},no:"skip"}});
  assert.deepEqual(compileProgram(invoke("skip")),{ask:{yes:announce,no:"skip"}});
  const balanced=n=>n===1?announce:{batch:{items:[balanced(Math.floor(n/2)),balanced(Math.ceil(n/2))]}};
  assert.equal(programSize(compileProgram(invoke(balanced(126)))),255);
  assert.throws(()=>compileProgram(invoke(balanced(127))),/lowered program budget/);
});

test("the 48-level pack limit applies even to discarded expansions",()=>{
  const batch=n=>({batch:{items:Array(n).fill(announce)}});
  const ctx={id:1,point:"prepare"};
  assert.equal(programSize(compileProgram(batch(48),ctx)),95);
  const deep=batch(49);
  for(const body of [
    deep,{repeat:{count:0,body:deep}},{forSeats:{seats:[],body:deep}},
    {choose:{cases:[{test:{any:{items:[]}},body:deep}],otherwise:"skip"}},
    {branch:{test:{all:{items:[]}},yes:"skip",no:{ask:{yes:batch(48),no:"skip"}}}},
  ]){
    assert.throws(()=>compileProgram(body),/lowered program depth/);
    const t=template(1,1);
    t.forCards.rule.body=body;
    assert.throws(()=>compile(library([t])),/lowered program depth/);
  }
});

test("invoke checks the window and every nested operation in discarded branches",()=>{
  const hidden=body=>({repeat:{count:0,body}});
  for(const body of [
    hidden({invoke:{body:"skip",no:"skip"}}),hidden({invoke:{}}),
    hidden(invoke({act:{effect:{mark:{n:2}}}})),
    {branch:{test:{all:{items:[]}},yes:"skip",no:invoke({host:{}})}},
  ])assert.throws(()=>compileProgram(body,{id:1,point:"prepare"}));
  for(const point of ["discard","出牌阶段结束时"])
    assert.throws(()=>compileProgram(hidden(invoke("skip")),{id:1,point}));
});

test("card cases preserve source order, shared guards and the ordinary rule compiler",()=>{
  const t=template(41);
  t.forCards.cases.reverse();
  const before=structuredClone(t),common=t.forCards.rule;
  const rows=t.forCards.cases.map(({id,name})=>({id,...common,
    requireAll:[...common.requireAll,{isCard:{name}}]}));
  const plain={id:43,...common};
  assert.deepEqual(expandTemplates([t,plain]),[...rows,plain]);
  const compiled=compile(library([t,plain]));
  assert.deepEqual(compiled,compile(library([...rows,plain])));
  assert.deepEqual(compiled.heroes[0].skills[0].ruleIds,[42,41,43]);
  assert.deepEqual(t,before);
  // This marker belongs to the first case only. Even an unused marker in
  // the second expansion must be checked against that case's own id.
  common.body={repeat:{count:0,body:{act:{effect:{mark:{n:42}}}}}};
  assert.throws(()=>compile(library([t])),/foreign marker/);
  common.body="skip";
  common.bindTo.skill.name="different";
  assert.throws(()=>compile(library([t])),/foreign skill binding/);
});

test("match scope requires a surviving mark owned by every expanded rule",()=>{
  const t=template(41,1),r=t.forCards.rule;
  const mark={act:{effect:{mark:{n:41}}}};
  r.body=invoke(mark);
  const rule=()=>compile(library([t])).pack.rules[0];
  assert.equal(Object.hasOwn(rule(),"markScope"),false);
  r.markScope="match";
  assert.equal(rule().markScope,"match");
  t.forCards.cases.push({id:42,name:"second"});
  assert.throws(rule,/foreign marker/);
  t.forCards.cases.pop();
  for(const body of ["skip",invoke(draw("owner")),{repeat:{count:0,body:mark}}]){
    r.body=body;
    assert.throws(rule,/mark scope/);
  }
  r.body=invoke(mark);
  r.markScope="other";
  assert.throws(rule,/mark scope/);
});

test("wrapping a program in a template preserves the original body depth budget",()=>{
  const t=template(1,1),r=t.forCards.rule;
  r.body=announce;
  for(let i=0;i<31;i++)r.body={batch:{items:[r.body]}};
  for(const row of [t,{id:1,...r}]){
    assert.deepEqual(compile(library([row])).pack.rules[0].body,announce);
  }
});

test("card templates reject empty, ambiguous and malformed data before expansion",()=>{
  for(const edit of [
    (p,t)=>t.unknown=0,p=>p.id=42,p=>p.rule.id=1,p=>p.rule.unexpected=true,
    p=>p.cases=[],p=>p.cases[0].unknown=1,p=>p.cases[0].id=1.5,p=>p.cases[0].id=0,
    p=>p.cases[0].id=2147483648,p=>p.cases[0].name="",p=>p.cases[0].name="a".repeat(81),
    p=>p.cases[1].id=1,p=>p.cases[1].name="card-0",p=>p.rule.requireAll=Array(32).fill("plainTurn"),
  ]){
    const t=template();
    edit(t.forCards,t);
    assert.throws(()=>expandTemplates([t]),/Invalid skill DSL/,String(edit));
  }
  const t=template();
  assert.throws(()=>expandTemplates([t,{id:2,...t.forCards.rule}]),/duplicate rule/);
  let read=false;
  Object.defineProperty(t.forCards.cases[0],"name",{get(){read=true;return "oops";}});
  assert.throws(()=>expandTemplates([t]));
  const rows=Object.defineProperty([],"0",{get(){read=true;return t;}});
  assert.throws(()=>expandTemplates(rows));
  assert.equal(read,false);
});

test("card cases and total expanded rules have independent limits",()=>{
  const n=limits.cardCases;
  assert.throws(()=>expandTemplates([template(1,n+1)]));
  const rows=Array.from({length:limits.rules/n},(_,i)=>template(1+i*n,n));
  assert.equal(expandTemplates(rows).length,limits.rules);
  assert.throws(()=>expandTemplates([...rows,template(limits.rules+1,1)]),/rule budget/);
});

const chooseSeat=(test,n)=>compileProgram({firstSeat:{
  seats:Array.from({length:n},(_,i)=>i),test,body:draw("target"),otherwise:"skip",
}},{id:1,point:"prepare"});
const candidate={alive:true,hp:1,cap:3,hand:2,linked:true,skills:["ready"]};
function selected(body,people){
  while(body!=="skip"&&"branch" in body){
    const {test,yes,no}=body.branch;
    body=testGuard({people},{actor:1},{owner:1,id:1},test)?yes:no;
  }
  return body;
}

test("firstSeat handles ten life-aware candidates and five compound filters within the node budget",()=>{
  for(const guard of [{living:{who:"target"}},{injured:{who:"target"}},{hasSkill:{who:"target",name:"ready"}}]){
    const plan=chooseSeat(guard,10);
    assert.equal(programSize(plan),21);
    const dead={...candidate,alive:false};
    assert.deepEqual(selected(plan,[...Array(9).fill(dead),candidate]),draw({seat:{index:9}}));
    assert.equal(selected(plan,Array(10).fill(dead)),"skip");
  }
  const plan=chooseSeat({all:{items:[{handAtLeast:{who:"target",n:2}},
    {all:{items:[{injured:{who:"target"}}]}}]}},5);
  assert.equal(programSize(plan),125);
  assert.deepEqual(selected(plan,[{...candidate,hand:1},{...candidate,alive:false},
    {...candidate,hp:3},candidate,candidate]),draw({seat:{index:3}}));
});

test("unrelated guards never waive candidate life checks or hide invalid leaves",()=>{
  const injured={injured:{who:"target"}},linked={linked:{who:"target"}};
  for(const guard of [linked,{handAtLeast:{who:"target",n:1}},{injured:{who:"owner"}},
    {any:{items:[injured,linked]}},{not:{test:injured}}]){
    const plan=chooseSeat(guard,2);
    const alive={...candidate,hp:guard.not?3:1};
    assert.deepEqual(selected(plan,[{...candidate,alive:false},alive]),draw({seat:{index:1}}));
  }
  for(const guard of [{living:{who:"target",unknown:true}},{hasSkill:{who:"target"}},
    {all:{items:[injured,{native:{}}]}},{all:{items:[injured,{linked:{who:"unknown"}}]}}])
    assert.throws(()=>chooseSeat(guard,1));
});

test("the library budget includes nested empty work repeated across template cases",()=>{
  const row=template(1,6);
  let body="skip";
  for(let i=0;i<4;i++)body={forSeats:{seats:Array.from({length:10},(_,s)=>s),body}};
  row.forCards.rule.body=body;
  assert.equal(compileProgram(body),"skip");
  assert.throws(()=>compile(library([row])),/library expansion budget/);
  // The failure cannot poison the next independent compilation.
  assert.equal(compile(library([template()])).pack.rules.length,2);
});
