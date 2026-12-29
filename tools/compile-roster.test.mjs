import assert from 'node:assert/strict';
import {test} from 'node:test';
import {heroCatalog} from '../content/hero-catalog.ts';
import {heroSkillBindings} from '../content/hero-skill-bindings.ts';
import {historicalPilotOrder} from '../content/identity-order.ts';
import {productionCatalog} from '../engine/skill-dsl/catalog.ts';
import {roster,pilotRoster} from '../engine/generated.ts';
import {buildRoster,standardPrograms,profileRows,linkPrograms,standardLibraries} from './compile-roster.mjs';

test('the historical export order and every installed rule binding follow the source roster',()=>{
  const {profiles,links}=buildRoster();
  assert.deepEqual(profiles,{roster,pilot:pilotRoster});
  const slots=new Map(links);
  assert.equal(slots.size,links.length);
  assert.equal(links.length,133);
  assert.equal(links.flatMap(([,s])=>s.rules).length,139);
  assert.equal(productionCatalog.heroes.length,79);
  for(const h of heroSkillBindings){
    const entry=productionCatalog.heroes.find(t=>t.versionKey===h.versionKey);
    assert.deepEqual(h.skills.map(s=>s.key),entry.profile.skills);
    h.skills.forEach((s,i)=>{
      const q=s.key.includes('/sk-')?s.key:h.versionKey+'/'+s.key;
      const spec=slots.get(q);
      assert.deepEqual(spec.rules,entry.skills[i].programs.map(p=>p.executable.id));
      assert.deepEqual(spec.rules,s.dslRuleIds);
      assert.deepEqual(spec.formats??spec.rules.map(()=>spec.schema),s.dslRuleSchemas);
      assert.equal(spec.schema,s.dslSourceSchema);
      assert(slots.delete(q));
    });
  }
  assert.equal(slots.size,0);
  assert.deepEqual(links.find(([,s])=>s.formats)[1].formats,[2,2,2,2,3]);
  const reversed=profileRows([...heroCatalog].reverse(),historicalPilotOrder);
  assert.deepEqual(reversed.pilot,pilotRoster);
});

test('unknown, duplicate or cross-owner programs cannot cover a missing skill',()=>{
  const bad=(ps,re)=>assert.throws(()=>linkPrograms(heroCatalog,standardLibraries,ps),re);
  const p=standardPrograms.find(x=>x.order!=='equipment');
  bad([...standardPrograms,p],/Duplicate/);
  bad(standardPrograms.filter(x=>x.key!==p.key),/Unbound/);
  for(const patch of [{key:'fake'},{versionKey:'msgs-999999-classic'},{id:0},{id:9},{order:'equipment'}]){
    bad(standardPrograms.map(x=>x===p?{...p,...patch}:x),/Unowned|Duplicate|Invalid/);
  }
  const repeated=standardLibraries.concat(standardLibraries[0]);
  assert.throws(()=>linkPrograms(heroCatalog,repeated,standardPrograms),/Duplicate/);
  const changed=structuredClone(heroCatalog);
  const owner=changed.find(r=>r.versionKey==='msgs-13406-classic');
  const bundle=JSON.parse(owner.identity.rulePack);
  bundle.rules[0].replace.fix.n=0;
  owner.identity.rulePack=JSON.stringify(bundle);
  assert.throws(()=>linkPrograms(changed,standardLibraries,standardPrograms),/disagrees/);
});

test('historical slots are stable and new qualified rows append after the old prefix',()=>{
  const v='msgs-990000-classic',k=v+'/sk-990001',profile={versionKey:v,name:'样例',gender:'女',faction:'蜀',hp:4,skills:[k]};
  const plus=general=>[{versionKey:v,general,identity:{}},...heroCatalog];
  const {pilot}=profileRows(plus(profile),historicalPilotOrder);
  assert.deepEqual(pilot.slice(0,-1),pilotRoster);
  assert.equal(pilot.at(-1).name,v);
  for(const order of [[...historicalPilotOrder,0],[...historicalPilotOrder,historicalPilotOrder[0]]]){
    assert.throws(()=>profileRows(plus(profile),order),/historical/);
  }
  for(const patch of [{hp:0},{hp:2.5},{gender:'?'},{faction:'?'},{skills:[]},{skills:[k,k]},
    {versionKey:'msgs-2-classic'},{skills:['msgs-990000-classic/sk-1/sk-2']},
    {skills:['msgs-990001-classic/sk-1']},{skills:[v+'/sk-1"\n#eval 1']}])
    assert.throws(()=>profileRows(plus({...profile,...patch}),historicalPilotOrder));
});

test('every catalog credential is bound to a current owner, skill, mode, revision and text fingerprint',async()=>{
  const {catalogSource,admitCatalog}=await import('../engine/skill-dsl/catalog.ts');
  const {sourceReferences,sourceSnapshot}=await import('./compile-roster.mjs');
  const {heroes}=JSON.parse(catalogSource);
  const snapshot=sourceSnapshot(),byId=new Map(snapshot.skills.map(s=>[s.id,s]));
  const seen=new Set();
  for(const h of heroes){
    const input={version:3,heroes:[h]},receipt=admitCatalog(JSON.stringify(input));
    for(const [i,s] of h.skills.entries()){
      const r=s.reference,source=byId.get(r.material);
      assert(source&&!source.historical&&!source.derived&&!seen.has(r.material));
      seen.add(r.material);
      assert.equal(r.generalPageId,source.generalSource.pageId);
      assert.equal(r.generalRevision,source.generalSource.revisionId);
      assert.equal(r.skillPageId,source.source.pageId);
      assert.equal(r.skillRevision,source.source.revisionId);
      assert.equal(r.mode,source.version);
      assert.equal(r.ruleFingerprint,source.ruleFingerprint);
      assert.deepEqual(r.types,source.types);
      assert.deepEqual(receipt.heroes[0].skills[i].reference,r);
      assert(Object.isFrozen(receipt.heroes[0].skills[i].reference.types));
      for(const patch of [null,{generalPageId:r.generalPageId+1},{generalRevision:r.generalRevision+1},
        {skillPageId:r.skillPageId+1},{skillRevision:r.skillRevision-1},{mode:'国战'},
        {ruleFingerprint:'0'.repeat(64)},{types:[]},{material:r.material+'legacy'}]){
        if(patch)s.reference={...r,...patch};
        else delete s.reference;
        assert.throws(()=>admitCatalog(JSON.stringify(input)),/altered version/);
        s.reference=r;
      }
    }
  }
  assert.equal(seen.size,133);
  const old=structuredClone(heroCatalog),p=old.find(r=>r.general.revision);
  p.general.revision--;
  assert.throws(()=>sourceReferences(old,snapshot),/Stale general source/);
});
