import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pack} from '../../standard/pack.ts';
import {ts} from '../ability-inventory/ast.mjs';
import {attribution} from './attribution.mjs';
import {cardContexts,flows} from './contexts.mjs';
import {resolveDomains} from './domains.mjs';
import {effectMap} from './effects.mjs';
import {grantBindings} from './grants.mjs';
import {modes} from './modes.mjs';
import {operationGroups} from './operations.mjs';
import {bindParameters} from './parameters.mjs';
import {programMap} from './programs.mjs';
import {distinct,exact,expand,index,tags,words} from './shared.mjs';
import {profilesFor,skillMap} from './skills.mjs';
import {bindStages} from './stage-bindings.mjs';
import {versionCases} from './versions.mjs';

function engineSites(){
  const modules=new Map();
  return ref=>{
    const [path,name]=ref.split('#'),file='engine/'+path+'.ts';
    if(!modules.has(path)){
      const text=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
      modules.set(path,ts.createSourceFile(file,text,ts.ScriptTarget.ESNext,true));
    }
    const source=modules.get(path);
    const matches=source.statements.flatMap(s=>ts.isVariableStatement(s)?[...s.declarationList.declarations]:[s])
      .filter(s=>s.name?.text===name&&((ts.isFunctionDeclaration(s)&&s.body)||(ts.isVariableDeclaration(s)&&s.initializer)));
    assert.equal(matches.length,1,'Missing or ambiguous engine site '+ref);
    return {file,line:source.getLineAndCharacterOfPosition(matches[0].getStart(source)).line+1,symbol:name};
  };
}

function contexts(programs,operations,effects,site){
  const byName=index(cardContexts,x=>x[0],'card');
  exact(byName.keys(),pack.map(c=>c.name),'Card names');
  const cards=cardContexts.map(([name,kind,meaning,verbs,related])=>{
    const instances=pack.filter(c=>c.name===name);
    const {effect,family,counterable}=instances[0];
    assert.equal(effect.kind,kind,'Card behaviour '+name);
    for(const c of instances)assert.deepEqual([c.effect,c.family,c.counterable],[effect,family,counterable],name);
    const rules=programs.cards.filter(p=>p.name===name);
    const capabilities=rules.flatMap(r=>r.operations.map(op=>operations.find(a=>a.operation===op).id));
    return {name,effect,family,counterable,count:instances.length,meaning,concepts:tags(verbs,name),context:words(related),
      ruleIds:rules.map(r=>r.id),capabilities};
  });
  exact(cards.flatMap(c=>c.ruleIds),programs.cards.map(r=>r.id),'Card rules');
  const contests=modes.map(([id,title,timing,meaning,verbs,context,refs])=>({
    id,title,timing,meaning,concepts:tags(verbs,id),context,sites:refs.map(site),
  }));
  const system=flows.map(([id,title,meaning,related])=>({id,title,meaning,context:words(related)}));
  index(contests,m=>m.id,'contest mechanic');
  index(system,f=>f.id,'system flow');
  const kinds=new Set(effects.map(e=>e.kind));
  for(const entry of [...cards,...contests,...system]){
    for(const kind of entry.context)assert(kinds.has(kind),'Unbound context '+(entry.name??entry.id)+' '+kind);
  }
  return {cards,contests,system};
}

// The source scan is intentionally conservative. Keep candidate effects,
// lowered backend kinds, control flow and the reviewed context separate.
function reverseRuntime({skills,effects,operations,commands,cards,contests,system,programs}){
  const byKind=index(effects,e=>e.kind,'Effect');
  const byCommand=index(commands,c=>c.name,'command');
  function checkSites(row,kinds,name,backend=[]){
    exact([...Object.keys(row.producerRefs),...backend],kinds,'Constructor coverage '+name);
    for(const [kind,ids] of Object.entries(row.producerRefs)){
      const producers=byKind.get(kind)?.producers;
      assert(ids.length&&ids.length===new Set(ids).size&&ids.every(i=>
        Number.isSafeInteger(i)&&producers?.[i]?.precision==='typed-effect'),'Invalid constructor '+kind+' on '+name);
    }
  }
  for(const s of skills){
    const backend=distinct(s.executableRules.flatMap(r=>r.backend));
    checkSites(s,s.effectKinds,s.key,backend);
    s.commandCandidates=distinct(Object.entries(s.producerRefs).flatMap(([kind,sites])=>sites.flatMap(i=>{
      const command=byKind.get(kind).producers[i].viaAtomic;
      return command?[byCommand.get(command).capability]:[];
    })));
  }
  for(const e of effects){
    checkSites(e.runtimeBehavior,e.runtimeBehavior.effects,e.kind);
    for(const next of e.runtimeBehavior.effects)assert(byKind.has(next),'Unknown successor '+next);
    e.predecessors=effects.filter(p=>p.runtimeBehavior.effects.includes(e.kind)).map(p=>p.kind);
    e.candidates=skills.filter(s=>s.effectKinds.includes(e.kind)).map(s=>s.key);
    e.constructorSkills=skills.filter(s=>Object.hasOwn(s.producerRefs,e.kind)).map(s=>s.key);
    e.contextSkills=skills.filter(s=>s.context.some(n=>n.split('.')[0]===e.kind)).map(s=>s.key);
    e.rules=skills.flatMap(s=>s.executableRules.flatMap(r=>{
      const backend=r.backend.includes(e.kind),context=r.context.includes(e.kind);
      return backend||context?[{key:s.key,id:r.id,backend,context}]:[];
    }));
    e.cards=cards.filter(c=>c.context.includes(e.kind)).map(c=>c.name);
    e.contests=contests.filter(c=>c.context.includes(e.kind)).map(c=>c.id);
    e.flows=system.filter(c=>c.context.includes(e.kind)).map(c=>c.id);
    e.versionRules=programs.versionCases.filter(v=>v.effects.includes(e.kind)).map(v=>v.id);
    assert(e.contextSkills.length+e.cards.length+e.contests.length+e.flows.length,
      'No context for '+e.kind);
  }
  for(const op of operations){
    op.rules=skills.flatMap(s=>s.executableRules.filter(r=>r.capabilities.includes(op.id)).map(r=>({id:r.id,key:s.key})));
    op.skills=distinct(op.rules.map(r=>r.key));
    op.constructorSkills=skills.filter(s=>s.commandCandidates.includes(op.id)).map(s=>s.key);
    op.commands=commands.filter(c=>c.capability===op.id).map(c=>c.name);
    op.cards=cards.filter(c=>c.capabilities.includes(op.id)).map(c=>c.name);
    for(const kind of op.nativeBackendKinds)assert(byKind.get(kind)?.backend.includes(op.id),'Unbound backend '+op.id);
  }
}

export function runtimeMap(inv,installed){
  assert.equal(inv.schemaVersion,4);
  assert.deepEqual(inv.unclassifiedRuntimeQueries,[]);
  for(const k of ['effectDispatch','skillMappings','dynamicEffectDiscriminators'])
    assert.deepEqual(inv.unresolved[k],[],'Unmapped '+k);
  const verbs=expand(operationGroups,inv.atomicCapabilities.map(a=>a.operation),'atomic operations');
  const operations=inv.atomicCapabilities.map(op=>({...op,concepts:verbs[op.operation]}));
  index(operations,x=>x.id,'capability ID');
  const domains=resolveDomains(inv);
  const {effects,commands}=effectMap(inv,operations);
  const profiles=profilesFor(inv,installed);
  const grants=grantBindings(inv,profiles);
  const skills=skillMap(inv,profiles,operations,effects,domains,grants);
  bindStages(effects,skills);
  const programs=programMap(inv,skills),site=engineSites();
  programs.versionCases=versionCases(programs,skills,site);
  const runtime={skills,profiles,programs,effects,operations,commands,domains,grants,
    ...contexts(programs,operations,effects,site)};
  reverseRuntime(runtime);
  attribution(skills,effects);
  bindParameters(effects,skills);
  return runtime;
}
