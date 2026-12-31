import assert from 'node:assert/strict';
import {candidatePlan,digest,replayCandidate,selectCandidate} from '../skill-materials/programs.mjs';
import {buildRoster,standardLibraries,standardPrograms} from '../compile-roster.mjs';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {retainedSkills} from '../../content/skill-kinds.ts';
import {prepareImports} from './preflight.mjs';
import {batchValues,screen,selectBatch} from './screen.mjs';

export {noImports,inspectCandidate} from './preflight.mjs';

export async function compileIntake(inputs){
  return compilePlan(await candidatePlan(),inputs);
}

const issued=new WeakSet();
function seal(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const item of Object.values(value))seal(item);
    Object.freeze(value);
  }
  return value;
}

export function requireCompiled(plan){
  assert(issued.has(plan),'A freshly compiled admission plan is required');
}

// Reuse one immutable, verified snapshot across a batch. Input files only
// select records. Never compile deserialized fields from a caller.
export function compilePlan(plan,inputs){
  const groups=selectCandidate(plan,'--plan').heroes;
  const files=inputs===undefined?selectBatch(plan):
    batchValues(inputs,groups.length,'Expected complete hero candidates');
  const selected=new Set(),usable=new Set(screen(plan).batch);
  for(const bytes of files){
    assert(bytes.length<=2000000,'Invalid candidate');
    assert.equal(replayCandidate(plan,bytes).verified,'--emit','A complete reviewed hero is required');
    const key=JSON.parse(bytes).input.hero.versionKey;
    assert(usable.has(key),'Version not eligible for admission '+key);
    assert(!selected.has(key),'Duplicate candidate '+key);
    selected.add(key);
  }
  // Catalog order, and therefore shuffle semantics, cannot depend on the
  // order of CLI arguments or a file system directory traversal.
  const {checks,extraPrograms,add,imports}=prepareImports(plan,selected);
  assert.equal(checks.length,selected.size,'Missing canonical candidate');
  const additions=add.importProfiles.map(h=>h.versionKey);
  const heroes=[...heroCatalog,...add.importProfiles];
  const programs=[...standardPrograms,...extraPrograms];
  const libraries=[...standardLibraries,...add.importLibrary.map(h=>({version:2,heroes:[h]}))];
  const result=buildRoster({heroes,libraries,programs,kinds:[...retainedSkills,...add.importKinds]});
  const keys=new Map(result.links);
  for(const h of checks)for(const s of h.compiled){
    const name=s.key.includes('/sk-')?s.key:h.versionKey+'/'+s.key;
    assert.deepEqual(keys.get(name).rules,s.executables.map(x=>x.id));
  }
  const artifacts={...result.artifacts,'content/compiled/identity-imports.ts':imports};
  const staged=seal(structuredClone({schema:1,scope:'isolated-identity-build',source:digest(checks),
    baseline:heroCatalog.map(h=>h.versionKey),checks,additions,artifacts}));
  issued.add(staged);
  return staged;
}
