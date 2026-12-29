import assert from "node:assert/strict";
import test from "node:test";
import {mission,missionTable,missionLibrary,markOnce,own} from "./mission-scenario.mjs";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {compileSkillLibrary} from "../engine/skill-dsl/library.ts";
import {matchMarkTrace,matchMarks,registeredMark} from "../engine/ruleset/marks.ts";
import {readPack,programId,definePack} from "../engine/ruleset/pack.ts";
import {newMatch,submit,trySubmit,encode,restore} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {checkState} from "../engine/invariants.ts";

const end=m=>submit(m,legalActions(m.state).find(a=>a.type==="end"));
const answer=(m,i)=>submit(m,legalActions(m.state)[i]);
const key=(owner,id)=>({owner,id});
const ids=(m,seat)=>m.state.ruleMarks.filter(k=>k.owner===seat).map(k=>k.id);
const act=effect=>({act:{effect}});
const draw=who=>act({draw:{who,n:1}});
const compile=plan=>compileSkillLibrary(JSON.stringify(missionLibrary(plan)));
const events=m=>m.state.events.filter(e=>e.type==="skill"&&e.name==="出使");

test("turn and match marks require distinct reviewed capabilities",()=>{
  const {capabilities}=compile(mission);
  assert(capabilities.includes("mark.persist"));
  assert(!capabilities.includes("mark.write"));
  const mixed=compileSkillLibrary(JSON.stringify(missionLibrary(mission,[markOnce(40)])));
  assert.deepEqual(mixed.capabilities.filter(c=>c.startsWith("mark.")),["mark.persist","mark.write"]);
});

test("matched milestones survive both turns, reward suspension, decline and cold recovery",()=>{
  const mode=missionTable(mission,[markOnce(40)]);
  const first=newMatch(mode,123);
  assert.deepEqual(ids(first,0),[40,31]);
  assert.deepEqual(ids(first,1),[]);
  const second=end(first);
  assert.deepEqual(ids(second,0),[31]);
  assert.deepEqual(ids(second,1),[40,31]);
  const waiting=end(restore(mode,encode(second)));
  assert.equal(waiting.state.prompt.kind,"pick");
  assert.equal(waiting.state.prompt.actor,0);
  assert.deepEqual(ids(waiting,0),[33,32,31]);
  assert.deepEqual(ids(waiting,1),[31]);
  const save=encode(waiting),offer=legalActions(waiting.state)[0];
  assert.equal(trySubmit(waiting,{...offer,actor:1}).accepted,false);
  assert.equal(encode(waiting),save);
  const accept=answer(restore(mode,save),0),decline=answer(waiting,1);
  assert.equal(trySubmit(accept,offer).accepted,false);
  assert.equal(accept.state.players[0].hand.length-decline.state.players[0].hand.length,3);
  assert.equal(events(accept).length,1);assert.equal(events(decline).length,0);
  assert.deepEqual(ids(accept,0),[40,33,32,31]);
  assert.deepEqual(ids(decline,0),ids(accept,0));
  for(const m of [accept,decline]){
    const other=end(m);
    assert.equal(other.state.prompt.actor,1);
    assert.deepEqual(ids(other,1),[33,32,31]);
    const later=end(answer(other,1));
    assert.equal(later.state.turn.number,5);
    assert.equal(later.state.prompt.kind,"play");
    assert.deepEqual(ids(later,0),[40,33,32,31]);
    assert.equal(events(later).length,events(m).length);
    const restored=restore(mode,encode(later));
    assert.deepEqual(restored.state,later.state);
    checkState(restored.state);
  }
});

test("same-event tie uses declared priority, with no second terminal or later reward",()=>{
  const plan={...mission,precedence:"failure"};
  const mode=missionTable(plan);
  const failed=end(end(newMatch(mode,123)));
  assert.deepEqual(ids(failed,0),[34,32,31]);
  assert.equal(failed.state.prompt.kind,"play");
  assert.equal(events(failed).length,1);
  const later=end(answer(end(failed),1));
  assert.deepEqual(ids(later,0),[34,32,31]);
  assert.equal(events(later).length,1);
  assert.throws(()=>restore(missionTable(mission),encode(failed)),/Different rule pack/);
});

test("a failure before completion prevents outstanding steps in future windows",()=>{
  const plan={...mission,failure:{...mission.failure,when:own}};
  const mode=missionTable(plan);
  let m=newMatch(mode,123);
  for(let turn=1;turn<=5;turn++){
    assert.deepEqual(ids(m,0),[34,31]);
    assert.equal(m.state.prompt.kind,"play");
    if(turn>1)assert.deepEqual(ids(m,1),[34,31]);
    m=end(restore(mode,encode(m)));
  }
  assert.equal(events(m).length,2);
});

test("simultaneous milestones keep source order even when IDs run backwards",()=>{
  const plan={...mission,order:"any",steps:mission.steps.toReversed(),
    success:{...mission.success,body:"skip"}};
  const m=newMatch(missionTable(plan),123);
  assert.deepEqual(ids(m,0),[33,31,32]);
  assert.deepEqual(ids(m,1),[]);
});

test("any-order steps can complete at one opening, with no repeated payment during a nested gain",()=>{
  const plan={...mission,order:"any",
    success:{...mission.success,body:{batch:{items:[act("announce"),draw("owner")]}}},
    failure:{...mission.failure,point:"获得牌后",when:own}};
  // The trigger may also see opening draws. Require the actual terminal
  // marker as an extra condition to exercise the nested attempt only.
  plan.failure.when={all:{items:[own,{marked:{n:33}}]}};
  const mode=missionTable(plan);
  const m=newMatch(mode,123);
  assert.deepEqual(ids(m,0),[33,32,31]);
  assert.deepEqual(ids(m,1),[]);
  assert.equal(events(m).length,1);
  assert.equal(m.state.players[0].hand.length,3);
  const later=end(end(m));
  assert.deepEqual(ids(later,0),[33,32,31]);
  assert.equal(events(later).length,2);
});

test("a scoped mark must have a real writer, must retain its owner and changes pack identity",()=>{
  const base={id:71,title:"记录",point:"end",bindTo:"actor",body:act({mark:{n:71}})};
  const local=readPack(definePack([base])),global=readPack(definePack([{...base,markScope:"match"}]));
  assert.equal(Object.hasOwn(local.rules[0],"markScope"),false);
  assert.notEqual(programId(local),programId(global));
  assert.deepEqual(matchMarks(local.rules,[key(1,71)]),[]);
  assert.deepEqual(matchMarks(global.rules,[key(1,71),key(0,71)]),[key(1,71),key(0,71)]);
  assert.equal(registeredMark(global.rules,72),false);
  for(const markScope of [null,false,1,"turn","Match",{},["match"]]){
    assert.throws(()=>readPack(JSON.stringify({...local,rules:[{...local.rules[0],markScope}]})));
  }
  for(const body of ["skip",draw("owner"),act({mark:{n:72}})])
    assert.throws(()=>definePack([{...base,body,markScope:"match"}]));
  assert.throws(()=>definePack([{...base,point:"@target",replace:{fix:{n:1}},body:"skip",markScope:"match"}]));
});

test("audit replay rejects foreign execution, lost, reordered and transiently fabricated marks",()=>{
  const book=compile(mission).pack.rules,k=key(0,31),other=key(1,31);
  const exec=(key,n=key.id)=>({step:{label:{automatic:{note:{execute:{key,effect:{mark:{n}}}}}}}});
  const a=exec(k),b=exec(other);
  const valid=(before,events,after)=>matchMarkTrace(book,2,before,events,after);
  assert.ok(valid([],[a,b,a],[other,k]));
  assert.ok(valid([k],[b],[other,k]));
  assert.equal(valid([k],[],[]),false);
  assert.equal(valid([],[a,b],[k,other]),false);
  assert.equal(valid([],[a],[other]),false);
  assert.equal(valid([],[exec(k,32)],[k]),false);
  assert.equal(valid([],[exec(key(0,700))],[]),false);
  assert.equal(valid([],[exec(key(2,31))],[]),false);
  for(const obs of [{begin:{initial:{marks:[other]}}},{query:{view:{marks:[other]}}},{output:{view:{marks:[other]}}}])
    assert.equal(valid([],[a,obs],[k]),false);
});

test("empty, unbounded, ambiguous and unowned missions fail before issuing a pack",()=>{
  for(const change of [
    p=>p.steps=[],p=>p.steps=Array.from({length:17},(_,i)=>({...p.steps[0],id:100+i})),
    p=>p.steps[0].id=p.failure.id,p=>p.success.id=p.failure.id,p=>p.success.id=-1,p=>p.order="rng",
    p=>p.precedence="simultaneous",p=>p.success.extra=true,p=>p.failure.point="unknown",
    p=>p.steps[1].point="主动发动",p=>p.steps[0].point="@cardName",
    p=>p.steps[0].when={grant:{}},p=>p.steps[0].body="skip",
    p=>p.failure.body=act({mark:{n:31}}),p=>p.success.body={repeat:{count:0,body:act({callback:"x"})}},
  ]){
    const copy=structuredClone(mission);
    change(copy);
    assert.throws(()=>compile(copy));
  }
  assert.throws(()=>missionTable(mission,[markOnce(31)]));
});

test("ordered branches choose the first live candidate and preserve an enclosing target on fallback",()=>{
  const first={firstSeat:{seats:[2,1,0],test:{not:{test:{isActor:{who:"target"}}}},
    body:draw("target"),otherwise:draw("target")}};
  const nested=compileProgram({forSeats:{seats:[3],body:first}});
  const target=i=>({seat:{index:i}});
  assert.deepEqual(nested.branch.test,{living:{who:target(2)}});
  assert.deepEqual(nested.branch.yes.branch.no,draw(target(2)));
  assert.deepEqual(nested.branch.no.branch.yes.branch.no,draw(target(1)));
  assert.deepEqual(nested.branch.no.branch.no.branch.no,draw(target(3)));
  const plan={...mission,order:"any",success:{...mission.success,body:{
    choose:{cases:[{test:own,body:first},{test:own,body:draw("owner")}],otherwise:"skip"},
  }}};
  assert.deepEqual(newMatch(missionTable(plan),123).state.players.map(p=>p.hand.length),[2,2]);
});

test("numeric scaling makes a single bounded command from a public measurement",()=>{
  const from={hand:{who:"owner"}};
  for(const [measure,offset,cap,total] of [[from,1,3,2],[from,-2,3,0],[{hp:{who:"owner"}},-2,4,4],
    ["amount",2,3,2],[{hp:{who:{seat:{index:9}}}},2,3,0]]){
    const plan={...mission,order:"any",success:{...mission.success,body:{
      scale:{from:measure,cap,offset,who:"owner",op:"draw"},
    }}};
    const m=newMatch(missionTable(plan),123);
    assert.equal(m.state.players[0].hand.length,2+total);
    const calls=m.state.journal.flatMap(o=>o?.step?.label?.automatic?.note?.execute?.effect?.draw??[]);
    assert.deepEqual(calls,total?[{who:"owner",n:total}]:[]);
  }
});

test("every inactive variant is validated and counts toward expansion budgets",()=>{
  const scale={from:"amount",cap:2,offset:0,who:"owner",op:"draw"};
  const first={seats:[1],test:own,body:"skip",otherwise:"skip"};
  for(const body of [
    {scale:{...scale,cap:0}},{scale:{...scale,cap:17}},{scale:{...scale,offset:1.5}},
    {scale:{...scale,from:{hand:{who:"player"}}}},{scale:{...scale,from:"secret"}},
    {scale:{...scale,op:"extraTurn"}},{scale:{...scale,owner:1}},
    {firstSeat:{...first,seats:[]}},{firstSeat:{...first,seats:[1,1]}},{firstSeat:{...first,seats:[10]}},
    {firstSeat:{...first,otherwise:act({code:"bad"})}},
    {choose:{cases:[],otherwise:"skip"}},
    {choose:{cases:[{test:own,body:"skip"},{test:own,body:{call:{}}}],otherwise:"skip"}},
    {repeat:{count:16,body:{scale:{...scale,cap:16}}}},
  ])assert.throws(()=>compileProgram({repeat:{count:0,body}}));
});
