import test from "node:test";
import assert from "node:assert/strict";
import {skillEvents} from "../content/skill-events.ts";
import {heroSkillBindings} from "../content/hero-skill-bindings.ts";
import {compileEvents} from "../engine/skill-dsl/events.ts";
import {eventPrograms,eventRules,enabled,turnBonus,nextPoint,branchPlan,bundles,startEvent,eventChoice} from "../engine/atomic/events.ts";
import {retrial} from "../engine/atomic/queries.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../engine/match.ts";
import {unifiedIdentity} from "../standard/unified-identity.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {project} from "../engine/kernel.ts";

test("closed trigger trees bind exact program identity, source, price and continuations",()=>{
  assert.deepEqual(compileEvents(structuredClone(skillEvents)),eventPrograms);
  for(const row of eventPrograms){
    assert(Object.isFrozen(row.blocks)&&Object.isFrozen(row.body[0]));
    const declarations=heroSkillBindings.find(h=>h.versionKey===row.versionKey)?.skills;
    assert(declarations?.some(s=>s.key===row.key&&s.dslRuleIds.includes(row.id)));
    assert.deepEqual(eventRules([row.key],row.point),[row]);
    assert.deepEqual(eventRules([row.key+"/different"],row.point),[]);
  }
  function reject(key,mutate){
    const source=structuredClone(skillEvents.find(r=>r.key===key));
    mutate(source.body[0],source);
    assert.throws(()=>compileEvents([source]),/Invalid skill DSL/);
  }
  assert.throws(()=>compileEvents([skillEvents[0],skillEvents[0]]),/identity/);
  reject("突袭",o=>o[3][3]=5);
  reject("突袭",o=>o[5][1][1]="source");
  reject("观星",o=>o[5].push(["native",{kind:"draw"}]));
  reject("观星",o=>o[5][1][1]=17);
  reject("观星",o=>o[5].push(["again"]));
  reject("观星",o=>o[5].push(["nextPoint"]));
  reject("遗计",o=>o[5][1][1]=0);
  reject("遗计",o=>o[5].push(["announce"]));
  reject("反馈",o=>o[5][0][3]="discard");
  reject("反馈",o=>o[6].push(["take","source","selected","obtain"]));
  reject("奸雄",(o,a)=>a.when=[]);
  reject("天妒",o=>o[5][0][1]="costs");
  reject("铁骑",o=>o[6]=[]);
  reject("铁骑",o=>o[5][0][1]=["♠","♠"]);
  reject("流离",o=>o[5].splice(1,1));
  reject("流离",o=>o[6][0][1]="selected");
  reject("刚烈",o=>o[5][1][2][0][5][0][1]="owner");
  reject("刚烈",o=>o[5][1][2][0][5].push(["pay","source","batch"]));
  reject("洛神",o=>o[5][1][2].shift());
  reject("裸衣",o=>o[5].push(o[5][1]));
  reject("裸衣",o=>o[5][2][3]=()=>0);
});

test("effective judgement suits select the declared block and claim only in the processing window",()=>{
  for(const [key,suits,pre] of [["铁骑","♥♦",false],["刚烈","♠♣♦",false],["洛神","♠♣",true]]){
    const a=eventPrograms.find(p=>p.key===key);
    const ids=new Set();
    for(const [block,body] of a.blocks.entries())for(const [index,op] of body.entries()){
      const cursor={id:a.id,block,index,actor:0};
      if(op[0]!=="judge"){assert.throws(()=>branchPlan(cursor,"♠"),/continuation/);continue}
      for(const suit of "♠♥♣♦"){
        const hit=suits.includes(suit);
        const plan=branchPlan(cursor,suit);
        ids.add(plan.block);
        assert.equal(plan.before,hit&&pre);
        assert.equal(a.blocks[plan.block],op[hit?2:3]);
      }
    }
    assert.equal(ids.size,2);
  }
  for(const black of [true,false]){
    assert.equal(retrial(["鬼才"],"hand",black)?.value,"discard");
    assert.equal(retrial(["鬼才"],"equipment",black),undefined);
    assert.equal(retrial([],"hand",black),undefined);
  }
});

test("guarded listeners, exact price combinations and bounded repetition",()=>{
  assert.deepEqual(eventRules(["奸雄","遗计","反馈","刚烈"],"injured").filter(x=>enabled(x,false,0))
    .map(x=>x.key),["遗计"]);
  assert.deepEqual(bundles([4,1,9],1,2),[[4],[4,1],[4,9],[1],[1,9],[9]]);
  assert.deepEqual(bundles([4,1,9],2,2),[[4,1],[4,9],[1,9]]);
  assert.throws(()=>bundles([1,2],1,3),/bounds/);
  assert.equal(nextPoint(3),2);
  assert.equal(nextPoint(1),null);
  for(const face of ["slash","duel"]){
    assert.equal(turnBonus(["裸衣","裸衣"],face),1);
    assert.equal(turnBonus([],face),0);
    assert.equal(turnBonus(["裸衣/foreign"],face),0);
  }
  const g={players:[{seat:0,life:"alive",general:{skills:["遗计"]}}],stack:[]};
  assert.throws(()=>startEvent(g,{actor:0,id:300005,amount:1}),/Unowned/);
  assert.throws(()=>startEvent(g,{actor:0,id:300007,amount:0}),/subject/);
  assert.throws(()=>startEvent(g,{actor:0,id:300007,amount:1,costs:[1,1]}),/subject/);
  assert.throws(()=>eventChoice(g,{id:300007,block:2,index:1,actor:0}),/continuation/);
  assert.deepEqual(g.stack,[]);
});

test("real draw replacement can be cold-restored and emits one amount query across alternatives",()=>{
  // A five-version pool makes the draft and the active seat reproducible.
  const scenario=unifiedIdentity([679,458,1166,2017,1931].map(id=>"msgs-"+id+"-classic"));
  let match=newMatch(scenario,7);
  for(let i=0;i<500;i++){
    const g=match.state;
    if(g.prompt?.title==="裸衣")break;
    assert(g.prompt);
    match=submit(match,chooseBotAction(perspective(g,g.prompt.actor)));
  }
  const {state}=match,actor=state.prompt.actor;
  assert.equal(state.prompt.title,"裸衣");
  assert.equal(state.journal.filter(e=>e.query?.event.point==="@drawCount").length,1);
  const copy=restore(scenario,encode(match));
  assert.deepEqual(copy.state.prompt,state.prompt);
  const options=perspective(state,actor).actions;
  assert.equal(options.length,2);
  const forged=trySubmit(match,{...options[0],actor:(actor+1)%5});
  assert.equal(forged.accepted,false);
  assert.equal(forged.match,match);
  const accept=submit(copy,options[0]),decline=submit(match,options[1]);
  assert.equal(accept.state.players[actor].hand.length+1,decline.state.players[actor].hand.length);
  assert.equal(turnBonus(accept.state.turn.flags,"slash"),1);
  assert.equal(turnBonus(decline.state.turn.flags,"slash"),0);
  assert.deepEqual(project(accept.state),project(restore(scenario,encode(accept)).state));
});
