import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidatePlan,digest,selectCandidate} from '../skill-materials/programs.mjs';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {unifiedIdentity} from '../../standard/unified-identity.ts';
import {poolKeys} from '../../content/identity-pool.ts';
import {compileIntake,noImports} from './compile.mjs';

const root=new URL('../../',import.meta.url);
const read=file=>readFileSync(new URL(file,root),'utf8').replaceAll('\r\n','\n');
const plan=await candidatePlan();
const emit=key=>selectCandidate(plan,'--emit',key);
const bytes=record=>JSON.stringify(record)+'\n';
const classic='msgs-1058-classic',base='msgs-351-classic',installed='msgs-1536-classic';
const fresh=emit(classic);
const active=bytes(fresh);

test('reviewed groups produce complete isolated builds without modifying the live catalog',async()=>{
  const before=structuredClone(unifiedIdentity());
  const staged=await compileIntake();
  assert.equal(staged.scope,'isolated-identity-build');
  assert.deepEqual(staged.baseline,heroCatalog.map(h=>h.versionKey));
  assert.deepEqual(staged.baseline,poolKeys);
  assert.equal(staged.baseline.length,79);
  const entries=new Map(staged.checks.map(c=>[c.versionKey,c]));
  assert.deepEqual([...entries.keys()],plan.heroes.map(h=>h.input.hero.versionKey));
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
  assert.equal(productionCatalog.heroes.length,79);
  assert.deepEqual(unifiedIdentity(),before);
  assert(!poolKeys.includes(classic));
});

test('reinstalling existing v2 and v3 groups reproduces every production artifact',async()=>{
  const stage=await compileIntake([base,installed].map(key=>bytes(emit(key))));
  assert.deepEqual(stage.additions,[]);
  for(const [name,data] of Object.entries(stage.artifacts))assert.equal(data,read(name),name);
});

test('the staged compiler refuses partial, duplicated and self-certified inputs',async()=>{
  const one=selectCandidate(plan,'--skill',fresh.input.evidence[0].material.materialId);
  await assert.rejects(compileIntake([]),/complete hero candidates/);
  await assert.rejects(compileIntake([active,active]),/Duplicate candidate/);
  await assert.rejects(compileIntake([bytes(one)]),/complete reviewed hero/);
  await assert.rejects(compileIntake([active+' ']),/canonical file/);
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
    await assert.rejects(compileIntake([bytes(forged)]),/canonical file|No complete reviewed program/);
  }
});

test('registered history, gift, transfer, rule and offer programs are recompiled in slot order without an import path',async()=>{
  const mixed=emit('msgs-13406-classic'),counter=emit('msgs-2846-classic');
  const additional=[2762,3986,2797,17464,3439,2224,3300,2200].map(id=>emit('msgs-'+id+'-classic'));
  const stage=await compileIntake([mixed,counter,...additional].map(bytes));
  assert.deepEqual(stage.additions,[]);
  assert.deepEqual(stage.checks.slice(0,2).map(h=>h.compiled[0].executables),[mixed.compiled,counter.compiled]);
  for(const [i,group] of additional.entries()){
    const slots=stage.checks[i+2].compiled.map(s=>s.executables);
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
    await assert.rejects(compileIntake([bytes(copy)]),/canonical file/);
  }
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
