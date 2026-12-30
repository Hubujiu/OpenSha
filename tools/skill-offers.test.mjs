import {test} from "node:test";
import assert from "node:assert/strict";
import {compileOffers,offerOperations} from "../engine/skill-dsl/offers.ts";
import {offerPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {skillOffers} from "../content/skill-offers.ts";
import {attackName,branchOf,distinctFamily,inspected} from "../engine/skill-dsl/offer-book.ts";
import {offerMatches} from "../engine/atomic/offer-check.ts";
import {command,project} from "../engine/kernel.ts";
import {submit,perspective} from "../engine/index.ts";
import {caoAt,caoDecision} from "../tests/cao-pilot.ts";
import {outcome2200} from "../tests/msgs-2200-reference.ts";

test("offer clauses have closed inputs, total guards, authorized prices and typed terminal uses",()=>{
  assert.deepEqual(compileOffers(structuredClone(skillOffers)),offerPrograms);
  for(const a of offerPrograms){
    assert(Object.isFrozen(a.cases[0][1]));
    for(const name of offerOperations(a))assert(atomicCapabilities.some(op=>op.operation===name),name);
  }
  for(const change of [
    a=>a[1].id=a[0].id,a=>a[0].id=899999,a=>a[0].key=a[1].key,a=>a[1].when="end",
    a=>a[0].cases=[],a=>a[0].cases.pop(),a=>a[0].cases.reverse(),a=>a[0].cases[1][0]="replyAttack",
    a=>a[0].cases[2].pop(),a=>a[0].cases[2].push(["damage",1]),
    a=>a[1].cases[1][2][2]=0,a=>a[1].cases[1][2][1]="target",a=>a[1].spend="handSet",
    a=>a[1].cases[0][2][1]=2,a=>a[2].target="source",a=>a[2].limit="window",a=>a[2].cases[0].push(["turnOver"]),
    a=>a[2].cases[0][2][2]=9,a=>a[3].cases[0][0]="hasDodge",a=>a[3].cases[0][1]=["draw","source","priceCount"],
    a=>a[4].cases[0][3][1]="决斗",a=>a[4].cases[0].splice(1,1),a=>a[4].cases[1].pop(),
    a=>a[5].cases[0][2][1]="source",a=>a[5].target="active",a=>a[5].cases[0][1][1]="",
    a=>a[3].host="invoke",a=>a[0].cases[0][1]=["callback",()=>0],a=>a[4].cases[1].push(["callback","host"]),
  ]){
    const data=structuredClone(skillOffers);change(data);
    assert.throws(()=>compileOffers(data),/Invalid skill DSL/,String(change));
  }
  for(const item of skillOffers){
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===item.key);
    const p=skill.programs.find(x=>x.kind==="offer").data;
    p.cases[0].find(op=>op[0]==="announce")[1]="altered";
    assert.doesNotThrow(()=>compileOffers([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
});

test("reply precedence agrees with the prior physical-payment oracle after recovery and empty hand",()=>{
  const plan=offerPrograms.find(a=>a.response==="forceOwned");
  for(let hp=1;hp<6;hp++)for(let target=1;target<6;target++)for(const canDuel of [true,false])
    for(const name of ["闪","杀","火杀","雷杀","白银狮子"]){
      const n=branchOf(plan,{replyAttack:attackName(name),higherHp:hp>target,canDuel,noReply:false,hasDodge:false});
      assert.equal(plan.cases[n][1][1],outcome2200(name,hp,target,canDuel));
    }
  assert.equal(distinctFamily([0,2],1),false);
  assert.equal(distinctFamily([3,1],2),false);
  assert.equal(distinctFamily([0,1,2],3),true);
  for(const i of [0,1,2,3,4])assert.deepEqual(inspected(2,i,true,[4,9]),i===2?[4,9]:[]);
  assert.deepEqual(inspected(2,2,false,[4,9]),[]);
});

test("a hidden inspection is tied to the chosen seat, payment, ordered hand and exact owner",()=>{
  const m=caoAt(2,6),a=caoDecision(m.state),n=submit(m,a),s=project(m.state),t=project(n.state),c=command(a);
  assert.equal(t.pilot.offer.stage,"inspect");assert.equal(t.pilot.offer.menu.length,4);
  assert(offerMatches(s,t,c));
  for(const i of [0,1,2,3,4])if(i!==t.actor){
    const view=perspective(n.state,i);
    assert.equal(view.prompt.title,"选择中");
    assert.deepEqual(view.prompt.options,[]);
    assert.deepEqual(view.actions,[]);
  }
  for(const mutate of [
    x=>x.pilot.offer.menu.reverse(),x=>x.pilot.offer.target++,x=>x.pilot.offer.owner++,
    x=>x.pilot.offer.paid.push(7),x=>x.pilot.inspection.turn++,x=>x.pilot.inspection.target++,
    x=>x.pilot.inspection.actor++,x=>x.pilot.inspection.depth=0,x=>x.people[x.actor].changes=[],
    x=>delete x.pilot.inspection,
  ]){
    const bad=structuredClone(t);mutate(bad);assert.equal(offerMatches(s,bad,c),false,String(mutate));
  }
});

import {distribution} from "../engine/atomic/distribution.ts";

test("an interrupted distribution authenticates the remaining order and excludes unrelated later draws",()=>{
  const m=caoAt(2,14),a=caoDecision(m.state),n=submit(m,a),s=project(m.state),t=project(n.state),c=command(a);
  assert.equal(t.pilot.visits.length,2);
  assert(t.transfers.length>t.pilot.visits.at(-1).stop);
  assert(distribution(s,t,c));
  assert(!distribution(s,t,{...c,choice:c.choice+1}));
  for(const change of [
    x=>x.pilot.visits.pop(),x=>x.pilot.visits.reverse(),x=>x.pilot.visits[0].seat++,
    x=>x.pilot.visits[0].start++,x=>x.pilot.visits[0].stop++,
    x=>x.pilot.visits[1].stop=x.transfers.length,x=>x.transfers[0].bottom=true,
  ]){
    const bad=structuredClone(t);change(bad);assert(!distribution(s,bad,c));
  }
  // Model a listener pausing after the first gain, then resuming at the next
  // command. Each side checks the exact unvisited suffix and physical span.
  const [first,second]=t.pilot.visits;
  const pending=[{id:second.id,seat:second.seat,count:1}];
  const pause={...s,prompt:2,depth:s.depth+1,transfers:t.transfers.slice(0,first.stop),
    pilot:{...s.pilot,offer:undefined,visits:[first],queuedDraws:pending}};
  assert(distribution(s,pause,c));
  const resume={...t,transfers:t.transfers.slice(first.stop),pilot:{...t.pilot,
    visits:[{...second,start:second.start-first.stop,stop:second.stop-first.stop}]}};
  assert(distribution(pause,resume,c));
  // At zero supply a forged quantity has exactly the same movement
  // trace. Validate even a self-consistent incoming ticket and receipt.
  const dry={...pause,draw:[],discard:[]};
  const empty={...resume,transfers:[],pilot:{...resume.pilot,visits:[{...second,start:0,stop:0}]}};
  assert(distribution(dry,empty,c));
  for(const change of [{id:9},{id:900002},{count:2},{seat:s.people.length},{seat:String(second.seat)}]){
    const x=structuredClone(dry),y=structuredClone(empty);
    Object.assign(x.pilot.queuedDraws[0],change);
    if(change.id!==undefined)y.pilot.visits[0].id=change.id;
    if(change.seat!==undefined)y.pilot.visits[0].seat=change.seat;
    assert(!distribution(x,y,c));
  }
  pending[0].seat=first.seat;
  assert(!distribution(s,pause,c));assert(!distribution(pause,resume,c));
});
