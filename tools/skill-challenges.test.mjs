import {test} from "node:test";
import assert from "node:assert/strict";
import {challengePrograms} from "../engine/skill-dsl/installed.ts";
import {challengeOperations,compileChallenges} from "../engine/skill-dsl/challenges.ts";
import {skillChallenges} from "../content/skill-challenges.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {challengeRole,runChallenge,rankResult,targetAllows,wardExpires,closeWards} from "../engine/atomic/challenges.ts";
import {encode,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {decide} from "../tests/h4.ts";
import {project,command} from "../engine/kernel.ts";
import {challengeSeats} from "../engine/intent.ts";
import {catalog} from "../engine/generated.ts";
import {discardRoute} from "../engine/atomic/physical-cost.ts";
import {comparisonMatches} from "../engine/atomic/comparison-check.ts";

test("challenge program authority, limits, branch scope and operation inventory",()=>{
  const plans=()=>structuredClone(skillChallenges);
  assert.deepEqual(compileChallenges(plans()),challengePrograms);
  for(const a of challengePrograms){
    assert(Object.isFrozen(a.body[0][1]));
    for(const k of challengeOperations(a))assert(atomicCapabilities.some(r=>r.operation===k));
  }
  for(const mutate of [
    a=>a[1].id=a[2].id,a=>a[2].key=a[0].key,a=>a[1].id=2,a=>a[1].versionKey="msgs-1-classic",
    a=>a[2].compare.channel=2,a=>a[2].compare.channel=0,a=>a[1].compare.settle="processing",
    a=>a[2].filters=[],a=>a[1].filters.push("higherHp"),a=>a[0].prices.push(a[0].prices[0]),
    a=>a[0].prices[0][1]=0,a=>a[0].prices[1][1]="all",a=>a[2].prices=a[0].prices,
    a=>a[1].body[1][1][0][1]="winner",a=>a[1].body[1][1][0][2]="chosen",
    a=>a[1].body[0][1][0][3][0][2]="owner",a=>a[1].body[0][1].push(["damage","target","owner",1]),
    a=>a[1].body.push(["tie",[["damage","target","owner",1]]]),
    a=>a[0].body[0][1][0][3]=0,a=>a[2].body[0][1][0].push(1),a=>a[2].body=a[3].body,
    a=>a[3].body[0][1][0][2]="forever",a=>a[3].body[1][1][0]=["execute",()=>{}],
    a=>a[0].body[0][1][0]=["host",{}],a=>a[0].run="native",a=>a[1].title=()=>{},
  ]){
    const source=plans();mutate(source);
    assert.throws(()=>compileChallenges(source),/Invalid skill DSL/,String(mutate));
  }
  const raw=JSON.parse(catalogSource);
  const owner=raw.heroes.find(h=>h.versionKey===skillChallenges[0].versionKey);
  const program=owner.skills[0].programs[0];assert.equal(program.kind,"challenge");
  program.data.prices[0][1]=2;
  assert.throws(()=>admitCatalog(JSON.stringify(raw)),/altered/);
});

test("constraints use actual range after payment, actual hands, rank ties and individual turn clocks",()=>{
  const [a,b]=challengePrograms;
  for(const spent of [true,false])for(const inRange of [true,false])for(const peer of [true,false])
    for(const higher of [true,false]){
      const facts=[true,true,spent,peer,higher,inRange];
      assert.equal(targetAllows(a.filters,...facts),!spent&&inRange);
      assert.equal(targetAllows(b.filters,...facts),!spent&&peer&&higher);
    }
  for(const [x,y] of [[0,1],[1,14],[13,0],[1.5,1]])assert.throws(()=>rankResult(x,y));
  for(const left of [1,5,13])for(const right of [1,5,13]){
    const e={actor:2,target:4,result:rankResult(left,right)};
    if(left===right){assert.equal(e.result,"tie");assert.throws(()=>challengeRole("loser",e));continue;}
    assert.equal(challengeRole("winner",e),left>right?2:4);
    assert.equal(challengeRole("loser",e),left<right?2:4);
  }
  const a1={owner:1,source:2,opened:3},b1={owner:1,source:4,opened:2},c1={owner:0,source:2,opened:4};
  const g={comparison:{wards:[a1,b1,c1]},turn:{seat:2,number:4}};
  assert.equal(wardExpires(a1,2,3),false);
  closeWards(g);closeWards(g);
  assert.deepEqual(g.comparison.wards,[b1,c1]);
  assert.deepEqual(g.comparison.expired,[{...a1,closed:4}]);
});

function reach(index,stage,seed=index){
  const {versionKey}=skillChallenges[index],mode=pilotIdentity(5,versionKey);
  let m=newMatch(mode,seed);
  for(let i=0;i<450&&m.state.prompt;i++){
    const q=m.state.prompt;
    if(q.kind==="pick"&&q.options[0].steps[0]?.kind==="challenge"&&q.options[0].steps[0].stage===stage)
      return {mode,m,q};
    m=submit(m,decide(m.state,versionKey,index));
  }
  assert.fail("Unreached challenge prompt "+stage);
}

test("a private second choice can resume from disk but cannot resurrect a moved first card",()=>{
  const {mode,m,q}=reach(1,"peer"),e=q.options[0].steps[0];
  assert.notEqual(e.actor,q.actor);assert.equal(e.target,q.actor);
  const save=encode(m),loaded=restore(mode,save);
  assert.deepEqual(loaded.state,m.state);
  assert.equal(perspective(m.state,e.actor).actions.length,0);
  assert.equal(trySubmit(m,{at:m.state.revision,type:"choose",actor:e.actor,index:0}).accepted,false);
  assert.equal(encode(m),save);
  const p=m.state.players[e.actor],without=p.hand.filter(id=>id!==e.first);
  assert.equal(without.length,p.hand.length-1);
  const g={...m.state,players:m.state.players.map(t=>t!==p?t:{...t,hand:without})};
  assert.throws(()=>runChallenge(g,e),/Expired/);
  assert.throws(()=>runChallenge(m.state,{...e,turn:e.turn-1}),/Invalid/);
  assert.equal(encode(m),save);
});

test("weapon and HP alternatives charge mutually exclusive prices and consume the chosen seat only",()=>{
  const {mode,m,q}=reach(0,"target");
  const gear=q.options.find(o=>o.card!==undefined);
  const hp=q.options.find(o=>o.card===undefined&&o.target===gear.target);
  const a=challengePrograms[0],p=m.state.players[q.actor];
  assert(gear&&hp);
  const stale={...gear.steps[0],card:-1};
  assert.throws(()=>runChallenge(m.state,stale),/Expired/);
  for(const selected of [gear,hp]){
    const reply={at:m.state.revision,type:"choose",actor:q.actor,index:q.options.indexOf(selected)};
    const n=submit(restore(mode,encode(m)),reply),t=n.state;
    assert(t.turn.flags.includes(a.key+"-"+selected.target));
    assert.equal(t.turn.flags.includes(a.key),false);
    assert.equal(t.players[q.actor].hp,p.hp-(selected===hp?1:0));
    assert.equal(t.transfers.some(v=>v.id===gear.card&&v.dst===1),selected===gear);
    assert.deepEqual(restore(mode,encode(n)).state,t);
  }
});

test("both processing channels bind the selected program, public ownership, and private card menu",()=>{
  for(const index of [2,3]){
    const {mode,m,q}=reach(index,"target",0);
    const choose=m=>({at:m.state.revision,type:"choose",actor:m.state.prompt.actor,index:0});
    const original=project(m.state),plan=challengePrograms[index],owner=original.people[q.actor];
    assert.deepEqual(challengeSeats(original,owner,plan),q.options.slice(0,-1).map(o=>o.target));
    const filtered={...plan,filters:[...plan.filters,"higherHp"]};
    const snapshot=structuredClone(original),peer=q.options[0].target;
    snapshot.people[peer].hp=snapshot.people[snapshot.actor].hp;
    assert(!challengeSeats(snapshot,snapshot.people[snapshot.actor],filtered).includes(peer));
    assert(challengeSeats(snapshot,snapshot.people[snapshot.actor],plan).includes(peer));
    const selected=submit(m,choose(m)),sealed=submit(selected,choose(selected));
    assert.equal(sealed.state.comparison.pending.id,plan.id);
    assert.equal(selected.state.comparison.pending.first,undefined);
    assert.deepEqual(restore(mode,encode(sealed)).state,sealed.state);
    const next=project(sealed.state),before=project(selected.state),cmd=command(choose(selected));
    assert(comparisonMatches(before,next,cmd));
    for(const mutation of [
      x=>x.pilot.silenced=[x.owner],
      x=>x.flags=[],
      x=>x.people[x.owner].equipment=[...x.people[x.owner].equipment,999],
      x=>x.actor=x.owner,
    ]){
      const bad=structuredClone(next);mutation(bad);
      assert.equal(comparisonMatches(before,bad,cmd),false,String(mutation));
    }
    const bad=structuredClone(sealed.state);
    bad.comparison.pending.id=challengePrograms[index===2?3:2].id;
    assert.throws(()=>project(bad),/comparison/);
    const stale=structuredClone(sealed.state);
    stale.prompt.options[0].steps[0].first=500;
    assert.throws(()=>project(stale),/comparison/);
  }
});

test("a discard charge empties storage only when removing its installed treasure",()=>{
  const id=catalog.findIndex(c=>c[4]==="treasure"),storage=[0,1].filter(card=>card!==id);
  assert(id>=0&&storage.length>0);
  const move=(id,src)=>({id,src,dst:1,bottom:false});
  assert.deepEqual(discardRoute({hand:[],equipment:[],storage},2,id),[]);
  assert.deepEqual(discardRoute({hand:[id],equipment:[],storage},2,id),[move(id,11)]);
  assert.deepEqual(discardRoute({hand:[],equipment:[id],storage},2,id),
    [...storage.map(card=>move(card,14)),move(id,12)]);
});
