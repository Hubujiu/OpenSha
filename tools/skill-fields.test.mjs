import {test} from "node:test";
import assert from "node:assert/strict";
import {compileFields,fieldOperations} from "../engine/skill-dsl/fields.ts";
import {fieldPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {skillFields} from "../content/skill-fields.ts";
import {allowedGrant,canSwap,fieldBonus,fieldLimit,fieldQuota,privateStore,readyThreshold} from "../engine/skill-dsl/field-book.ts";
import {fieldMatches} from "../engine/atomic/field-check.ts";
import {command,project} from "../engine/kernel.ts";
import {encode,submit,perspective} from "../engine/index.ts";
import {thirdAt,thirdAtAsync,decideThird} from "../tests/h3-third.ts";
import {awaken,exchangeHonor,hongju,guan} from "../tests/guan-reference.ts";

test("pile programs validate every operand, source key, lifetime, amount and nested grant",()=>{
  assert.deepEqual(compileFields(structuredClone(skillFields)),fieldPrograms);
  for(const a of fieldPrograms){
    assert(Object.isFrozen(a.form==="threshold"?a.grant.effect:a.deposit));
    for(const name of fieldOperations(a))assert(atomicCapabilities.some(op=>op.operation===name),name);
  }
  for(const mutate of [
    a=>a[1].id=a[0].id,a=>a[1].key=a[0].key,a=>a[1].id=999999,
    a=>a[0].listen[1]="any",a=>a[0].listen.push("turn"),a=>a[0].deposit[0]="hand",
    a=>a[0].release[4][1]=a[1].release[4][1],a=>a[0].release[4][2]=0,
    a=>a[1].handBonus=1,a=>a[1].deposit[1]="discard",a=>a[1].release[3][1]=9,
    a=>a[1].release[4][0]="host",a=>a[2].listen[2]=0,a=>a[2].deposit[1]="self",
    a=>a[3].cost[0]="spend",a=>a[3].require[1]=0,a=>a[3].timing="any",
    a=>a[3].require[2]=8,a=>a[3].reward[2][3]="draw",a=>a[3].grant.key=a[2].key,
    a=>a[3].grant.limit="forever",a=>a[3].grant.effect[3][1]="callback",
    a=>a[3].grant.effect[3][2]=0,a=>a[3].grant.effect[1]=1.5,
    a=>a[4].listen[2]=0,a=>a[4].listen[1]="self",a=>a[5].reward[3][0]="swapAny",
    a=>a[5].grant.effect[0]="draw",a=>a[5].grant.seats="alive",
    a=>a[5].grant.pay=["hand","direct"],a=>a[5].grant.use="host",a=>a[5].host=()=>0,
  ]){
    const data=structuredClone(skillFields);mutate(data);
    assert.throws(()=>compileFields(data),/Invalid skill DSL/,String(mutate));
  }
  for(const a of fieldPrograms){
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const p=skill.programs.find(x=>x.kind==="field").data;
    if(p.form==="threshold")p.grant.limit=p.grant.limit==="free"?"phase":"free";
    else p.handBonus=!p.handBonus;
    assert.doesNotThrow(()=>compileFields([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
});

test("field thresholds and equal exchanges match the independent pre-migration oracle",()=>{
  const b=fieldPrograms.find(a=>a.versionKey===guan&&a.form==="threshold");
  const w={versionKey:guan,skills:[hongju.key],mode:"identity",owner:4,actor:4,
    phase:"prepare",alive:true,revealed:true,revision:8};
  for(let n=0;n<=10;n++)for(let dead=0;dead<=4;dead++){
    const ids=Array.from({length:n},(_,i)=>i);
    assert.equal(readyThreshold(b,n,dead),!!awaken(w,ids,dead,false));
  }
  const samples=[[],[1],[0],[3],[4],[2,3],[3,3],[3,2],[0,1],[1,0],[1,4],[161]];
  for(const xs of samples)for(const ys of samples)
    assert.equal(canSwap([2,3],[0,1],xs,ys),!!exchangeHonor([2,3],[0,1],xs,ys));
  assert(!allowedGrant(b,3,true,[],false));
  assert(!allowedGrant(b,3,false,[],true));
  assert(allowedGrant(b,3,true,[b.grant.key],true));
});

test("public and private piles, attack flags and phase limits keep independent lifetimes",()=>{
  const [restrict,raise,capacity,grant]=fieldPrograms;
  const flags=[restrict.release[4][1],raise.release[4][1],raise.release[4][1]];
  assert.equal(fieldQuota(flags,true,0),0);
  assert.equal(fieldQuota(flags,true,2),1);
  assert.equal(fieldQuota(flags,false,2),2);
  assert.equal(fieldBonus(raise.versionKey,flags),2);
  assert.equal(fieldBonus(restrict.versionKey,flags),undefined);
  assert.equal(fieldLimit(capacity.versionKey,6),6);
  assert.equal(fieldLimit(restrict.versionKey,6),0);
  assert(privateStore(restrict.versionKey));assert(privateStore(capacity.versionKey));
  assert(!privateStore(raise.versionKey));
  assert(allowedGrant(grant,1,true,[],false));
  assert(!allowedGrant(grant,1,true,[grant.grant.key],false));
});

test("yielding between actions preserves the exact replay before and after awakening",async()=>{
  for(const revision of [0,31,32,33,146,148]){
    const args=["msgs-263-classic",139,revision,1];
    const direct=thirdAt(...args),paced=await thirdAtAsync(...args);
    assert.equal(paced.state.revision,revision);
    assert.deepEqual(paced.state,direct.state);
    assert.deepEqual(paced.moves,direct.moves);
    assert.equal(encode(paced),encode(direct));
  }
});

test("real field ballots hide all cards, reconstruct every option and authenticate the selected physical route",()=>{
  for(const [v,seed,variant,rev] of [
    ["msgs-3990-classic",1,0,64],["msgs-263-classic",139,1,36],
    ["msgs-263-classic",139,1,146],["msgs-263-classic",139,1,148],
  ]){
    const m=thirdAt(v,seed,rev,variant),s=project(m.state),a=decideThird(m.state,v,variant),c=command(a);
    const t=project(submit(m,a).state);
    const other=perspective(m.state,(s.actor+1)%s.people.length);
    assert.equal(other.prompt.title,"选择中");assert.deepEqual(other.prompt.options,[]);
    assert.deepEqual(other.actions,[]);assert(fieldMatches(s,t,c));
    assert(!fieldMatches(s,t,{...c,choice:(c.choice+1)%s.count}));
    const absent=structuredClone(s);delete absent.pilot.field;
    assert(!fieldMatches(absent,t,c));
    for(const change of [
      w=>w.id++,w=>w.menu.reverse(),w=>w.menu.pop(),w=>w.menu[0]=[255],w=>w.stage="host",w=>w.taken.push(161),
    ]){
      const bad=structuredClone(s);change(bad.pilot.field);
      assert(!fieldMatches(bad,t,c),String(change));
    }
  }
});
