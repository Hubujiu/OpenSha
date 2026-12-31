import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {heroSkillBindings} from '../../content/hero-skill-bindings.ts';
import {retainedSkills} from '../../content/skill-kinds.ts';
import {installedCatalog} from '../../engine/skill-dsl/catalog.ts';
import {fingerprint} from './evidence.mjs';
import {installedSources} from './versions.mjs';
import {verifySnapshot} from './verify.mjs';
import {plain,templates,wikiText} from './parse.mjs';
import {buildSnapshot,collect} from './import.mjs';
import {withCheckpoint} from './checkpoint.mjs';
import {WikiClient} from './client.mjs';

const directory=fileURLToPath(new URL('../../content/skill-materials/',import.meta.url));
const json=name=>JSON.parse(readFileSync(resolve(directory,name+'.json'),'utf8'));
const hash=value=>fingerprint(JSON.stringify(value));
const states=['bounded','narrower','wider','different','unresolved'];

// These markers aid inspection of the original clauses. They do not infer
// permissions, timing precedence or behavioral equivalence from words.
const markers=[
  ['play-once',/出牌阶段限一次/],['target-per-play',/每名角色每阶段限一次|出牌阶段每名角色限一次/],
  ['round-once',/每轮限一次/],['recipient-per-round',/每轮每名角色限一次/],
  ['per-damage-point',/受到1点伤害后/],['distance',/距离|攻击范围/],
  ['turn-opening',/回合开始时/],['turn-closing',/回合结束时/],
  ['phase-start',/阶段开始时/],['phase-end',/阶段结束时/],
  ['target-order',/依次选择/],['comparison',/拼点/],['upper-bound',/至多/],
  ['lower-bound',/至少|不小于|大于等于/],['optional',/你可以/],
];

export function sourceSignals(skill,text){
  assert.equal(fingerprint(text),skill.ruleFingerprint,'Wrong normalized rule');
  return [...skill.types,...markers.filter(([,pattern])=>pattern.test(text)).map(([tag])=>tag)];
}

export function reviewReceipt(reference,programs,signals,status,note){
  // Bind the entire executable, including the order and all secondary
  // programs. A general-page reference cannot stand in for a skill revision.
  return hash([reference,programs.map(p=>[p.kind,p.executable]),signals,status,note]);
}

function population(rows){
  const counts={};
  for(const key of rows)counts[key]=(counts[key]??0)+1;
  return counts;
}

export function installedInputs(snapshot={generals:json('generals'),skills:json('skills')}){
  return {snapshot,catalog:installedCatalog.heroes,
    bindings:heroSkillBindings,reviews:json('installed-reviews')};
}

export function compareInstalled({snapshot,catalog,bindings,reviews}){
  const audit=installedSources(snapshot,heroCatalog,retainedSkills);
  const compiled=new Map(catalog.map(h=>[h.versionKey,h]));
  const sources=new Map(snapshot.skills.map(s=>[s.id,s]));
  const pinned=new Map(reviews.rows.map(r=>[r.page,r]));
  assert.equal(reviews.schema,1);
  assert.equal(pinned.size,reviews.rows.length,'Duplicate installed review');
  assert.equal(compiled.size,catalog.length,'Duplicate installed version');
  assert.equal(bindings.length,audit.versions);
  const rows=[],owners=[],programIds=new Set();
  for(const binding of bindings){
    const {versionKey,general,skills}=binding,hero=compiled.get(versionKey);
    assert(hero&&binding.executableDslComplete,'Missing installed owner');
    compiled.delete(versionKey);
    const pageId=Number(versionKey.split('-')[1]);
    const owner=snapshot.generals.find(g=>g.source.pageId===pageId);
    assert(owner?.name===general.name&&owner.inclusion==='included'&&owner.modes.includes('身份'));
    assert.deepEqual({...general,versionKey},hero.profile,'Installed profile changed');
    if(Object.hasOwn(general,'revision'))assert.equal(general.revision,owner.source.revisionId,'Stale profile revision');
    const scope=Object.hasOwn(general,'revision')?'revision':'page';
    const faction=owner.factions.length===1&&owner.factions[0]===general.faction?'exact':'review';
    owners.push({versionKey,name:general.name,pageId,sourceRevision:owner.source.revisionId,
      installedRevision:general.revision??null,scope,faction,printed:owner.factions,runtime:general.faction});
    assert.deepEqual(skills.map(s=>s.key),general.skills);
    assert.deepEqual(hero.skills.map(s=>s.key),general.skills);
    for(const [i,b] of skills.entries()){
      const {key,reference,programs}=hero.skills[i];
      const expected=audit.bindings.find(r=>r.key===key&&r.versionKey===versionKey);
      assert(expected&&b.implementation==='dsl'&&programs.length,'Unbound program '+key);
      const skill=sources.get(expected.material);
      const identifiers={material:skill.id,mode:skill.version,generalPageId:pageId,
        generalRevision:owner.source.revisionId,skillPageId:skill.source.pageId,
        skillRevision:skill.source.revisionId,types:skill.types,ruleFingerprint:skill.ruleFingerprint};
      assert.deepEqual(reference,identifiers,'Changed current reference for '+key);
      const url='https://wiki.biligame.com/msgs/index.php?curid='+pageId+
        (general.revision===undefined?'':'&oldid='+general.revision);
      assert.deepEqual(b.source,{url,revision:general.revision??null,scope:'general-page'},'Mistaken release scope');
      assert.deepEqual(programs.map(p=>p.executable.id),b.dslRuleIds,'Changed program order');
      for(const {executable} of programs){
        assert(!programIds.has(executable.id),'Repeated program ID');
        programIds.add(executable.id);
      }
      const review=pinned.get(expected.pageId);
      assert(review,'Missing field review for '+key);
      pinned.delete(expected.pageId);
      const {page,revision,name,signals,receipt,status,scope:note}=review;
      assert.equal(page,reference.skillPageId);
      assert.equal(revision,reference.skillRevision);
      assert.equal(name,skill.name);
      assert(states.includes(status)&&typeof note==='string'&&note.trim(),'Invalid field review');
      assert(Array.isArray(signals)&&new Set(signals).size===signals.length&&
        signals.every(k=>skill.types.includes(k)||markers.some(([tag])=>k===tag)));
      assert.deepEqual(signals.slice(0,skill.types.length),skill.types);
      assert.equal(receipt,reviewReceipt(reference,programs,signals,status,note),'Recheck installed program '+key);
      rows.push({versionKey,key,general:owner.name,name,reference,release:b.source,signals,status,
        scope:note,programs:programs.map(({kind,executable})=>({kind,id:executable.id})),receipt});
    }
  }
  assert.equal(compiled.size,0,'Unaccounted compiled version');
  assert.equal(rows.length,audit.skills);
  assert.equal(pinned.size,0,'Unaccounted field review');
  const counts={versions:owners.length,skills:rows.length,programs:programIds.size,
    owners:population(owners.map(o=>o.scope)),factions:population(owners.map(o=>o.faction)),
    installedSkillReferences:population(rows.map(r=>r.release.revision===null?'page':'revision')),
    classifications:population(rows.map(r=>r.status)),kinds:population(rows.flatMap(r=>r.programs.map(p=>p.kind))),
    signals:population(rows.flatMap(r=>r.signals))};
  return {admission:'material-only',assessment:'selected-fields',counts,owners,rows};
}

// Check all current descriptions and raw profile fields from a private
// acquisition. Keep historical clauses separate from today's edition.
export function inspectOriginals(collection,report){
  const texts=new Map();
  const snapshot=buildSnapshot(collection,{observe:(s,text)=>texts.set(s.id,text)});
  const skills=new Map(snapshot.skills.map(s=>[s.id,s]));
  const profiles=[];
  for(const row of report.owners){
    const page=collection.generalPages.find(p=>p.pageid===row.pageId);
    assert.equal(page?.revisions[0].revid,row.sourceRevision);
    const owners=templates(wikiText(page)).filter(t=>t.name==='武将');
    assert.equal(owners.length,1);
    const a=owners[0].args,hero=heroCatalog.find(h=>h.versionKey===row.versionKey).general;
    assert.equal(plain(a['武将名']),row.name);
    assert.equal(plain(a['性别']),hero.gender);
    assert.equal(plain(a['经典体力']),String(hero.hp));
    assert.equal(plain(a['势力']),row.printed.join(','));
    assert(a['出现模式'].split(/[,，]/).includes('身份'));
    profiles.push([row.pageId,row.sourceRevision,fingerprint(wikiText(page))]);
  }
  const sources=[];
  for(const {reference,signals} of report.rows){
    const s=skills.get(reference.material),text=texts.get(reference.material);
    assert(s&&s.source.revisionId===reference.skillRevision&&s.ruleFingerprint===reference.ruleFingerprint);
    assert.deepEqual(signals,sourceSignals(s,text),'Changed source conditions '+s.id);
    const page=collection.skillPages.find(p=>p.pageid===s.source.pageId);
    sources.push([s.id,s.source.revisionId,fingerprint(wikiText(page))]);
    if(s.source.pageId===4000){
      const editions=snapshot.skills.filter(e=>e.source.pageId===4000&&e.version===s.version&&e.historical);
      assert(/至多摸五张/.test(text)&&editions.length===2&&editions.every(e=>/至多摸至五/.test(texts.get(e.id))),
        'Revisit draw cap and its historical editions');
    }
  }
  const originals=hash({profiles,sources});
  assert.equal(originals,json('installed-reviews').originals,'Stale original acquisition');
  return {profiles:profiles.length,currentRules:sources.length,originals};
}

export async function readOriginals(directory){
  const client=new WikiClient();
  client.request=async()=>{throw Error('Missing original local response')};
  return collect(withCheckpoint(client,resolve(directory)));
}

async function main(){
  const args=process.argv.slice(2),[option='--check',value]=args;
  if(['--check','--details','--issues','--witnesses','--require-aligned','--require-installed-aligned'].includes(option)?args.length>1:
      !['--checkpoint','--page'].includes(option)||args.length!==2||!value)
    throw Error('Usage: node installed.mjs [--check|--details|--issues|--witnesses|--require-aligned|--require-installed-aligned|--page skillPageId|--checkpoint directory]');
  await verifySnapshot(directory);
  const inputs=installedInputs(),report=compareInstalled(inputs);
  const {rows,owners,...summary}=report;
  const gaps=rows.filter(r=>r.status!=='bounded');
  let result=summary;
  if(option==='--details')result=report;
  if(option==='--issues')result={...summary,owners:owners.filter(o=>o.faction!=='exact'),rows:gaps};
  if(option==='--page'){
    const row=rows.find(r=>String(r.reference.skillPageId)===value);
    assert(row,'Unknown installed skill page');
    const h=inputs.catalog.find(h=>h.versionKey===row.versionKey);
    result={...row,programs:h.skills.find(s=>s.key===row.key).programs};
  }
  if(option==='--checkpoint')result={...summary,verified:inspectOriginals(await readOriginals(value),report)};
  if(['--witnesses','--require-aligned','--require-installed-aligned'].includes(option)){
    const {installedWitnesses}=await import('./witnesses.mjs');
    result={...summary,witnesses:installedWitnesses(report,inputs.catalog)};
  }
  if(option==='--require-aligned'){
    // The production gate binds the table, generated subset and live
    // comparisons. Preserve the wider installation diagnostic below.
    const {checkRoster}=await import('../roster/index.mjs');
    const {verifyNoname}=await import('../roster/noname.mjs');
    const released=checkRoster(report).filter(row=>row.active);
    const pages=new Set(released.flatMap(row=>row.skills.map(s=>s.reference.skillPageId)));
    const divergent=result.witnesses.filter(w=>!w.aligned&&pages.has(w.page));
    assert.equal(divergent.length,0,'Release contains a divergent legal prefix: '+divergent.map(w=>w.field));
    const compared=await verifyNoname(process.env.NONAME_CORE);
    result={scope:'released-five-seat',...compared,held:owners.length-released.length,
      divergentPrefixes:divergent.length};
  }
  if(option==='--require-installed-aligned'){
    const references=gaps.map(r=>r.reference.skillPageId+'@'+r.reference.skillRevision+' '+r.status);
    const identities=owners.filter(o=>o.faction!=='exact').map(o=>o.versionKey+' faction');
    const divergent=result.witnesses.filter(w=>!w.aligned).map(w=>w.field);
    if(references.length||identities.length||divergent.length)
      throw Error('Unresolved selected fields: '+[...references,...identities,...divergent].join(', '));
  }
  console.log(JSON.stringify(result,null,2));
}

// The release checker imports this module for the installation facts.
// Finish module evaluation before awaiting the optional CLI imports.
if(import.meta.main) main().catch(error=>{console.error(error);process.exitCode=1;});
