import {importLibrary} from '../content/compiled/identity-imports.ts';
import {installedSources} from './skill-materials/versions.mjs';
import {retainedSkills} from '../content/skill-kinds.ts';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {historicalPilotOrder} from '../content/identity-order.ts';
import {heroCatalog} from '../content/hero-catalog.ts';
import {builtinSkillLibrary} from '../content/skill-library.ts';
import {wuSkillLibrary} from '../content/wu-skill-library.ts';
import * as installed from '../engine/skill-dsl/installed.ts';
import {linkGrants} from '../engine/skill-dsl/grants.ts';
import {checkProgramLayout} from '../engine/skill-dsl/channels.ts';
import {compileSkillLibrary} from '../engine/skill-dsl/library.ts';
import {readPack} from '../engine/ruleset/pack.ts';

const qualified=(versionKey,key)=>key.includes('/sk-')?key:versionKey+'/'+key;
const quote=s=>{
  // Keep both generated source languages data-only. No Lean escapes or
  // interpolations are needed for these identifiers.
  assert.equal(typeof s,'string');
  assert.match(s,/^[\p{Script=Han}A-Za-z0-9_./·-]+$/u);
  return JSON.stringify(s);
};

export function profileRows(heroes,order){
  const roster=[],extra=new Map(),seen=new Set(),runtime=new Set();
  for(const {versionKey,general:g} of heroes){
    assert.match(versionKey,/^msgs-[1-9][0-9]*-classic$/);
    assert(!seen.has(versionKey),'Duplicate version '+versionKey);
    seen.add(versionKey);
    if(g.versionKey!==undefined)assert.equal(g.versionKey,versionKey,'Foreign profile');
    const name=g.versionKey??g.name;
    quote(name);
    assert(!runtime.has(name),'Duplicate runtime identity');
    runtime.add(name);
    assert(['魏','蜀','吴','群'].includes(g.faction)&&['男','女'].includes(g.gender),'Invalid identity');
    assert(Number.isSafeInteger(g.hp)&&g.hp>0&&g.hp<=99,'Invalid health');
    assert(g.skills.length&&new Set(g.skills).size===g.skills.length,'Empty or repeated skill');
    for(const k of g.skills){
      quote(k);
      if(g.versionKey!==undefined)assert(k.startsWith(versionKey+'/')&&/^sk-[1-9]\d*$/.test(k.slice(versionKey.length+1)),'Foreign skill namespace');
      else assert(!k.includes('/'),'Unexpected namespace on historical base');
    }
    const row={name,faction:g.faction,gender:g.gender,hp:g.hp,skills:[...g.skills]};
    if(g.versionKey===undefined)roster.push(row);
    else extra.set(versionKey,row);
  }
  const pilot=order.map(page=>{
    const key='msgs-'+page+'-classic';
    assert(extra.has(key),'Missing or duplicate historical version '+key);
    const row=extra.get(key);extra.delete(key);return row;
  });
  return {roster,pilot:[...pilot,...extra.values()]};
}

// Link by the full owner and key, never by caption or by position. Only
// installed programs can supply ids. An explicit v1 bundle can also be the
// on-disk result of compiling its v2 source and must then match it exactly.
export function linkPrograms(heroes,libraries,programs){
  const slots=new Map(),ids=new Map(),byVersion=new Map(),compiled=new Map();
  for(const {versionKey,general} of heroes){
    assert(!byVersion.has(versionKey),'Duplicate version');
    byVersion.set(versionKey,general);
    for(const key of general.skills){
      const label=qualified(versionKey,key);
      assert(!slots.has(label),'Duplicate slot '+label);
      slots.set(label,{versionKey,key,parts:[]});
    }
  }
  function attach(versionKey,key,schema,id){
    const slot=slots.get(qualified(versionKey,key));
    assert(slot&&slot.versionKey===versionKey&&slot.key===key,'Unowned program '+id);
    assert(Number.isSafeInteger(id)&&id>0&&!ids.has(id),'Duplicate or invalid program '+id);
    ids.set(id,slot);
    slot.parts.push({schema,id});
  }
  for(const lib of libraries){
    const {heroes:group,pack}=compileSkillLibrary(JSON.stringify(lib));
    for(const h of group){
      const g=byVersion.get(h.versionKey);
      assert(g&&(g.name===h.runtimeName||g.versionKey===h.runtimeName),'Unknown library owner');
      for(const skill of h.skills)for(const id of skill.ruleIds){
        attach(h.versionKey,skill.key,2,id);
        compiled.set(id,pack.rules.find(r=>r.id===id));
      }
    }
  }
  for(const h of heroes){
    if(!h.identity.rulePack)continue;
    for(const r of readPack(h.identity.rulePack).rules){
      if(compiled.has(r.id)){
        assert.equal(ids.get(r.id).versionKey,h.versionKey,'Foreign rule bundle');
        assert.deepEqual(r,compiled.get(r.id),'Compiled bundle disagrees with its source');
        continue;
      }
      const key=r.bindTo?.skill?.name;
      assert(typeof key==='string','An unbound standalone rule cannot grant a skill');
      attach(h.versionKey,key,1,r.id);
    }
  }
  for(const p of checkProgramLayout(programs)){
    if(p.order==='equipment'){
      assert(p.versionKey==='equipment'&&!ids.has(p.id),'Invalid equipment program');
      ids.set(p.id,p);continue;
    }
    attach(p.versionKey,p.key,3,p.id);
  }
  return [...slots].map(([label,{parts}])=>{
    assert(parts.length,'Unbound initial skill '+label);
    const formats=parts.map(p=>p.schema),schema=Math.max(...formats);
    return [label,{schema,rules:parts.map(p=>p.id),...(formats.every(s=>s===schema)?{}:{formats})}];
  });
}

// The ordered product catalog can have a different order from both
// historical tables. Preserve the exact wire key of each rule profile.
export function renderRoster(rows,heroes=heroCatalog){
  const codes=heroes.map(({versionKey,general})=>
    '  ('+quote(versionKey)+','+quote(general.versionKey??general.name)+')');
  const list=xs=>'['+xs.join(',')+']';
  const table=(name,xs)=>'def '+name+' : List Hero := [\n'+xs.map(h=>
    '  ⟨'+[quote(h.name),quote(h.faction),quote(h.gender),h.hp,list(h.skills.map(quote))].join(',')+'⟩').join(',\n')+']';
  return ['-- Generated by tools/compile-roster.mjs from the identity profiles.',
    'import Lean.Data.Json','import Std','','namespace OpenSha.Roster','','structure Hero where',
    '  name : String','  faction : String','  gender : String','  hp : Nat','  skills : List String',
    '  deriving Lean.ToJson','',table('roster',rows.roster),'',table('pilot',rows.pilot),
    '','def identityBindings : List (String × String) := [\n'+codes.join(',\n')+']',
    '','end OpenSha.Roster',''].join('\n');
}

export function renderBindings(rows){
  return '// Generated by tools/compile-roster.mjs from installed programs.\nexport const linkedSkills=[\n'+
    rows.map(r=>'  '+JSON.stringify(r)+',').join('\n')+'\n] as const;\n';
}

export function sourceReferences(heroes,snapshot,kinds=retainedSkills){
  const {bindings}=installedSources(snapshot,heroes,kinds);
  const profiles=new Map(heroes.map(h=>[h.versionKey,h.general]));
  const records=new Map(snapshot.skills.map(s=>[s.id,s]));
  return bindings.map(({versionKey,key,material,pageId,revisionId,types,ruleFingerprint})=>{
    const record=records.get(material),owner=record.generalSource;
    const pinned=profiles.get(versionKey).revision;
    if(pinned!==undefined)assert.equal(owner.revisionId,pinned,'Stale general source '+versionKey);
    assert.equal(owner.pageId,Number(versionKey.split('-')[1]));
    assert.match(ruleFingerprint,/^[0-9a-f]{64}$/);
    return [qualified(versionKey,key),{material,mode:record.version,generalPageId:owner.pageId,
      generalRevision:owner.revisionId,skillPageId:pageId,skillRevision:revisionId,types,ruleFingerprint}];
  });
}

export function sourceSnapshot(){
  const read=name=>JSON.parse(readFileSync(new URL('../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
  return {generals:read('generals'),skills:read('skills')};
}

export function renderSources(rows){
  return '// Current reference revisions for installed skills, generated by tools/compile-roster.mjs.\n'+
    'export const skillReferences=[\n'+rows.map(r=>'  '+JSON.stringify(r)+',').join('\n')+'\n] as const;\n';
}

export const standardLibraries=[builtinSkillLibrary,wuSkillLibrary,...importLibrary.map(h=>({version:2,heroes:[h]}))];
export const standardPrograms=Object.values(installed).flat();
export function buildRoster({heroes=heroCatalog,order=historicalPilotOrder,libraries=standardLibraries,
  programs=standardPrograms,snapshot=sourceSnapshot(),kinds=retainedSkills}={}){
  const profiles=profileRows(heroes,order),links=linkPrograms(heroes,libraries,programs);
  const grants=linkGrants(heroes,installed.fieldPrograms,installed.progressPrograms);
  for(const r of grants){
    const source=programs.find(p=>p.id===r.program);
    assert(source?.versionKey===r.version&&source.key===r.source&&source.grant?.key===r.grant&&
      (source.revoke??'')===r.revoke,'Mismatched derived skill '+r.grant);
  }
  const references=sourceReferences(heroes,snapshot,kinds);
  assert.deepEqual(references.map(([q])=>q),links.map(([q])=>q),'Source order differs from the skill slots');
  return {profiles,links,references,grants,artifacts:{
    'content/compiled/skill-references.ts':renderSources(references),
    'content/compiled/skill-bindings.ts':renderBindings(links),
    'formal/OpenSha/RosterData.lean':renderRoster(profiles,heroes),
  }};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const mode=process.argv[2]??'--check';
  assert(['--check','--write'].includes(mode));
  const {profiles,links,artifacts}=buildRoster();
  for(const [path,data] of Object.entries(artifacts)){
    if(mode==='--write')writeFileSync(path,data);
    else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),data,'Roster compiler drift at '+path);
  }
  console.log('ROSTER '+JSON.stringify({base:profiles.roster.length,extensions:profiles.pilot.length,
    initialSkills:links.length,programs:links.reduce((n,[,s])=>n+s.rules.length,0)}));
}
