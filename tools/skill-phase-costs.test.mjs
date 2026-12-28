import {test} from "node:test";
import assert from "node:assert/strict";
import {skillPhaseCosts} from "../content/skill-phase-costs.ts";
import {compilePhaseCosts,phaseCostOperations} from "../engine/skill-dsl/phase-costs.ts";
import {phasePrograms} from "../engine/skill-dsl/installed.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {exchangeFor,settlementFor,phaseSubset,costs,nextOpponent,attackMenu,
  healthThreshold,turnDamage} from "../engine/skill-dsl/phase-book.ts";
import {runPhaseCost} from "../engine/atomic/phase-costs.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {newMatch,submit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {xiaHero,xiaSkip,xiaOverlap} from "../tests/h4b-xia-data.ts";
import {xiaDecision} from "../tests/h4b-xia-policy.ts";
import {phases} from "../engine/generated.ts";

const a=exchangeFor(xiaHero.versionKey),b=settlementFor(xiaHero.versionKey);
test("phase costs require closed immutable clauses and the exact admitted owner",()=>{
  assert.deepEqual(compilePhaseCosts(structuredClone(skillPhaseCosts)),phasePrograms);
  for(const p of phasePrograms){
    assert(Object.isFrozen(p)&&Object.isFrozen(p.prices?.[0].skip??p.when));
    for(const op of phaseCostOperations(p))assert(atomicCapabilities.some(r=>r.operation===op),op);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===p.key);
    const data=skill.programs.find(d=>d.kind==="phaseCost").data;
    if(data.prices)data.prices[0].reply="block";
    else data.when[4]++;
    assert.doesNotThrow(()=>compilePhaseCosts([data]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    p=>p.push(p[0]),([x,y])=>x.id=y.id,([x])=>x.id--,([x])=>x.versionKey+="-other",([x])=>x.key="do",
    ([x])=>x.title="",([x])=>x.at="play",([x])=>x.phaseCost="import",([x])=>x.choose[0]="automatic",
    ([x])=>x.choose[2]="arbitrary",([x])=>x.prices=[],([x])=>x.prices[0].skip=["end"],
    ([x])=>x.prices[0].skip=[],([x])=>x.prices[0].skip=["play","play"],
    ([x])=>x.prices[0].skip=["play","draw"],([x])=>x.prices[0].reply=true,
    ([x])=>x.prices[0].cue=x.cue,([x])=>x.prices[0].label=x.prices[1].label,
    ([x])=>x.prices[0].run=()=>0,([x])=>x.overlap="ignore",([x])=>x.target[0]="self",
    ([x])=>x.target[1]="any",([x])=>x.target[3]="random",([x])=>x.use[1]=["杀","杀"],
    ([x])=>x.use[1]=["闪"],([x])=>x.use[2]="extra",([,y])=>y.at="prepare",
    ([,y])=>y.when[0]="loss",([,y])=>y.when[3]="cap",([,y])=>y.when[4]=0,
    ([,y])=>y.then[0]="hurt",([,y])=>y.then[1]=1.1,([,y])=>y.then[1]=11,
    ([,y])=>y.then[2]="flip",([,y])=>y.cue="x/y",([,y])=>y.then.push("repeat")
  ]){
    const p=structuredClone(skillPhaseCosts);mutate(p);
    assert.throws(()=>compilePhaseCosts(p),undefined,String(mutate));
  }
});

test("an exchange pays the union once and orders attacks by their chosen prices",()=>{
  assert.deepEqual(phaseSubset(a,0),[]);
  assert.deepEqual(phaseSubset(a,1),[1,2,4]);
  assert.deepEqual(phaseSubset(a,2),[1,2,3,4,5,6,7]);
  for(let mask=1;mask<=7;mask++){
    const r=costs(a,mask);
    assert.equal(r.flip,xiaOverlap(mask));
    assert.deepEqual(r.skipped.map(k=>phases.indexOf(k)),xiaSkip(mask));
    assert.deepEqual(r.prices.map(p=>p.reply),["allow","block","block"].filter((_,i)=>mask&(1<<i)));
  }
  const copy=structuredClone(skillPhaseCosts);
  copy[0].overlap="reject";copy[0].target[3]="allowPrevious";copy[0].use[1]=["雷杀","杀"];
  copy[0].prices[0].skip=["judge","play"];
  copy[1].when[4]=2;
  const [x,y]=compilePhaseCosts(copy);
  assert.deepEqual(phaseSubset(x,1),[1,2,4]);
  assert.deepEqual(nextOpponent(x,1,2,[1,2,3]),[2,3]);
  assert.deepEqual(nextOpponent(a,1,2,[1,2,3]),[3]);
  assert.deepEqual(attackMenu(x,[2,3]),[4,5,6,7]);
  assert.equal(healthThreshold(y,3,2),false);
  assert.equal(healthThreshold(b,3,2),true);
  assert.equal(turnDamage(1,2,4,0),0);
  assert.equal(turnDamage(2,2,4,1),5);
});

test("a virtual attack is bound to its exact face, target, cue, reply policy and current turn",()=>{
  let m=newMatch(pilotIdentity(5,xiaHero.versionKey),9);
  while(m.state.prompt&&project(m.state).pilot.tag!=="phaseAttack")m=submit(m,xiaDecision(m.state,7,true));
  const g=m.state,s=project(g),action=xiaDecision(g,7,true),c=command(action);
  const t=submit(m,action),next=project(t.state);
  certify(s,next,c);
  const job=g.prompt.options[action.index].steps[0];
  for(const patch of [{id:b.id},{actor:(g.turn.seat+1)%5},{face:3},{target:g.turn.seat},{stage:"settle"}])
    assert.throws(()=>runPhaseCost(structuredClone(g),{...job,...patch}));
  for(const patch of [{turn:{...g.turn,phase:"draw"}},{phasePlan:{...g.phasePlan,id:b.id}}])
    assert.throws(()=>runPhaseCost({...structuredClone(g),...patch},job));
  for(const mutate of [
    q=>q.phaseReceipt.seq--,q=>q.phaseReceipt.branch="unknown",
    q=>q.phaseReceipt.face="闪",q=>q.phaseReceipt.target=g.turn.seat,
    q=>q.events.find(e=>e.seq===q.phaseReceipt.seq).actor=(g.turn.seat+1)%5
  ]){
    const q=structuredClone(t.state);mutate(q);
    assert.throws(()=>project(q),/Detached phase/);
  }
  const foreign=structuredClone(s);
  foreign.pilot.phaseAccount.program=b.id;
  assert.throws(()=>certify(foreign,next,c),/phase costs/);
});
