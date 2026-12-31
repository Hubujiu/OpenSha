import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {sourceFiles,relativeSourcePath,ts} from '../ability-inventory/ast.mjs';
import {readCapabilityInputs} from '../skill-materials/capabilities.mjs';
import {compareInstalled,installedInputs} from '../skill-materials/installed.mjs';
import {runtimeMap} from './runtime.mjs';
import {materialMap} from './materials.mjs';
import {concepts} from './concepts.mjs';
import {exact} from './shared.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
export const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');

// CI independently rebuilds the AST. Also reject stale source locations
// for local lookups that reuse the checked-in inventory.
export function checkSources(inventory){
  assert.equal(inventory.typescriptVersion,ts.version,'Run npm ci --prefix tools/ability-inventory');
  const files=sourceFiles(root);
  exact(Object.keys(inventory.sourceHashes),files.map(f=>relativeSourcePath(root,f)),'Source inventory');
  for(const file of files){
    const path=relativeSourcePath(root,file);
    const sha=createHash('sha256').update(readFileSync(file,'utf8').replace(/^\uFEFF/,'')).digest('hex');
    assert.equal(sha,inventory.sourceHashes[path],'Stale source, refresh ability-inventory first: '+path);
  }
}

function semanticIndex(rt,materials){
  const select=(rows,key,tag)=>rows.filter(x=>x.concepts.includes(tag)).map(r=>r[key]);
  const shapes=rt.effects.flatMap(e=>e.shapes);
  return Object.entries(concepts).map(([id,title])=>{
    const entry={id,title,skills:select(rt.skills,'key',id),profiles:select(rt.profiles,'id',id),
      effects:select(rt.effects,'kind',id),shapes:select(shapes,'id',id),operations:select(rt.operations,'id',id),
      demands:select(materials.demands,'tag',id),cards:select(rt.cards,'name',id),contests:select(rt.contests,'id',id)};
    assert(entry.skills.length+entry.effects.length+entry.operations.length+entry.cards.length+
      entry.contests.length+entry.demands.length,'Unused concept '+id);
    return entry;
  });
}

function statistics(inv,rt,installed,materials,concepts){
  const {skills,profiles,programs,effects,commands,operations,cards,contests,system,domains}=rt;
  const shapes=effects.flatMap(e=>e.shapes),branches=shapes.flatMap(s=>s.branches);
  const typed=effects.flatMap(e=>e.producers.filter(p=>p.precision==='typed-effect'));
  const count=(rows,key)=>rows.reduce((n,r)=>n+r[key].length,0);
  return {...inv.summary,profiles:profiles.length,concepts:concepts.length,
    initialProfiles:profiles.filter(p=>p.initial).length,additionalProfiles:profiles.filter(p=>!p.initial).length,
    inline:skills.filter(s=>s.inline).length,staticPairs:count(skills,'effectKinds'),
    constructorPairs:count(effects,'constructorSkills'),
    siteLinks:skills.flatMap(s=>Object.values(s.producerRefs).flat()).length,
    typedProducers:typed.length,spreadSites:typed.filter(t=>t.viaSpread).length,
    payloads:typed.flatMap(p=>p.payloads??[]).length,
    names:branches.filter(b=>['name','skill'].includes(b.field)).length,
    stages:branches.filter(b=>b.field==='stage').length,structures:branches.filter(b=>b.field==='required').length,
    parameters:shapes.flatMap(s=>s.parameters??[]).length,branches:branches.length,
    backendKinds:effects.filter(e=>e.backend.length).length,
    commands:commands.length,commandKinds:effects.filter(e=>e.binding==='command').length,
    hostKinds:effects.filter(e=>e.binding==='host-queue').length,nativeKinds:effects.filter(e=>e.binding==='native').length,
    referencedOperations:operations.filter(o=>o.skills.length).length,
    ruleIds:programs.rules.length,ruleBindings:count(skills,'executableRules'),copies:programs.clones.length,
    cardRules:programs.cards.length,legacyEditions:programs.editions.length,versionCases:programs.versionCases.length,
    cardNames:cards.length,cards:cards.reduce((n,c)=>n+c.count,0),contests:contests.length,system:system.length,
    assignments:domains.assignments.length,presence:domains.presence.length,
    installed:installed.counts,materials:materials.summary};
}

export async function buildMap(){
  const inputs=readCapabilityInputs(),inv=inputs.inventory;
  checkSources(inv);
  const installed=compareInstalled(installedInputs());
  const runtime=runtimeMap(inv,installed);
  const materials=await materialMap(inputs,installed,runtime);
  const concepts=semanticIndex(runtime,materials);
  const summary=statistics(inv,runtime,installed,materials,concepts);
  return {schema:1,generator:'tools/capability-map/index.mjs',inventorySchema:inv.schemaVersion,
    inventoryDigest:digest(inv),sourceHashes:inv.sourceHashes,summary,concepts,
    products:inv.products,training:inv.training,installedOwners:installed.owners,
    ...runtime,materials};
}
