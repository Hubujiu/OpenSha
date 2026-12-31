import {effectContract} from '../../engine/atomic/effect-contracts.ts';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {atom,atomicContract} from '../../engine/atomic/commands.ts';
import {suspend} from '../../engine/atomic/continuations.ts';
import {shapeLinks} from '../ability-inventory/shape-evidence.mjs';
import {roles} from './effect-roles.mjs';
import {named} from './named.mjs';
import {stages,structural} from './stages.mjs';
import {distinct,exact,index,tags,words} from './shared.mjs';

export function signature(kind,shape){
  // A stable content address survives reordered union declarations. Preserve
  // field optionality, literal combinations and full TypeScript payload types.
  const fields=Object.keys(shape.fieldTypes).sort().map(k=>[
    k,shape.fieldTypes[k],shape.optional.includes(k),shape.literalFields[k]??[],
  ]);
  return kind+'-'+createHash('sha256').update(JSON.stringify(fields)).digest('hex').slice(0,12);
}

export function effectMap(inv,operations){
  const byKind=index(inv.effects,x=>x.kind,'Effect');
  const byKey=new Set(inv.skillMappings.map(x=>x.key));
  const meanings=index(roles,x=>x[0],'Effect role');
  exact(meanings.keys(),byKind.keys(),'Effect roles');
  const variants=index(named,x=>x[0],'named variant'),seenNames=new Set(),seenStages=new Set(),seenStructures=new Set();
  const hosts=Object.keys(suspend),commands=Object.keys(atom);
  const effects=inv.effects.map(row=>{
    const {kind,shapes,producers,runtimeDispatch,runtimeBehavior}=row;
    const [,role,meaning,verbs]=meanings.get(kind);
    assert(meaning&&['flow','shared','lab','card','contest','program'].includes(role),'Unreviewed Effect '+kind);
    assert(runtimeDispatch.length===1&&runtimeBehavior&&!runtimeBehavior.indirectCalls.length,'Missing runtime case '+kind);
    const constructors=producers.filter(p=>p.precision==='typed-effect');
    assert(constructors.length,'Missing typed producer '+kind);
    const links=shapeLinks(row);
    const factories=distinct(constructors.flatMap(p=>p.viaAtomic??[]));
    const protocols=distinct(constructors.flatMap(p=>p.viaHost??[]));
    assert(factories.every(m=>commands.includes(m))&&protocols.every(m=>m===kind&&hosts.includes(m)),
      'Unknown typed constructor '+kind);
    const backend=operations.filter(op=>op.nativeBackendKinds.includes(kind));
    exact(row.atomicOperations,backend.map(op=>op.operation),'Backend operation '+kind);
    for(const name of factories)assert(backend.some(op=>op.id===atomicContract(name).id),'Unbound command '+name);
    const reviewed=shapes.map((shape,i)=>{
      const {literalFields:l,required,optional}=shape;
      assert(required.includes('kind')&&l.kind.includes(kind)&&!optional.some(k=>required.includes(k)),kind);
      exact(Object.keys(shape.fieldTypes),[...required,...optional],'Effect fields '+kind);
      const branches=[];
      const names=kind==='matching'?l.skill:l.name;
      for(const name of names??[]){
        const id=kind+'.'+name,detail=variants.get(id);
        assert(detail,'New Effect name '+id);
        seenNames.add(id);
        const skills=words(detail[2]);
        assert(skills.length&&skills.every(k=>byKey.has(k)),'Unknown named skill '+id);
        branches.push({field:kind==='matching'?'skill':'name',value:name,concepts:tags(detail[1],id),skills});
      }
      for(const stage of l.stage??[]){
        const id=kind+'.'+stage;
        assert(stages[kind]?.[stage],'New Effect stage '+id);
        seenStages.add(id);
        branches.push({field:'stage',value:stage,concepts:tags(stages[kind][stage],id)});
      }
      if(structural[kind]){
        const matches=Object.keys(structural[kind]).filter(f=>required.includes(f));
        assert.equal(matches.length,1,'Unclassified Effect structure '+kind);
        const id=kind+'.'+matches[0];
        seenStructures.add(id);
        branches.push({field:'required',value:matches[0],concepts:tags(structural[kind][matches[0]],id)});
      }
      assert(shapes.length===1||branches.length,'Missing variant for '+kind);
      const concepts=branches.length?distinct(branches.flatMap(b=>b.concepts)):tags(verbs,kind);
      return {id:signature(kind,shape),...shape,concepts,branches,sites:links[i],
        evidence:links[i].direct.length?'typed-single':'typed-factory'};
    });
    index(reviewed,x=>x.id,'shape');
    const contract=effectContract(kind);
    assert.equal(factories[0],contract.command,'Factory differs from queue authority '+kind);
    return {...row,contract,role,meaning,concepts:distinct([...tags(verbs,kind),...reviewed.flatMap(s=>s.concepts)]),
      binding:factories.length?'command':protocols.length?'host-queue':'native',
      factories,protocols,backend:backend.map(x=>x.id),shapes:reviewed};
  });
  const selectors=table=>Object.entries(table).flatMap(([k,t])=>Object.keys(t).map(v=>k+'.'+v));
  exact(seenNames,variants.keys(),'Effect names');
  exact(seenStages,selectors(stages),'Effect stages');
  exact(seenStructures,selectors(structural),'Effect structures');
  exact(effects.flatMap(x=>x.protocols),hosts,'Host queues');
  // mark and signal are direct portable commands with no queued Effect.
  const commandTable=commands.map(name=>{
    const op=atomicContract(name),kinds=effects.filter(x=>x.factories.includes(name)).map(x=>x.kind);
    assert.equal(kinds.length,['mark','signal'].includes(name)?0:1,'Unexpected command route '+name);
    return {name,capability:op.id,kinds};
  });
  return {effects,commands:commandTable};
}
