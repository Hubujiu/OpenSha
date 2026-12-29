import assert from 'node:assert/strict';
import {candidatePlan,digest,replayCandidate} from '../skill-materials/programs.mjs';
import {buildRoster,standardLibraries,standardPrograms} from '../compile-roster.mjs';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {retainedSkills} from '../../content/skill-kinds.ts';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {compileEvents} from '../../engine/skill-dsl/events.ts';
import {compileQueries} from '../../engine/skill-dsl/queries.ts';
import {compileHistory} from '../../engine/skill-dsl/history.ts';
import {readPack} from '../../engine/ruleset/pack.ts';
import {compileOffers} from '../../engine/skill-dsl/offers.ts';
import {compileTransfers} from '../../engine/skill-dsl/transfers.ts';
import {compileGifts} from '../../engine/skill-dsl/gifts.ts';
import {compileActions} from '../../engine/skill-dsl/actions.ts';
import {compileChallenges} from '../../engine/skill-dsl/challenges.ts';
import {compileSkillLibrary} from '../../engine/skill-dsl/library.ts';

function empty(){
  return {importProfiles:[],importActions:[],importChallenges:[],importQueries:[],importEvents:[],importLibrary:[],importKinds:[]};
}

function source(data){
  const lines=['// Generated for a reviewed identity build by tools/identity-intake/index.mjs.'];
  for(const [k,v] of Object.entries(data))lines.push('export const '+k+'='+JSON.stringify(v)+' as const;');
  return lines.join('\n')+'\n';
}

export const noImports=source(empty());

const compilers=new Map([
  ['action',['importActions',compileActions]],['challenge',['importChallenges',compileChallenges]],
  ['query',['importQueries',compileQueries]],['event',['importEvents',compileEvents]],
]);

// Existing profiles can be audited without adding a production import
// route for each program family. Never stage a new slot in this branch.
const installedOnly=new Map([
  ['history',compileHistory],['gift',compileGifts],['transfer',compileTransfers],['offer',compileOffers],
]);

function collect(record,add){
  const {hero,evidence,mode}=record.input,{versionKey,profile,skills}=hero;
  assert.equal(mode,'经典');
  assert.equal(evidence.length,skills.length);
  assert.deepEqual(profile.skills,skills.map(s=>s.key));
  const revision=evidence[0].material.generalRevision;
  const existing=productionCatalog.heroes.find(h=>h.versionKey===versionKey);
  const compiled=[],library=[];
  for(const [i,s] of skills.entries()){
    const {material:r}=evidence[i];
    assert.equal(r.mode,mode);
    assert.equal(r.versionKey,versionKey);
    assert.equal(r.generalRevision,revision);
    assert.equal(s.source.revision,revision);
    assert(!r.derived&&r.ruleFingerprint&&r.materialId);
    if(existing){
      assert.equal(existing.skills[i].key,s.key,'Changed installed slot');
      const ref=existing.skills[i].reference;
      assert.deepEqual([ref.material,ref.mode,ref.generalRevision,ref.skillRevision,ref.ruleFingerprint,ref.types],
        [r.materialId,r.mode,r.generalRevision,r.skillRevision,r.ruleFingerprint,r.types],'Reference drift');
    }else{
      assert.equal(profile.versionKey,versionKey,'New versions require qualified identities');
      assert.equal(s.key,versionKey+'/'+r.skillId,'Unqualified imported slot');
      const kind=r.types.find(k=>k==='锁定技'||k==='觉醒技');
      if(kind)add.importKinds.push([s.key,r.skillPageId,r.skillRevision,kind]);
    }
    const executables=[],kinds=[];
    for(const {kind,data} of s.programs){
      assert.equal(data.versionKey,versionKey);
      if(kind==='library'){
        assert.equal(data.skills.length,1);
        assert.equal(data.skills[0].key,s.key);
        const out=compileSkillLibrary(JSON.stringify({version:2,heroes:[data]}));
        if(!existing){
          for(const rule of out.pack.rules)assert.equal(rule.bindTo?.skill?.name,s.key,'Imported library must bind the slot');
          library.push(data.skills[0]);
        }
        kinds.push(...out.pack.rules.map(()=>kind));
        executables.push(...out.pack.rules);
      }else if(kind==='rule'){
        assert(existing,'No import path for original rule packs');
        assert.equal(data.key,s.key);
        assert.equal(data.title,r.name);
        assert.equal(data.key,versionKey+'/'+r.skillId);
        const {rules}=readPack(JSON.stringify({version:1,rules:[data.rule],labels:[]}));
        assert.equal(rules.length,1);
        assert.deepEqual(rules[0].bindTo,{skill:{name:s.key}});
        kinds.push(kind);
        executables.push(rules[0]);
      }else if(installedOnly.has(kind)){
        assert(existing,'No import path for this audited program family');
        assert.equal(data.key,s.key);
        assert.equal(data.title,r.name);
        const rebuilt=installedOnly.get(kind)([data]);
        assert.equal(rebuilt.length,1);
        assert.equal(rebuilt[0].key,versionKey+'/'+r.skillId,'Foreign qualified skill');
        if(kind==='history')assert.equal(rebuilt[0].skillId,r.skillId,'Foreign skill receipt');
        kinds.push(kind);
        executables.push(rebuilt[0]);
      }else if(compilers.has(kind)){
        const [field,compile]=compilers.get(kind);
        assert.equal(data.key,s.key);
        const [out]=compile([data]);
        assert(out.order!=='equipment','Foreign activation');
        if(!existing){
          if(kind==='query'&&['retrial','viewAs'].includes(data.point))
            assert.equal(data.announce,r.name,'Missing printed query attribution');
          if(kind==='event'||kind==='challenge')assert.equal(data.title,r.name,'Changed printed title');
          add[field].push(data);
        }
        kinds.push(kind);
        executables.push(out);
      }else throw Error('Unsupported material program '+kind);
    }
    assert(executables.length>0);
    if(existing){
      assert.deepEqual(existing.skills[i].programs.map(p=>p.kind),kinds);
      assert.deepEqual(existing.skills[i].programs.map(p=>p.executable),executables);
    }
    compiled.push({key:s.key,executables});
  }
  if(!existing){
    const identity={counts:[],legacyIdTemplate:'',customRules:false,forbiddenQueries:[],maxQualified:0};
    if(library.length){
      const body={versionKey,runtimeName:profile.name,skills:library};
      const {pack}=compileSkillLibrary(JSON.stringify({version:2,heroes:[body]}));
      identity.rulePack=JSON.stringify(pack);
      add.importLibrary.push(body);
    }
    add.importProfiles.push({versionKey,general:{...profile,revision},identity});
  }
  return {versionKey,installed:!!existing,revision,profile,mode,evidence,compiled,
    sourceDigest:record.input.sourceDigest,heroDigest:record.input.heroDigest};
}

// Read canonical records only after independently reconstructing the reviewed
// groups. Neither an external plan nor any checksum supplied by a caller
// constitutes authority to install code or to select the declared owners.
export async function compileIntake(inputs){
  const plan=await candidatePlan();
  const files=inputs??plan.heroes.map(group=>JSON.stringify(group)+'\n');
  assert(Array.isArray(files)&&files.length>0&&files.length<=plan.heroes.length,'Expected complete hero candidates');
  const add=empty(),selected=new Set();
  const checks=files.map(bytes=>{
    assert(typeof bytes==='string'&&bytes.length<=2000000,'Invalid candidate');
    assert.equal(replayCandidate(plan,bytes).verified,'--emit','A complete reviewed hero is required');
    const record=JSON.parse(bytes),key=record.input.hero.versionKey;
    assert(!selected.has(key),'Duplicate candidate '+key);
    selected.add(key);
    return collect(record,add);
  });
  const additions=add.importProfiles.map(h=>h.versionKey);
  const heroes=[...heroCatalog,...add.importProfiles];
  const extraPrograms=Array.from(compilers.values()).flatMap(([field,compile])=>
    add[field].length?compile(add[field]):[]);
  const programs=[...standardPrograms,...extraPrograms];
  const libraries=[...standardLibraries,...add.importLibrary.map(h=>({version:2,heroes:[h]}))];
  const result=buildRoster({heroes,libraries,programs,kinds:[...retainedSkills,...add.importKinds]});
  const keys=new Map(result.links);
  for(const h of checks)for(const s of h.compiled){
    const name=s.key.includes('/sk-')?s.key:h.versionKey+'/'+s.key;
    assert.deepEqual(keys.get(name).rules,s.executables.map(x=>x.id));
  }
  const artifacts={...result.artifacts,'content/compiled/identity-imports.ts':source(add)};
  return {schema:1,scope:'isolated-identity-build',source:digest(checks),
    baseline:heroCatalog.map(h=>h.versionKey),checks,additions,artifacts};
}
