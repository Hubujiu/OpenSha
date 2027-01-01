import test from "node:test";
import assert from "node:assert/strict";
import {skillEvents} from "../content/skill-events.ts";
import {heroSkillBindings} from "../content/hero-skill-bindings.ts";
import {compileEvents} from "../engine/skill-dsl/events.ts";
import {eventPrograms,eventRules,enabled,turnBonus,nextPoint,branchPlan,bundles,startEvent,eventChoice} from "../engine/atomic/events.ts";
import {retrial} from "../engine/atomic/queries.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../engine/match.ts";
import {installedIdentity} from "../standard/unified-identity.ts";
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
  reject("遗计",o=>o[5][1][4]="showAll");
  reject("遗计",o=>o[5][1].pop());
  reject("遗计",(o,s)=>{delete s.repeat;o[5][1].pop();o[5].push(["nextPoint"]);});
  reject("遗计",o=>o[5].shift());
  reject("遗计",(_,s)=>delete s.repeat);
  reject("遗计",o=>o[6].push(["announce"]));
  reject("遗计",(o,s)=>s.body.push(["draw","owner",1,0]));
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
  const g={scenario:{id:"test"},players:[{seat:0,life:"alive",general:{skills:["遗计"]}}],stack:[]};
  assert.throws(()=>startEvent(g,{actor:0,id:300005,amount:1}),/Unowned/);
  assert.throws(()=>startEvent(g,{actor:0,id:300007,amount:0}),/subject/);
  assert.throws(()=>startEvent(g,{actor:0,id:300007,amount:1,costs:[1,1]}),/subject/);
  assert.throws(()=>eventChoice(g,{id:300007,block:2,index:1,actor:0}),/continuation/);
  assert.deepEqual(g.stack,[]);
});

test("real draw replacement can be cold-restored and emits one amount query across alternatives",()=>{
  // A five-version pool makes the draft and the active seat reproducible.
  const scenario=installedIdentity([679,458,1166,2017,1931].map(id=>"msgs-"+id+"-classic"));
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

test("qualified branches cannot borrow a profile, claim twice, or lose their settlement proof",()=>{
  const reject=(id,mutate)=>{
    const source=structuredClone(skillEvents.find(r=>r.id===id));
    mutate(source,source.body[0][5]);
    assert.throws(()=>compileEvents([source]),/Invalid skill DSL/);
  };
  reject(300012,s=>delete s.witness);
  reject(300012,s=>s.witness="bad tag");
  reject(300012,(_,b)=>b.pop());
  reject(300012,(_,b)=>b.unshift(["turnOver","owner"]));
  reject(300012,(_,b)=>b.splice(1,0,["arrangeTop",1,"constant","normal"]));
  reject(300012,s=>s.body[0][6].push(["draw","owner",1,0]));
  reject(300013,s=>delete s.title);
  reject(300013,s=>s.key="天妒");
  reject(300013,s=>s.repeat="point");
  reject(300013,(_,b)=>b[0]=["announce"]);
  reject(300014,s=>s.when=["unclaimed"]);
  reject(300014,s=>s.repeat="forever");
  reject(300014,(_,b)=>b[2][2]=17);
  reject(300014,(_,b)=>b[2][1]="equipment");
  reject(300014,(_,b)=>b[2][3]="all");
  reject(300014,(_,b)=>b[2][5]="{n} {hidden}");
  reject(300014,(_,b)=>b[2]=["nextPoint"]);
  const key="msgs-2048-classic/sk-3570";
  const g={players:[{seat:0,life:"alive",general:{skills:[key],versionKey:"msgs-2047-classic"}}],
    scenario:{id:"test",identity:{},cards:Array.from({length:10},(_,id)=>({id}))},result:null,stack:[],resolving:[8]};
  assert.throws(()=>startEvent(g,{id:300013,actor:0,revealed:8}),/owner/);
  g.players[0].general.versionKey="msgs-2048-classic";
  g.stack.push({kind:"gain",actor:0,card:8});
  startEvent(g,{id:300013,actor:0,revealed:8});
  assert.equal(g.stack.length,1);
  g.stack[0].card=9;
  startEvent(g,{id:300013,actor:0,revealed:8});
  assert.equal(g.stack.at(-1).kind,"eventChoice");
});

test("a closing offer is tied to its owner, draw supply, choice and orientation",async()=>{
  const {closingReceipt,closingWindow,closingSettlement}=await import("../engine/skill-dsl/closing.ts");
  const a=eventPrograms.find(p=>p.id===300012),tag=a.closing.tag;
  const s={owner:1,actor:1,prompt:2,phase:5,count:2,pilot:{tag},people:[{}, {general:a.versionKey,life:0}]};
  assert.equal(closingWindow(s),closingReceipt(tag));
  assert(Object.isFrozen(closingReceipt(tag)));
  for(const edit of [{actor:0},{owner:0},{phase:4},{count:3},{prompt:1},{pilot:{tag:"unknown"}},
    {people:[{},{general:"msgs-3833-classic",life:0}]},{people:[{},{general:a.versionKey,life:1}]}])
    assert.equal(closingWindow({...s,...edit}),undefined);
  for(const n of [0,1,2,3,4,162]){
    assert.deepEqual(closingSettlement(tag,true,n),[Math.min(3,n),true]);
    assert.deepEqual(closingSettlement(tag,false,n),[0,false]);
  }
  assert.throws(()=>closingSettlement("foreign",true,3));
  assert.throws(()=>closingSettlement(tag,true,-1));
});

test("per-point hand gifts revalidate physical possession, life, origin, and the remaining limit",async()=>{
  const {eventGifts}=await import("../engine/atomic/events.ts");
  const a=eventPrograms.find(p=>p.id===300014);
  const scenario=installedIdentity([2048,458,1166,2017,1931].map(id=>"msgs-"+id+"-classic"));
  let match=newMatch(scenario,13);
  while(match.state.draft){
    const g=match.state;
    match=submit(match,chooseBotAction(perspective(g,g.prompt.actor)));
  }
  const g=match.state,p=g.players.find(p=>p.general.versionKey===a.versionKey);
  const actor=p.seat;
  assert(p.hand.length>1);
  g.prompt=null;g.stack=[];
  startEvent(g,{id:a.id,actor,amount:2});
  assert.equal(g.stack.at(-2).kind,"eventStart");
  assert.equal(g.stack.at(-2).amount,1);
  eventChoice(g,g.stack.pop());
  assert.equal(g.prompt.title,"遗计 · 摸两张");
  assert.deepEqual(g.prompt.options.at(-1).steps,[]);
  const step=g.prompt.options[0].steps.at(-1);
  assert.equal(step.kind,"eventGifts");
  g.prompt=null;eventGifts(g,step);
  assert.equal(g.prompt.options.length,4*p.hand.length+1);
  assert.equal(g.prompt.options.at(-1).label,"保留");
  const first=g.prompt.options[0].steps[0],{card,target}=first.offer;
  g.prompt=null;
  const held=p.hand.slice();p.hand=p.hand.filter(id=>id!==card);
  assert.throws(()=>eventGifts(g,first),/Expired/);p.hand=held;
  g.players[target].life="dead";
  assert.throws(()=>eventGifts(g,first),/Expired/);g.players[target].life="alive";
  assert.throws(()=>eventGifts(g,{...first,offer:{card,target:actor}}),/Expired/);
  assert.throws(()=>eventGifts(g,{...first,given:2}),/Expired/);
  assert.throws(()=>eventGifts(g,{...first,given:-1}),/continuation/);
  assert.deepEqual(g.stack.map(e=>e.kind),["eventStart"]);
  eventGifts(g,first);
  assert.equal(g.stack.at(-1).origin.branchId,"gift");
  assert.deepEqual(g.stack.at(-2),{kind:"gift",actor,target,cards:[card]});
  assert.equal(g.stack.at(-3).given,1);
});

test("recipient checks run after a nested draw and use the live maximum, including the boundary",async()=>{
  const {eventCondition}=await import("../engine/atomic/events.ts");
  const a=eventPrograms.find(p=>p.id===300015);
  for(const change of [
    s=>s.body[0][3]=["button","draw",1],s=>s.body[0][5][2][2]="hand",
    s=>s.body[0][5][2][3]=[],s=>s.body[0][5][2][3][0]=["announce"],
    s=>s.body[0][6].push(["draw","recipient",1,0]),
  ]){
    const bad=structuredClone(skillEvents.find(row=>row.id===a.id));
    change(bad);
    assert.throws(()=>compileEvents([bad]),/Invalid skill DSL/);
  }
  const p={seat:0,life:"alive",general:{name:"界荀彧",versionKey:a.versionKey,skills:[a.key]}};
  const q={seat:1,life:"alive",hp:1,maxHp:4,hand:[1],general:{name:"target",skills:[]}};
  const g={players:[p,q],scenario:{id:"test",identity:{}},stack:[],result:null};
  startEvent(g,{id:a.id,actor:0,amount:1});
  eventChoice(g,g.stack.pop());
  const steps=g.prompt.options.find(o=>o.target===1).steps;
  assert.deepEqual(steps.map(e=>e.kind),["logSkill","draw","eventCondition"]);
  assert.equal(steps[1].actor,1);
  const test=steps[2];g.prompt=null;
  q.hand.push(2,3,4);
  eventCondition(g,test);assert.deepEqual(g.stack,[]);
  q.hand.pop();q.life="dead";
  eventCondition(g,test);assert.deepEqual(g.stack,[]);
  q.life="alive";
  eventCondition(g,test);
  assert.equal(g.stack.pop().origin.branchId,"bonus");
  assert.deepEqual(g.stack.pop(),{kind:"draw",actor:0,count:1});
  assert.throws(()=>eventCondition(g,{...test,recipient:2}),/Unbound/);
});

test("observed choices reject unscoped sources, out-of-order card use and forged receipts",async()=>{
  const {plans,recordFor,scheduleOp}=await import("../engine/skill-dsl/record-book.ts");
  const {recordOperations}=await import("../engine/skill-dsl/records.ts");
  const {atomicCapabilities}=await import("../engine/atomic/registry.ts");
  const [hit,loss,closing]=["actualDamage","discardLoss","closing"].map(recordFor);
  assert.equal(plans.length,3);
  for(const plan of plans){
    assert(Object.isFrozen(plan.record[6]));
    for(const op of recordOperations(plan.record))assert(atomicCapabilities.some(row=>row.operation===op));
    assert.throws(()=>startEvent({scenario:{id:"test"},players:[{}]},{id:plan.id,actor:0}),/evidence/);
  }
  assert.equal(scheduleOp(closing)[3][3],5);
  const source=plan=>structuredClone(skillEvents.find(a=>a.id===plan.id));
  for(const [plan,mutate] of [
    [hit,a=>a[1]="closing"],[loss,a=>a[2]="nonParticipants"],[loss,a=>a[6][0][2]=2],
    [hit,a=>a[6].shift()],[hit,a=>a[6].reverse()],[hit,a=>a[6].splice(2,1)],
    [hit,a=>a[6][1][1]="owner"],[hit,a=>a[6].push(["callback",()=>{}])],
    [closing,a=>a[6][0][3][3]=0],[closing,a=>a[6][0][3][3]=163],[closing,a=>a[6][0][2]="now"],
    [closing,a=>a[6][0][3][0]="run"],[loss,a=>a[6].push(["shield","recipient",1])],
  ]){
    const row=source(plan);mutate(row.body[0]);
    assert.throws(()=>compileEvents([row]),/Invalid skill DSL/,String(mutate));
  }
  const row=source(hit);
  assert.throws(()=>compileEvents([row,{...row,id:300199,key:row.versionKey+"/sk-123456"}]),/duplicate evidence/);
  assert.throws(()=>compileEvents([{...row,point:"injured"}]),/record/);
});

test("ordered hand adjustment distinguishes death, own close, foreign and later recipient turns",async()=>{
  const {boundary,handDelta,eligibleSeat,admissibleEquipment}=await import("../engine/atomic/records.ts");
  const order={target:4,turn:5,ownDone:false};
  assert.equal(boundary(order,2,2,5,true),"first");
  assert.equal(boundary(order,2,4,6,true),"wait");
  order.ownDone=true;
  assert.equal(boundary(order,2,4,5,true),"wait");
  assert.equal(boundary(order,2,3,6,true),"wait");
  assert.equal(boundary(order,2,4,6,true),"last");
  assert.equal(boundary(order,2,4,6,false),"expire");
  for(const [own,their,amount] of [[8,4,1],[7,8,-1],[6,6,0],[0,4,-4],[8,6,0]])
    assert.equal(handDelta(own,their,5),amount);
  assert.equal(eligibleSeat("nonParticipants",true,2,4,4),false);
  assert.equal(eligibleSeat("nonParticipants",true,2,null,4),true);
  assert.equal(admissibleEquipment(true,true,true,true,false,true,true),true);
  for(const i of [0,1,2,3,5,6]){
    const facts=[true,true,true,true,false,true,true];facts[i]=false;
    assert.equal(admissibleEquipment(...facts),false);
  }
});

test("a damage receiver may claim only the remaining materials without requiring any to trigger",()=>{
  const p={id:303503,key:"msgs-467-classic/sk-3503",title:"奸雄",versionKey:"msgs-467-classic",point:"injured",
    when:[],body:[["choose","owner","",["button","获得伤害牌并摸牌",1],"放弃",[
      ["announce","base"],["claim","availableCosts"],["draw","owner",1,0],
    ],[]]]};
  const [a]=compileEvents([p]);
  assert(enabled(a,false,0));
  assert(enabled(a,true,1));
  assert.deepEqual(a.body[0][5][1],["claim","availableCosts"]);
  for(const mutate of [
    x=>x.point="judged", x=>x.point="prepare", x=>x.when=["processingCosts"],
    x=>x.body[0][5][1][1]="costs",x=>x.body[0][5].push(["claim","availableCosts"]),
    x=>x.body[0][5][1][1]="judgement",x=>x.body[0][2]="获得{costs}",
  ]){
    const bad=structuredClone(p);
    mutate(bad);assert.throws(()=>compileEvents([bad]),/Invalid skill DSL/);
  }
});

test("bounded draws use the live hand gap and can never demand a discard",async()=>{
  const {drawDeficit}=await import("../engine/atomic/events.ts");
  for(const held of [0,1,2,3,4,5,6,162])for(const goal of [0,1,3,4,5,6,9,255])
    for(const ceiling of [1,5,32]){
      const n=drawDeficit(held,goal,ceiling);
      assert.equal(held+n,Math.max(held,Math.min(goal,ceiling)));
      assert(n<=ceiling&&n<=goal&&n>=0);
    }
  for(const values of [[-1,2,5],[1,-2,5],[0,4,0],[0,4,33],[0,4,1.5]])assert.throws(()=>drawDeficit(...values));
  const p=structuredClone(skillEvents.find(a=>a.id===300015));
  p.body[0][5]=[["announce","draw"],["drawTo","recipient","maxHp",5]];
  const [plan]=compileEvents([p]);
  assert.deepEqual(plan.blocks[1][1],["drawTo","recipient","maxHp",5]);
  for(const fn of [
    x=>x.body[0][3]=["button","发动",1],x=>x.body[0][5][1][2]="hand",
    x=>x.body[0][5][1][3]=0,x=>x.body[0][5][1][3]=33,x=>x.body[0][5].push(["announce","again"]),
    x=>x.body[0][6].push(["drawTo","recipient","maxHp",5]),
  ]){
    const row=structuredClone(p);fn(row);assert.throws(()=>compileEvents([row]),/Invalid skill DSL/);
  }
});
