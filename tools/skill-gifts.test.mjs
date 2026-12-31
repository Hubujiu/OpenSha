import {test} from "node:test";
import assert from "node:assert/strict";
import {compileGifts,giftOperations} from "../engine/skill-dsl/gifts.ts";
import {giftPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {skillGifts} from "../content/skill-gifts.ts";
import {absentNames,exactGift,hasSum,payRanks,refillCount,useCredit} from "../engine/skill-dsl/gift-book.ts";
import {giftMatches} from "../engine/atomic/gift-check.ts";
import {requestMatches} from "../engine/atomic/gift-phase.ts";
import {guoAt} from "../tests/guo-pilot.ts";
import {returnMatches,physicalRows} from "../engine/atomic/gift-return.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {newMatch,perspective,submit,legalActions} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {giftDecision} from "../tests/gifts.ts";
import {at07} from "../tests/h207.ts";
import {deng} from "../tests/gift-fixtures.ts";

test("gift programs check all operands, timing, location, amount, origin and exact catalog binding",()=>{
  assert.deepEqual(compileGifts(structuredClone(skillGifts)),giftPrograms);
  for(const a of giftPrograms){
    assert(Object.isFrozen(a));
    for(const name of giftOperations(a))assert(atomicCapabilities.some(op=>op.operation===name),name);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const p=skill.programs.find(x=>x.kind==="gift").data;
    p.cue="other";
    assert.doesNotThrow(()=>compileGifts([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    a=>a[1].id=a[0].id,a=>a[1].key=a[0].key,a=>a[1].id=1100000,a=>a[1].versionKey=a[2].versionKey,
    a=>a[0].limit[0]="match",a=>a[0].payment[1]="deck",a=>a[0].payment[2]=31,a=>a[0].reward[1]="owner",
    a=>a[0].payment[2]=0,a=>a[0].reward[2]=1.5,a=>a[0].delivery="maybe",
    a=>a[1].body[1]=a[1].body[0],a=>a[1].body[0][1]="hp",a=>a[1].body=[],
    a=>a[2].payment[2]="combat",a=>a[2].limit[1]="",a=>a[2].payment[1]="owned",
    a=>a[2].reward[1]="name",a=>a[2].reward[2]="forever",a=>a[2].reward[3][1]="recipient",
    a=>a[3].minimum=-1,a=>a[3].before[1]="hand",a=>a[3].transfer[2]="owner",a=>a[3].phase="start",
    a=>a[4].before[1]="owned",a=>a[4].transfer[4]="equipment",a=>a[4].transfer[3]=0,a=>a[4].phase="play",
    a=>a[5].payment[2]="face",a=>a[5].reward[1]="cards",a=>a[5].delivery="each",a=>a[5].limit=["recipient","赠/"],
    a=>a[6].payment[2]=2,a=>a[6].watch[2]="lastTurn",a=>a[6].reward[2][1]="any",a=>a[6].reward[2].push("gift"),
    a=>a[6].host="native",a=>a[6].cue=()=>true,
  ]){
    const data=structuredClone(skillGifts);mutate(data);
    assert.throws(()=>compileGifts(data),/Invalid skill DSL/,String(mutate));
  }
});

test("rank payments admit exactly the prefixes extendible to a physical subset",()=>{
  for(let seed=0;seed<200;seed++){
    const xs=Array.from({length:seed%10},(_,i)=>1+(i*i+seed*17+i*seed)%13);
    const totals=new Set(),possible=xs.map(()=>new Set());
    for(let mask=0;mask<(1<<xs.length);mask++){
      const sum=xs.reduce((total,r,i)=>total+(mask>>i&1?r:0),0);
      totals.add(sum);
      for(const i of xs.keys())if(mask>>i&1)possible[i].add(sum);
    }
    for(let n=0;n<=30;n++){
      assert.equal(hasSum(xs,n),totals.has(n));
      assert.deepEqual(payRanks(xs,n),possible.map(set=>set.has(n)));
    }
  }
  assert.deepEqual(payRanks(Array(162).fill(1),30),Array(162).fill(true));
  assert(!hasSum([13,13,13],31));
});

test("one attack family, distinct count, compulsory exact availability and first departure",()=>{
  assert.deepEqual(absentNames(["杀","火杀","闪","桃","桃"],["雷杀","闪"]),[false,false,false,true,true]);
  assert.equal(refillCount(["杀","火杀","雷杀","闪","桃","桃"],1),2);
  assert.equal(refillCount(["杀"],9),0);
  assert.equal(exactGift("hpOrAvailable",4,3),3);
  assert.equal(exactGift(4,3,3),0);
  assert.equal(exactGift("hpOrAvailable",-1,7),0);
  assert.equal(useCredit(true,true,false,true,true),"forget");
  assert.equal(useCredit(true,true,true,false,false),"forget");
  assert.equal(useCredit(true,true,true,true,false),"reward");
  assert.equal(useCredit(false,false,false,false,true),"keep");
});

test("private blind selection and every reserved card are bound to the previous frame",()=>{
  const m=at07(deng,5),s=project(m.state),a=perspective(m.state,0).actions[0];
  assert(s.pilot.giftChoice.menu.slice(0,-1).every(row=>row[1]===0));
  const next=submit(m,a),t=project(next.state);
  assert(requestMatches(s,t,command(a)));
  assert(!requestMatches(s,t,{...command(a),choice:1}));
  const altered=structuredClone(t);
  altered.pilot.giftChoice.menu[0][0]=altered.pilot.giftChoice.menu[1][0];
  assert(!requestMatches(s,altered,command(a)));
  const b=perspective(next.state,0).actions[0];
  const u=project(submit(next,b).state);
  assert(requestMatches(t,u,command(b)));
  u.pilot.giftChoice.paid=[];
  assert(!requestMatches(t,u,command(b)));
  for(let i=1;i<5;i++)assert.deepEqual(perspective(next.state,i).prompt.options,[]);
});

test("physical rewards cannot be redirected, replayed, revived or invented",()=>{
  const key="msgs-3986-classic";
  let m=newMatch(pilotIdentity(5,key),1),credited=0,ended=0;
  while(m.state.prompt){
    const s=project(m.state),a=giftDecision(m.state,key),c=command(a);
    m=submit(m,a);
    const t=project(m.state);
    assert(giftMatches(s,t,c));
    if((s.pilot.gifts?.length??0)>(t.pilot.gifts?.length??0)){
      const copy=structuredClone(t);
      copy.pilot.gifts=s.pilot.gifts;
      assert(!giftMatches(s,copy,c));ended++;
    }
    if(!t.pilot.giftRewards)continue;
    credited++;
    for(const mutate of [
      p=>p.giftRewards[0].owner=2,p=>p.giftRewards[0].id++,
      p=>p.giftRewards[0].stop--,p=>p.giftRewards.push(p.giftRewards[0]),p=>delete p.giftRewards]){
      const copy=structuredClone(t);mutate(copy.pilot);
      assert(!giftMatches(s,copy,c));
    }
    assert(!giftMatches(s,t,{...c,name:"杀"}));
    assert(!giftMatches(s,t,{...c,kind:3}));
  }
  assert.equal(credited,5);
  assert(ended>credited);
});

test("all immediate printed uses are checked against normal restrictions after waiving the attack count",()=>{
  // An isolated menu probe. No synthetic frame is submitted as a match.
  const g=guoAt(12,122).state,actor=g.turn.seat;
  let checked=0;
  for(const id of g.scenario.cards.keys()){
    const state={...g,players:g.players.map((p,i)=>i===actor?{...p,hand:[id]}:p),
      prompt:{kind:"play",actor}};
    const view=project({...state,turn:{...state.turn,attacks:9}});
    const actions=legalActions({...state,turn:{...state.turn,attacks:0}});
    const offered=actions.flatMap(a=>a.type==="play"&&a.card===id&&!a.as&&!a.materials&&!a.via?
      [[a.card,...a.target===null?[]:[a.target,...a.extra??[]]]]:[]);
    assert.deepEqual(physicalRows(view,id),offered);
    checked+=offered.length;
  }
  assert.equal(checked,846);
});

test("an immediate use is bound to the printed id, actual target order and private beneficiary",()=>{
  const m=guoAt(12,122),s=project(m.state),q=m.state.prompt,actions=legalActions(m.state);
  if(q?.kind!=="pick")throw Error("Missing use menu");
  assert.equal(actions.length,15);
  for(const [i,a] of actions.entries()){
    const next=project(submit(m,a).state);
    assert.deepEqual(next.pilot.recovery?.played??[],s.pilot.recovery.menu[i]??[]);
    for(const [j,b] of actions.entries())if(i!==j){
      assert.equal(returnMatches(s,next,command(b)),false);
      assert.throws(()=>certify(s,next,command(b)));
    }
  }
});
