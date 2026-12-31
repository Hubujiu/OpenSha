import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidatePlan,digest,selectCandidate} from '../skill-materials/programs.mjs';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {installedCatalog} from '../../engine/skill-dsl/catalog.ts';
import {installedIdentity} from '../../standard/unified-identity.ts';
import {poolKeys} from '../../content/installed-pool.ts';
import {compileIntake,compilePlan,requireCompiled,noImports} from './compile.mjs';
import {screen} from './screen.mjs';
import {combinations,trialPlans} from './trials.mjs';

const root=new URL('../../',import.meta.url);
const read=file=>readFileSync(new URL(file,root),'utf8').replaceAll('\r\n','\n');
const plan=await candidatePlan();
const compile=async inputs=>compilePlan(plan,inputs);
const emit=key=>selectCandidate(plan,'--emit',key);
const bytes=record=>JSON.stringify(record)+'\n';
const classic='msgs-1058-classic',base='msgs-351-classic',installed='msgs-1536-classic';
const fresh=emit(classic);
const active=bytes(fresh);

test('reviewed groups produce complete isolated builds without modifying the live catalog',async()=>{
  const before=structuredClone(installedIdentity());
  const staged=await compileIntake();
  assert.equal(staged.scope,'isolated-identity-build');
  assert.deepEqual(staged.baseline,heroCatalog.map(h=>h.versionKey));
  assert.deepEqual(staged.baseline,poolKeys);
  assert.equal(staged.baseline.length,79);
  const entries=new Map(staged.checks.map(c=>[c.versionKey,c]));
  assert.deepEqual([...entries.keys()],screen(plan).batch);
  assert.deepEqual(staged.additions,staged.checks.filter(c=>!c.installed).map(c=>c.versionKey));
  assert(staged.additions.includes(classic));
  const counterpart='msgs-1178-classic';
  assert(staged.additions.includes(counterpart));
  const [injured,retrial]=entries.get(counterpart).compiled.flatMap(s=>s.executables);
  assert.equal(injured.point,'injured');
  assert.equal(injured.repeat,'point');
  assert.equal(retrial.point,'retrial');
  assert.equal(retrial.announce,'鬼才');
  assert.deepEqual(retrial.conditions,[{fact:'zone',allowed:['hand','equipment']}]);
  for(const [name,data] of Object.entries(staged.artifacts)){
    assert(data.includes(counterpart),name);
    assert(!read(name).includes(counterpart),name);
  }
  assert.equal(entries.get(classic).revision,41720);
  assert.equal(entries.get(classic).evidence[0].material.skillRevision,39432);
  assert.equal(entries.get(classic).compiled[0].executables[0].frequency,'play');
  assert.equal(entries.get(base).compiled[0].executables[0].id,9);
  assert.equal(entries.get(installed).compiled[0].executables[0].id,200001);
  assert.equal(staged.source,digest(staged.checks));
  for(const [name,data] of Object.entries(staged.artifacts)){
    assert(data.includes(classic),name);
    assert(!read(name).includes(classic),name);
    assert(!data.includes('undefined'),name);
  }
  assert.equal(read('content/compiled/identity-imports.ts'),noImports);
  assert.equal(installedCatalog.heroes.length,79);
  assert.deepEqual(installedIdentity(),before);
  assert(!poolKeys.includes(classic));
});

test('reinstalling existing v2 and v3 groups reproduces every production artifact',async()=>{
  const stage=await compile([base,installed].map(key=>bytes(emit(key))));
  assert.deepEqual(stage.additions,[]);
  for(const [name,data] of Object.entries(stage.artifacts))assert.equal(data,read(name),name);
});

test('partitions cover every nonempty subset once, independent of request order',()=>{
  const keys=['a','b','c','d'],all={index:1,total:1};
  const expected=[...combinations(keys,all)];
  assert.equal(expected.length,15);
  assert.equal(new Set(expected.map(row=>JSON.stringify(row.keys))).size,15);
  for(const key of keys)assert.equal(expected.filter(row=>row.keys.includes(key)).length,8);
  for(const total of [1,2,3,4,7,15]){
    const union=Array.from({length:total},(_,i)=>[...combinations(keys,{index:i+1,total})]).flat();
    assert.deepEqual(union.sort((a,b)=>Number(a.id)-Number(b.id)),expected);
  }
  assert.throws(()=>[...combinations([],all)],/distinct new candidates/);
  assert.throws(()=>[...combinations(['b','b'],all)],/distinct new candidates/);
  assert.throws(()=>[...combinations(['a'],{index:1,total:2})],/empty trial partition/);
  const versions=[classic,'msgs-1178-classic'];
  const a=[...trialPlans(plan,{versions,part:all})];
  const b=[...trialPlans(plan,{versions:versions.toReversed(),part:all})];
  assert.deepEqual(a,b);
  assert.deepEqual(a.map(t=>t.plan.additions),[[versions[1]],[classic],versions.toReversed()]);
  assert.equal(new Set(a.map(t=>t.plan.source)).size,3);
  for(const item of a)assert.equal(item.source,a.at(-1).plan.source);
  assert.throws(()=>[...trialPlans(plan,{versions:[classic,base],part:all})],/new version keys/);
});

test('every nonempty subset of the four original additions links in canonical order',()=>{
  const batch=compilePlan(plan);
  const original=[1178,467,1058,2150].map(page=>'msgs-'+page+'-classic');
  const keys=batch.additions.filter(key=>original.includes(key));
  assert.equal(keys.length,original.length);
  const records=new Map([...keys,base,installed].map(key=>[key,bytes(emit(key))]));
  const results=new Set();
  for(let mask=1;mask<2**keys.length;mask++){
    const selected=keys.filter((_,index)=>mask&(1<<index));
    const build=members=>compilePlan(plan,members.map(key=>records.get(key)));
    const subset=build(selected);
    assert.deepEqual(subset.additions,selected);
    assert.deepEqual(subset.baseline,poolKeys);
    assert.deepEqual(subset.checks,batch.checks.filter(c=>selected.includes(c.versionKey)));
    assert.deepEqual(build(selected.toReversed()),subset);
    // Rechecking existing v2 and v3 editions must not change the new
    // programs or either baseline slot. Only the review manifest grows.
    const mixed=build([installed,...selected.toReversed(),base]);
    assert.deepEqual(mixed.artifacts,subset.artifacts);
    assert.deepEqual(mixed.additions,selected);
    assert.equal(mixed.checks.length,selected.length+2);
    for(const text of Object.values(subset.artifacts)){
      for(const key of keys)assert.equal(text.includes(key),selected.includes(key),key);
    }
    results.add(subset.source);
  }
  assert.equal(results.size,15);
  assert.deepEqual(installedCatalog.heroes.map(h=>h.versionKey),poolKeys);
});

test('the staged compiler refuses partial, duplicated and self-certified inputs',async()=>{
  const one=selectCandidate(plan,'--skill',fresh.input.evidence[0].material.materialId);
  await assert.rejects(compile([]),/complete hero candidates/);
  await assert.rejects(compile([active,active]),/Duplicate candidate/);
  await assert.rejects(compile([bytes(one)]),/complete reviewed hero/);
  await assert.rejects(compile([active+' ']),/canonical file/);
  let reads=0;
  const getter=Object.defineProperty([],0,{enumerable:true,get(){reads++;return active}});
  const proxy=new Proxy([active],{get(){reads++;return 1}});
  const iterable=Object.assign([active],{*[Symbol.iterator](){reads++;yield active}});
  for(const invalid of [Array(1),getter,proxy,iterable])await assert.rejects(compile(invalid));
  assert.equal(reads,0);
  for(const patch of [
    x=>x.hero.skills.pop(), x=>x.evidence.pop(),x=>x.hero.profile.hp++,
    x=>x.hero.skills[0].programs[0].data.frequency='target',
    x=>x.evidence[0].material.skillRevision++,x=>x.evidence[0].material.mode='国战',
    x=>x.evidence[0].material.versionKey='msgs-1065-classic',
    x=>x.hero.versionKey='msgs-1065-classic',x=>x.hero.skills[0].key='msgs-1065-classic/sk-4656',
    x=>x.hero.skills[0].programs[0].data.id=500001,
  ]){
    const forged=structuredClone(fresh);
    patch(forged.input);
    forged.input.sourceDigest=digest(forged.input.evidence);
    forged.input.heroDigest=digest(forged.input.hero);
    assert.notEqual(bytes(forged),active);
    await assert.rejects(compile([bytes(forged)]),/canonical file|No complete reviewed program/);
  }
});

test('registered history, gift, transfer, rule and offer programs are recompiled in slot order without an import path',async()=>{
  const mixed=emit('msgs-13406-classic'),counter=emit('msgs-2846-classic');
  const additional=[2762,3986,2797,17464,3439,2224,3300,2200].map(id=>emit('msgs-'+id+'-classic'));
  const stage=await compile([mixed,counter,...additional].map(bytes));
  assert.deepEqual(stage.additions,[]);
  const index=new Map(stage.checks.map(h=>[h.versionKey,h]));
  assert.deepEqual(stage,await compile([...additional,counter,mixed].reverse().map(bytes)));
  for(const group of [mixed,counter])assert.deepEqual(index.get(group.input.hero.versionKey).compiled[0].executables,group.compiled);
  for(const group of additional){
    const slots=index.get(group.input.hero.versionKey).compiled.map(s=>s.executables);
    assert.deepEqual(slots.length===1?slots[0]:slots,group.compiled);
  }
  for(const [name,data] of Object.entries(stage.artifacts))assert.equal(data,read(name),name);
  for(const change of [
    a=>a.reverse(),a=>a.pop(),a=>a[0].data.skills[0].rules.splice(1,1),
    a=>a[1].data.body[0][1]=3,a=>a[1].data.key=counter.input.hero.skills[0].key,
  ]){
    const copy=structuredClone(mixed);
    change(copy.input.hero.skills[0].programs);
    copy.input.heroDigest=digest(copy.input.hero);
    await assert.rejects(compile([bytes(copy)]),/canonical file/);
  }
});

test('only immutable compiler results can request a stage, independent of selection order',async t=>{
  const {newStage,buildStage,runStage}=await import('./stage.mjs');
  const {rmSync,readdirSync}=await import('node:fs');
  const staged=await compile([active,bytes(emit(base))]);
  assert.deepEqual(staged,await compile([bytes(emit(base)),active]));
  requireCompiled(staged);
  assert.throws(()=>staged.checks[0].compiled[0].executables[0].id++);
  assert.throws(()=>staged.artifacts['../other.ts']='');
  const dir=newStage();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  assert.throws(()=>buildStage(dir,structuredClone(staged)),/freshly compiled/);
  assert.throws(()=>runStage(dir,staged),/matching staged/);
  assert.throws(()=>buildStage(dir+'/..',staged),/fresh staging/);
  assert.deepEqual(readdirSync(dir),[]);
});

test('stage cache excludes concurrent native objects and their transient files',async t=>{
  const {copyBuildInputs}=await import('./stage.mjs');
  const {mkdtempSync,mkdirSync,readdirSync,rmSync,writeFileSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {resolve}=await import('node:path');
  const dir=mkdtempSync(resolve(tmpdir(),'opensha-stage-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const source=resolve(dir,'source'),dest=resolve(dir,'dest');
  mkdirSync(resolve(source,'OpenSha'),{recursive:true});
  const keep=['c','c.hash','ilean','ilean.hash','olean','olean.hash','trace'];
  for(const ext of [...keep,'c.o.export','c.o.export.hash','c.o.export.trace','c.o-203fb09f.export.tmp','olean.tmp']){
    writeFileSync(resolve(source,'OpenSha','Extension.'+ext),ext);
  }
  copyBuildInputs(source,dest);
  assert.deepEqual(readdirSync(resolve(dest,'OpenSha')).sort(),keep.map(ext=>'Extension.'+ext));
  for(const ext of keep)assert.equal(readFileSync(resolve(dest,'OpenSha','Extension.'+ext),'utf8'),ext);
});
