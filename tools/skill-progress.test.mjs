import {test} from "node:test";
import assert from "node:assert/strict";
import {skillProgress} from "../content/skill-progress.ts";
import {bindProgress,compileProgress,progressOperations} from "../engine/skill-dsl/progress.ts";
import {conversionFor,decodeTag,formsOf,grantedOrigin,growthFor,paidForm,wireCode} from "../engine/skill-dsl/progress-book.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {progressPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {countExits,rewardWindow,runProgress,recordRecovery} from "../engine/atomic/progress.ts";
import {gear,hand,trash} from "../engine/movement.ts";
import {material} from "../engine/intent.ts";
import {paymentMatches,paymentView} from "../engine/atomic/payment-check.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {beginUse} from "../engine/conversions.ts";
import {installedIdentity} from "../standard/unified-identity.ts";
import {chooseBotAction,encode,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {sun,sunMode,sunDecision} from "../tests/sun-pilot.ts";
import {brothers,brothersAt,brothersDecision,brothersMode} from "../tests/yizan-pilot.ts";

function sunAt(revision){
  let m=newMatch(sunMode,1);
  while(m.state.revision<revision)m=submit(m,sunDecision(m.state));
  return m;
}

test("progression is recompiled, linked to the same version and pinned at admission",()=>{
  assert.deepEqual(bindProgress(structuredClone(skillProgress)),progressPrograms);
  for(const a of progressPrograms){
    assert(Object.isFrozen(a));
    for(const key of progressOperations(a))assert(atomicCapabilities.some(op=>op.operation===key),key);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const p=skill.programs.find(x=>x.kind==="progress").data;
    if(p.watch==="healed")p.menu[0][1]++;
    else if(p.watch==="conversion")p.wire.choice++;
    else if(p.grant)p.grant.select[1]++;
    else p.require[1]++;
    assert.doesNotThrow(()=>compileProgress([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    a=>a[0].when[0]="requested",a=>a[0].menu.reverse(),a=>a[0].menu[1][1]=0,a=>a[0].remember[2]="always",
    a=>a[1].grant.origin="printed",a=>a[1].grow[1]=2,a=>a[1].grant.key=a[1].key,a=>a[1].revoke=a[2].key,
    a=>a[1].grant.watch="move",a=>a[1].grant.select[1]=0,a=>a[1].require[1]="dead",a=>a.shift(),
    a=>a[2].cost[2]="without",a=>a[2].cost[1]=3,a=>a[2].form[0]="any",a=>a[2].receipt.pop(),
    a=>a[2].count="offered",a=>a[2].wire.reply=a[2].wire.play,a=>a[2].wire.play=3,a=>a[2].cost[1]=1,
    a=>a[3].override[1]=2,a=>a[3].require[1]=0,a=>a[3].require[2]=a[0].key,a=>a[3].id=a[2].id,
    a=>a[3].require[2]=brothers+"/sk-9999",a=>a[2].run=()=>true,a=>a[3].title=""
  ]){
    const data=structuredClone(skillProgress);mutate(data);
    assert.throws(()=>bindProgress(data),/Invalid skill DSL/,String(mutate));
  }
  const {grant}=growthFor(sun);
  assert.equal(grantedOrigin(sun,grant).sourceId,"derived");
  assert.throws(()=>grantedOrigin(sun,{...grant}),/Unregistered/);
  assert.throws(()=>grantedOrigin(brothers,grant),/Unregistered/);
});

test("a tagged cost has one basic material, keeps wire identity and masks the second raw face",()=>{
  const a=conversionFor(brothers),owned=[4,8,9,32],basic=i=>[8,9].includes(i);
  assert.deepEqual(formsOf(a,false,owned,basic),[[8,4],[9,4],[9,8],[32,8],[32,9]]);
  assert.deepEqual(formsOf(a,true,owned,basic),[[8],[9]]);
  for(const awake of [false,true])for(const xs of formsOf(a,awake,owned,basic))
    assert(paidForm(a,awake,owned,xs,basic));
  for(const costs of [[4,32],[8,8],[8],[8,9,4],[8,77]])assert(!paidForm(a,false,owned,costs,basic));
  assert(!paidForm(a,true,owned,[4],basic));
  for(const kind of ["play","respond"]){
    const tag=wireCode(kind,a.key),decoded=decodeTag(tag);
    assert.deepEqual(decoded,{kind,via:a.key});
    assert(Object.isFrozen(decoded));
    assert.equal(decodeTag(String(tag)),undefined);
  }
  assert.throws(()=>wireCode("play",a.key+"0"),/Unknown conversion/);
  const c={actor:0,stamp:0,kind:6,name:"酒",costs:[8,9],choice:a.wire.choice,targets:[]};
  assert.deepEqual(beginUse([],c),[{id:8,kind:4},{id:9,kind:6}]);
  assert.deepEqual(beginUse([],{...c,choice:0}),[]);
});

test("only an accepted payment advances the counter, including on cold restore",()=>{
  let m=brothersAt(1,5),paid=0;
  while(m.state.prompt&&!m.state.paymentTracks[0].discount){
    const a=brothersDecision(m.state);
    if(a.via){
      const saved=encode(m),cold=restore(brothersMode,saved);
      assert.deepEqual(cold.state,m.state);
      const old=cold.state.paymentTracks[0].uses;
      assert.equal(old,paid);
      assert.equal(a.materials.length,2);
      assert.equal(command(a).choice,conversionFor(brothers).wire.choice);
      for(const forged of [{...a,at:a.at-1},{...a,materials:[a.card,a.card]},{...a,via:"unknown"}]){
        assert.equal(trySubmit(cold,forged).accepted,false);
        assert.equal(encode(cold),saved);
      }
      m=submit(cold,a);
      assert.equal(m.state.paymentTracks[0].uses,++paid);
    }else m=submit(m,a);
  }
  assert(paid>=3&&m.state.paymentTracks[0].discount);
  assert.deepEqual(restore(brothersMode,encode(m)).state,m.state);
});

test("the chosen recipient is recorded once only after a real draw",()=>{
  const m=sunAt(21),g=m.state,saved=encode(m),who=g.turn.seat;
  assert.deepEqual(project(g).pilot.reward.menu,[1,2,0]);
  const actions=perspective(g,g.prompt.actor).actions;
  for(const [index,a] of actions.entries()){
    const cold=restore(sunMode,saved);
    assert.deepEqual(cold.state,g);
    const t=submit(cold,a);
    assert.deepEqual(t.state.rewards.patients,index===0?[who]:[]);
    assert.equal(t.state.players[who].hand.length-g.players[who].hand.length,
      index===0?2:index===1&&who===g.rewards.owner?1:0);
    assert.equal(trySubmit(t,a).accepted,false);
    assert.equal(encode(m),saved);
  }
  const copy=structuredClone(g),e=copy.prompt.options[0].steps[0];
  copy.prompt=null;copy.drawPile=[];copy.discardPile=[];
  runProgress(copy,e);
  assert.deepEqual(copy.rewards.patients,[]);
  assert.throws(()=>runProgress(copy,e),/Missing reward receipt/);
  recordRecovery(copy);
  assert.equal(copy.rewards.offer,undefined);
});

test("losses survive an intervening decision, retain transfer order and consume one credit each",()=>{
  const m=sunAt(140);
  assert.deepEqual(restore(sunMode,encode(m)).state,m.state);
  const initial=project(m.state).pilot.reward;
  assert.deepEqual([initial.stage,initial.pending,initial.exits],["loss",1,[0]]);
  const g=structuredClone(m.state),i=g.rewards.owner;
  const length=g.transfers.length;
  countExits(g,gear(i),gear(i));countExits(g,hand(i),trash);countExits(g,gear(i+1),trash);
  assert.equal(g.rewards.losses,1);
  countExits(g,gear(i),hand(i));
  assert.deepEqual(g.rewardExits,[0,length]);
  const waiting=g.prompt;
  rewardWindow(g);
  assert.equal(g.prompt,waiting);
  const skip=g.prompt.options[1].steps[0];g.prompt=null;
  runProgress(g,skip);
  assert.equal(g.rewards.losses,1);
  rewardWindow(g);
  assert.deepEqual(project(g).pilot.reward.menu,[3,0]);
  const take=g.prompt.options[0].steps[0],before=g.players[i].hand.length;g.prompt=null;
  runProgress(g,take);
  rewardWindow(g);
  assert.equal(g.prompt,null);
  assert.equal(g.players[i].hand.length,before+2);
  assert.equal(g.rewards.losses,0);
  assert.equal(m.state.rewards.losses,1);
  assert.equal(m.state.prompt.kind,"pick");
});

test("one seat cannot borrow another seat's price, history or material route",()=>{
  const m=brothersAt(1,6),a=brothersDecision(m.state),c=command(a);
  const s=project(m.state),t=project(submit(m,a).state);
  assert(paymentMatches(s,t,c));
  assert.deepEqual(t.transfers.map(m=>m.id),c.costs);
  const reverse={...t,transfers:t.transfers.toReversed()};
  assert(!paymentMatches(s,reverse,c));
  assert.throws(()=>certify(s,reverse,c),/Tagged payment progression/);
  assert(!paymentMatches(s,t,{...c,costs:c.costs.toReversed()}));
  const bad=structuredClone(m.state.paymentTracks);
  bad[0].owner=1;
  assert.throws(()=>paymentView({...m.state,paymentTracks:bad}),/Invalid payment/);

  // An isolated ledger check. The sample does not enter the draft.
  for(const state of [s,t]){
    state.people[1]={...state.people[1],general:brothers};
    state.pilot.paymentTracks.push({owner:1,program:1400003,uses:3,discount:1400004});
  }
  assert(paymentMatches(s,t,c));
  assert(material(s,s.people[0],c));
  assert(!material(s,s.people[0],{...c,costs:c.costs.slice(0,1)}));
  t.pilot.paymentTracks[1].uses++;
  assert(!paymentMatches(s,t,c));
  t.pilot.paymentTracks[1].uses--;
  t.pilot.paymentTracks.reverse();
  assert(!paymentMatches(s,t,c));
});

test("a single end choice preserves printed skills until the actual preparation that replaces them",()=>{
  const scenario=installedIdentity([561,1602,2797,3004,1536].map(n=>"msgs-"+n+"-classic"));
  const picks={8:4,9:6,10:4,20:4,21:5,23:10,44:6,46:3};
  let m=newMatch(scenario,16535);
  while(m.state.revision<75){
    const g=m.state,v=perspective(g,g.prompt.actor);
    m=submit(m,v.actions[picks[g.revision]]??chooseBotAction(v));
  }
  const s=project(m.state),action={type:"end",actor:3,at:75};
  m=submit(m,action);
  const t=project(m.state),c=command(action);
  assert.deepEqual(project(restore(scenario,encode(m)).state),t);
  const observations=f=>f.journal.flatMap(o=>o.begin?[o.begin.initial]:o.query?[o.query.view]:[]);
  const {key,revoke,grant}=growthFor(sun),before=[revoke,key],after=[key,grant.key];
  assert.deepEqual(observations(t).map(v=>[v.turn,v.anchor,v.people[1].cap,v.people[1].skills]),[
    [10,3,3,before],[11,0,3,before],[12,1,4,after],[12,1,4,after],
  ]);
  for(const forge of [
    v=>{v[1].people[1].skills=after},
    v=>{v[1].people[1].skills=after;v[1].people[1].cap=4},
    v=>{v[2].people[1].skills=before;v[2].people[1].cap=3},
    v=>{v[3].people[1].skills=before},
    v=>{v[3].people[1].skills.reverse()},
    v=>{v[2].people[1].skills.push(revoke)},
    v=>{v[1].anchor=1},
    v=>{v[1].extra=true},
    v=>Object.assign(v[3],v[1]),
    v=>Object.assign(v[1],v[2]),
    (v,f)=>{Object.assign(v[1],v[2]);f.journal[4].begin.event.actor=1},
  ]){
    const bad=structuredClone(t);
    forge(observations(bad),bad);
    assert.throws(()=>certify(s,bad,c),/public skill journal loadout/);
  }
});
