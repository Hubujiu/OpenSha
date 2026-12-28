import assert from "node:assert/strict";
import {test} from "node:test";
import {skillStaged} from "../content/skill-staged.ts";
import {stagedPrograms} from "../engine/skill-dsl/installed.ts";
import {compileStaged,stagedOperations} from "../engine/skill-dsl/staged.ts";
import {stagedAt,vacancies,adjusted,rewardRank,keepBlock,consumeAim,nextAim,damageReward} from "../engine/skill-dsl/staged-book.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {runStaged,watchBookmark} from "../engine/atomic/staged.ts";
import {gear,hand,table,trash} from "../engine/movement.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {perspective,submit,encode,restore,trySubmit} from "../engine/index.ts";
import {windowAt,windowDecision,commandMode,raidMode} from "../tests/window-pilot.ts";

test("stages require their own source, exact slots, continuations and paid radius",()=>{
  assert.deepEqual(compileStaged(structuredClone(skillStaged)),stagedPrograms);
  for(const a of stagedPrograms){
    assert.equal(stagedAt(a.id),a);
    assert(Object.isFrozen(a)&&Object.isFrozen(a.choose??a.pay));
    for(const name of stagedOperations(a))assert(atomicCapabilities.some(x=>x.operation===name),name);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const p=skill.programs.find(x=>x.kind==="staged").data;
    if(p.flow==="deferred")p.rank[1]++;
    else if(p.flow==="equip")p.slots.reverse();
    else p.after[3]++;
    assert.doesNotThrow(()=>compileStaged([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  assert.throws(()=>stagedAt(0),/Unregistered/);
  for(const mutate of [
    a=>a[0].id=a[1].id,a=>a[0].key=a[2].key,a=>a[1].key=a[0].key,a=>a[0].flow="skill",
    a=>a[0].choose[0]="all",a=>a[0].duel[1]="owned",a=>a[0].rank[1]=-1,a=>a[0].rank[3]=14,
    a=>a[0].win[3]=0,a=>a[0].cues[2]=a[0].cues[0],a=>a[0].bookmark.pop(),a=>a[0].otherwise[1]="endPhase",
    a=>a[1].limit="repeat",a=>a[1].slots=[],a=>a[1].slots[1]=a[1].slots[0],a=>a[1].slots[2]="other",
    a=>a[1].run[2]="immediate",a=>a[1].choose[0]="any",a=>a[2].pay[1]="repeat",a=>a[2].at="play",
    a=>a[2].first.push("装备"),a=>a[2].distance[1]="forever",a=>a[2].after[3]=0,
    a=>a[2].add[2]=0,a=>a[2].add[4]="flatten",a=>a[2].after[0]="any",a=>a[2].host=()=>true
  ]){
    const data=structuredClone(skillStaged);mutate(data);
    assert.throws(()=>compileStaged(data),/Invalid skill DSL/,String(mutate));
  }
});

test("a physical bookmark follows equipping only and never revives on return",()=>{
  const g=structuredClone(windowAt(1,49).state),i=g.bookmark.actor,id=g.bookmark.shown.card;
  watchBookmark(g,id,hand(i),table);
  watchBookmark(g,id,table,gear(i));
  assert.equal(g.bookmark.shown.card,id);
  watchBookmark(g,id,gear(i),trash);
  watchBookmark(g,id,trash,hand(i));
  assert.equal(g.bookmark.shown,undefined);
  const d=stagedPrograms.find(a=>a.flow==="deferred");
  assert.equal(adjusted(d,12),13);
  assert.equal(rewardRank(d,12),11);
  assert.equal(rewardRank(d,1),0);
  assert(keepBlock(true,9,9)&&!keepBlock(true,9,10)&&!keepBlock(false,9,9));
});

test("installation binds the selected seat, the purchased slots and their physical routes",()=>{
  const m=windowAt(1,6),a=windowDecision(m.state),s=project(m.state);
  const t=project(submit(restore(commandMode,encode(m)),a).state),c=command(a);
  assert.equal(c.choice,0);
  assert.doesNotThrow(()=>certify(s,t,c));
  for(const op of [
    x=>x.pilot.spent=false,x=>x.people[0].equipment.reverse(),
    x=>x.transfers.find(m=>m.dst===gear(0)).dst=gear(1),
    x=>x.transfers.find(m=>m.src===table&&m.dst===hand(0)).id=0
  ]){
    const changed=structuredClone(t);op(changed);
    assert.throws(()=>certify(s,changed,c),/equipment grant lifetime/);
  }
  const plan=stagedPrograms.find(x=>x.flow==="equip");
  assert.deepEqual(vacancies(plan,["armor"],["offensive","defensive","treasure"]),["weapon"]);
  const wrong=structuredClone(m.state),e=wrong.prompt.options[0].steps[0];
  assert.throws(()=>runStaged(wrong,{...e,id:stagedPrograms[2].id},()=>assert.fail()),/Detached stage owner/);
});

test("staged material selection stays private and cold restores keep subordinate choices",()=>{
  const m=windowAt(10,58,3,raidMode),saved=encode(m),cold=restore(raidMode,saved);
  assert.deepEqual(cold.state,m.state);
  const g=cold.state,w=g.expansion,choices=w.choices;
  assert.deepEqual(choices,[1,2,4].map(victim=>({seat:3,victim})));
  const a=windowDecision(g,3),other=(a.actor+1)%g.players.length;
  for(const forged of [{...a,at:a.at-1},{...a,actor:other},{...a,index:4}]){
    assert.equal(trySubmit(cold,forged).accepted,false);
    assert.equal(encode(cold),saved);
  }
  assert.deepEqual(perspective(g,other).prompt.options,[]);
  assert(!("expansion" in perspective(g,other)));
  assert.deepEqual(consumeAim(choices,choices[1]),[]);
  assert.throws(()=>consumeAim(choices,{seat:3,victim:7}),/Invalid primary/);
  assert(!nextAim(2,2,3)&&!nextAim(1,2,0)&&nextAim(1,2,1));
  const plan=stagedPrograms.find(x=>x.flow==="extend");
  assert.deepEqual([damageReward(plan,0,false),damageReward(plan,2,false),damageReward(plan,2,true)],[0,5,0]);
});
