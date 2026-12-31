import assert from 'node:assert/strict';
import {test} from 'node:test';
import {heroCatalog} from '../content/hero-catalog.ts';
import {heroSkillBindings} from '../content/hero-skill-bindings.ts';
import {historicalPilotOrder} from '../content/identity-order.ts';
import {productionCatalog} from '../engine/skill-dsl/catalog.ts';
import {roster,pilotRoster,progressions} from '../engine/generated.ts';
import {linkGrants} from '../engine/skill-dsl/grants.ts';
import {singleLedgers,requireCapacity} from '../engine/skill-dsl/channels.ts';
import {compileRefunds} from '../engine/skill-dsl/refunds.ts';
import {compileReserves} from '../engine/skill-dsl/reserves.ts';
import {compileProgress} from '../engine/skill-dsl/progress.ts';
import {compileStaged} from '../engine/skill-dsl/staged.ts';
import {fieldPrograms,progressPrograms} from '../engine/skill-dsl/installed.ts';
import {has,learned,publicSkills} from '../engine/abilities/loadout.ts';
import {loadout} from '../engine/intent.ts';
import {buildRoster,standardPrograms,profileRows,renderRoster,linkPrograms,standardLibraries} from './compile-roster.mjs';

test('the historical export order and every installed rule binding follow the source roster',()=>{
  const {profiles,links,grants}=buildRoster();
  assert.deepEqual(grants,progressions);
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

test('single shared histories cannot be claimed twice, even across separate compilations',()=>{
  const programs=productionCatalog.heroes.flatMap(h=>h.skills.flatMap(s=>s.programs));
  const compilers={progress:compileProgress,refund:compileRefunds,reserve:compileReserves,staged:compileStaged};
  for(const port of singleLedgers){
    const claims=programs.filter(p=>p.capabilities.includes(port));
    assert.equal(claims.length,1,port);
    const [{executable:p,kind,capabilities}]=claims;
    const compile=compilers[kind];
    const versionKey='msgs-987654-classic';
    const second={...p,versionKey,key:versionKey+'/sk-123456',id:p.id+8000};
    const copy=()=>structuredClone([p,second]);
    const separate=copy().map(a=>compile([a])[0]);
    const check=error=>error.message==='Invalid skill DSL: overlapping shared ledger '+port;
    assert.throws(()=>compile(copy()),check);
    assert.throws(()=>requireCapacity([capabilities,capabilities]),check);
    const holders=separate.map(({versionKey,key})=>({versionKey,general:{skills:[key]},identity:{}}));
    assert.throws(()=>linkPrograms(holders,[],separate),check);
    assert.throws(()=>linkPrograms(holders,[],separate.reverse()),check);
  }
  // Independent owners can still subscribe to the same event when their
  // state is local. Neither a family nor a generic draw is exclusive.
  const source=standardPrograms.find(p=>p.flow==='equip');
  const other={...source,versionKey:'msgs-123456-classic',key:'msgs-123456-classic/sk-456789',id:source.id+90};
  const pair=compileStaged([structuredClone(source),structuredClone(other)]);
  const holders=pair.map(({versionKey,key})=>({versionKey,general:{skills:[key]},identity:{}}));
  assert.equal(linkPrograms(holders,[],pair).length,2);
  assert.doesNotThrow(()=>requireCapacity([['card.draw'],['card.draw']]));
});

test('the five-seat projection preserves product order and historical rule names independently',()=>{
  const lists=[heroCatalog,[...heroCatalog].reverse()];
  for(const heroes of lists){
    const profiles=profileRows(heroes,historicalPilotOrder);
    assert.deepEqual(profiles.pilot,pilotRoster);
    const source=renderRoster(profiles,heroes).split('def identityBindings')[1];
    const projection=Array.from(source.matchAll(/\("([^"]+)","([^"]+)"\)/gu),m=>m.slice(1));
    assert.deepEqual(projection,heroes.map(({versionKey,general})=>[versionKey,general.versionKey??general.name]));
    assert.deepEqual(new Set(projection.map(pair=>pair[1])),new Set([...roster,...pilotRoster].map(h=>h.name)));
  }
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

test('each learned ability requires its own printed source and exact receipt',()=>{
  const grants=linkGrants(heroCatalog,fieldPrograms,progressPrograms);
  assert.deepEqual(grants,progressions);
  assert(Object.isFrozen(grants)&&grants.every(Object.isFrozen));
  assert(grants.some(r=>r.receipt==='threshold')&&grants.some(r=>r.receipt==='growth'));
  for(const r of grants){
    const {general}=heroCatalog.find(h=>h.versionKey===r.version);
    const p={general,spent:[r.source]};
    const threshold=r.receipt==='threshold';
    const earned={awakened:threshold,returned:!threshold};
    const wrong={awakened:!threshold,returned:threshold};
    const skills=general.skills.filter(k=>k!==r.revoke).concat(r.grant);
    assert.deepEqual(loadout(r.version,earned,false),skills);
    assert.deepEqual(loadout(r.version,wrong,false),general.skills);
    assert.deepEqual(publicSkills(p),skills);
    assert(has(p,r.grant)&&learned(p,r.grant));
    if(r.revoke)assert(!has(p,r.revoke));
    const other=heroCatalog.find(h=>h.general.versionKey&&h.versionKey!==r.version).general;
    for(const holder of [other,{...general,versionKey:other.versionKey},
      {...general,skills:general.skills.filter(k=>k!==r.source)}]){
      const forged={general:holder,spent:[r.source]};
      assert(!has(forged,r.grant)&&!learned(forged,r.grant));
      assert.deepEqual(publicSkills(forged),holder.skills);
    }
  }
});

test('grant linking rejects missing piles, conflicting issuers and printed or orphaned grants',()=>{
  const activate=fieldPrograms.find(a=>a.form==='threshold');
  const evolve=progressPrograms.find(a=>a.grant);
  const reject=(heroes,fields,plans,error)=>assert.throws(()=>linkGrants(heroes,fields,plans),error);
  reject(heroCatalog,[...fieldPrograms,activate],progressPrograms,/duplicate grant/);
  reject(heroCatalog,fieldPrograms.filter(a=>a.form!=='collect'),progressPrograms,/missing grant pile/);
  reject(heroCatalog,fieldPrograms,[evolve],/missing grant source/);
  reject(heroCatalog,fieldPrograms,progressPrograms.map(a=>a===evolve?{...a,id:activate.id}:a),/duplicate grant/);
  for(const key of [evolve.grant.key,activate.grant.key]){
    const heroes=structuredClone(heroCatalog);
    heroes[0].general.skills.push(key);
    reject(heroes,fieldPrograms,progressPrograms,/unbound grant/);
  }
  for(const key of [activate.key,evolve.key,evolve.revoke]){
    const heroes=structuredClone(heroCatalog);
    const h=heroes.find(h=>h.general.skills.includes(key));
    h.general.skills=h.general.skills.filter(k=>k!==key);
    reject(heroes,fieldPrograms,progressPrograms,/unbound grant/);
  }
});

test('grant plans bootstrap without a previous export and reject stale generated data',async t=>{
  const {mkdirSync,mkdtempSync,cpSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {resolve,dirname}=await import('node:path');
  const {spawnSync}=await import('node:child_process');
  const dir=mkdtempSync(resolve(tmpdir(),'opensha-grants-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for(const file of ['content/hero-catalog.ts','content/skill-fields.ts','content/skill-progress.ts',
      'content/compiled/identity-imports.ts','engine/skill-dsl/data.ts','engine/skill-dsl/channels.ts','engine/skill-dsl/fields.ts',
      'engine/skill-dsl/progress.ts','engine/skill-dsl/grants.ts','tools/compile-fields.mjs',
      'tools/compile-progress.mjs','tools/compile-grants.mjs']){
    const dest=resolve(dir,file);
    mkdirSync(dirname(dest),{recursive:true});
    cpSync(new URL('../'+file,import.meta.url),dest);
  }
  mkdirSync(resolve(dir,'formal/OpenSha'),{recursive:true});
  const run=(name,mode,stale=false)=>{
    const p=spawnSync(process.execPath,['tools/compile-'+name+'.mjs',mode],{cwd:dir,encoding:'utf8'});
    if(p.error)throw p.error;
    assert.equal(p.status,stale?1:0,p.stderr);
    if(stale)assert.match(p.stderr,/Generated skill grants differ/);
  };
  const emit=grants=>writeFileSync(resolve(dir,'engine/generated.ts'),'export const progressions='+JSON.stringify(grants)+' as const;\n');
  for(const [name,book] of [['fields','FieldBook'],['progress','ProgressBook']]){
    run(name,'--write');
    const path='formal/OpenSha/'+book+'.lean';
    const bytes=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n');
    assert.equal(bytes(resolve(dir,path)),bytes(new URL('../'+path,import.meta.url)));
  }
  for(const name of ['fields','progress']){
    const stale=structuredClone(progressions);
    stale.find(r=>r.receipt===(name==='fields'?'threshold':'growth')).program++;
    emit(stale);
    run(name,'--check',true);
    emit(progressions);
    run(name,'--check');
  }
});
