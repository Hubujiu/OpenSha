import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidatePlan,candidatePrograms,checkInstalledProfile,checkRawReviews,digest,replayCandidate,selectCandidate} from './programs.mjs';
import {quota} from '../../engine/skill-dsl/challenge-book.ts';
import {targetAllows} from '../../engine/atomic/challenges.ts';

const json=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
const plan=await candidatePlan();
const emit=key=>selectCandidate(plan,'--emit',key);
const bytes=value=>JSON.stringify(value)+'\n';
const page=id=>plan.materials.find(s=>s.skillPageId===id&&!s.historical&&s.mode==='经典');

test('candidate plan accounts for every mode and material without opening admission',()=>{
  assert.equal(plan.admission,'material-only');
  const source=[...json('skills'),...json('unlinked')],modes=[...json('legacy-versions'),...json('legacy-exclusions')];
  assert.deepEqual(plan.materials.map(r=>r.materialId),source.map(s=>s.id));
  assert.deepEqual(new Set(plan.groups.map(r=>r.versionKey).filter(Boolean)),new Set(modes.map(m=>m[0])));
  assert.equal(plan.groups.length,plan.counts.modes+plan.counts.extraModes);
  assert.equal(plan.materials.filter(r=>!r.reasons.length).length,plan.skills.length);
  assert.equal(plan.groups.filter(r=>!r.reasons.length).length,plan.heroes.length);
  assert(plan.materials.filter(s=>s.historical).every(s=>s.reasons.includes('historical')));
  assert(plan.materials.filter(s=>s.generalPageId===null).every(s=>s.reasons.includes('unlinked-owner')));
  for(const r of plan.materials.filter(s=>s.skillPageId===1059&&s.mode!=='经典'))
    assert(r.reasons.includes('unreviewed-mode'));
  assert(page(16786).reasons.includes('source-unavailable'));
  assert(page(2476).reasons.includes('installed-distance-scope-narrower'));
  for(const id of [16786,2476])assert.throws(()=>selectCandidate(plan,'--skill',page(id).materialId));
  assert.equal(replayCandidate(plan,bytes(plan)).verified,'--plan');
});

test('classic 1059 binds its own quota, cost, post-payment reach and damage',()=>{
  const candidate=emit('msgs-1058-classic');
  const {input,compiled:[rule]}=candidate;
  assert.equal(input.admission,'material-only');
  assert.equal(input.sourceDigest,'04e2d0945473989b8499fc5f15ed9a4ae482b9d6352f7c7a8efd662822706669');
  assert.equal(input.heroDigest,'a209b9933101af97545f93c007fbb2036aba16150020ff94661ae0e5f22ac305');
  assert.equal(input.evidence[0].material.skillRevision,39432);
  assert.deepEqual(rule.prices,[['hp',1,'hp',-1],['discardSlot','weapon','weapon',2]]);
  assert.deepEqual(rule.body,[['paid',[['damage','owner','target',1]]]]);
  assert.equal(rule.timing,'play');
  assert.equal(quota(rule,1),quota(rule,2));
  const permits=(active,other,spent,range)=>targetAllows(rule.filters,active,other,spent,false,false,range);
  assert(permits(true,true,false,true));
  assert(!permits(true,true,false,false));
  assert(!permits(true,true,true,true));
  assert(!permits(true,false,false,true));
  assert(!permits(false,true,false,true));
  assert.equal(replayCandidate(plan,bytes(candidate)).verified,'--emit');
});

test('a registered version is generated independently and matches each installed program',()=>{
  const {input,compiled}=emit('msgs-351-classic');
  assert.equal(input.sourceDigest,'fe78dcef50c2b3fc06eeabf407714bcf98b2bf473e6c27a5ecc4f122ac4986e0');
  assert.equal(input.heroDigest,'9bd772ec971d0fda649154f8a37a11ec9a7b1ed16606afe0bba8e1f43d0fe090');
  assert.equal(compiled.pack.rules[0].point,'@unlimitedUse');
  assert.equal(emit('msgs-1536-classic').input.hero.skills[0].programs[0].kind,'action');
});

test('a reviewed slot cannot silently stand in for other skills or matching text',()=>{
  const id=page(3606).materialId,skill=selectCandidate(plan,'--skill',id);
  assert.equal(replayCandidate(plan,bytes(skill)).verified,'--skill');
  assert.deepEqual(skill.groupReasons,['missing-programs']);
  assert.throws(()=>emit('msgs-2086-classic'),/No complete/);
  const other=selectCandidate(plan,'--skill',page(3920).materialId);
  assert.equal(other.evidence.material.ruleFingerprint,skill.evidence.material.ruleFingerprint);
  assert.throws(()=>replayCandidate(plan,bytes({...skill,evidence:other.evidence})),/canonical/);
  assert.throws(()=>replayCandidate(plan,bytes({...skill,groupReasons:[]})),/canonical/);
});

test('canonical replay rejects self-signed omissions, mode transfers and changed executable data',()=>{
  for(const change of [
    ({input})=>input.admission='approved',
    ({input})=>input.hero.skills.pop(),
    ({input})=>input.hero.profile.hp++,
    ({input})=>input.evidence[0].material.mode='国战',
    ({input})=>input.evidence[0].material.generalRevision++,
    ({input})=>input.evidence[0].material.skillRevision++,
    ({input})=>input.hero.skills[0].programs[0].data.filters=[],
    ({compiled})=>compiled[0].frequency='target',
  ]){
    const copy=structuredClone(emit('msgs-1058-classic'));
    change(copy);
    copy.input.heroDigest=digest(copy.input.hero);
    copy.input.sourceDigest=digest(copy.input.evidence);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
  const valid=bytes(emit('msgs-1058-classic'));
  assert.throws(()=>replayCandidate(plan,'{"input":{},'+valid.slice(1)),/canonical/);
});

test('exact reviews require present, unique and verified current pages and source analysis',()=>{
  const generals=json('generals'),skills=json('skills'),report=json('evidence');
  const s=skills.find(r=>r.id===page(1059).materialId),others=skills.filter(r=>r!==s);
  const generate=(rows,analysis=report)=>candidatePrograms({generals,skills:rows},analysis);
  for(const changed of [[],[s,s],[{...s,version:'国战'}],[{...s,historical:'原版'}],
    [{...s,ruleFingerprint:page(353).ruleFingerprint}],[{...s,generalId:'biligame-msgs:general:351'}],
    [{...s,source:{...s.source,revisionId:s.source.revisionId+1}}]])
    assert.throws(()=>generate([...others,...changed]));
  assert.throws(()=>generate(skills,{...report,analyzed:report.analyzed.filter(a=>a.id!==s.id)}),/unresolved/);
  assert.throws(()=>checkRawReviews({generalPages:[],skillPages:[]}),/original/);
});

test('installation cannot drop a version key or accept a stale source revision',()=>{
  for(const key of ['msgs-351-classic','msgs-1058-classic']){
    const {hero,evidence}=emit(key).input;
    const revision=evidence[0].material.generalRevision;
    const normalized={...hero.profile,versionKey:key};
    assert.equal(Object.hasOwn(hero.profile,'versionKey'),key==='msgs-1058-classic');
    checkInstalledProfile(hero.profile,key,revision,normalized);
    checkInstalledProfile(hero.profile,key,revision,{...normalized,revision});
    for(const mismatch of [{revision:revision+1},{revision:null},{revision:String(revision)},{versionKey:undefined}])
      assert.throws(()=>checkInstalledProfile(hero.profile,key,revision,{...normalized,...mismatch}),/identity/);
    assert.throws(()=>checkInstalledProfile({...hero.profile,versionKey:'other'},key,revision,normalized),/version/);
  }
});

test('a fabricated in-memory plan is not a trusted verifier for itself',()=>{
  const fake=structuredClone(plan);
  fake.heroes[0].input.admission='approved';
  assert.throws(()=>replayCandidate(fake,bytes(fake.heroes[0])),/regenerated/);
  assert.throws(()=>{plan.heroes[0].input.admission='approved';},TypeError);
});
