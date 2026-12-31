import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {atomicContract} from '../../engine/atomic/commands.ts';
import {atomicCapabilities} from '../../engine/atomic/registry.ts';
import {eventChoice,startEvent} from '../../engine/atomic/events.ts';
import {identity} from '../../standard/identity.ts';
import {installedIdentity} from '../../standard/unified-identity.ts';
import {vocabulary} from './evidence.mjs';
import {verifySnapshot} from './verify.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const text=path=>readFileSync(resolve(root,path),'utf8');
const json=path=>JSON.parse(text(path));

export function readCapabilityInputs(){
  return {
    rows:json('content/skill-materials/capability-links.json'),
    evidence:json('content/skill-materials/evidence.json'),
    inventory:json('docs/unified/ability-inventory.json'),
  };
}

function fields(obj,keys){
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).sort().join(' ')!==keys)
    throw Error('Invalid candidate fields');
}

function registry(inventory){
  const byId=new Map(atomicCapabilities.map(c=>[c.id,c]));
  const seen=new Set();
  if(byId.size!==atomicCapabilities.length||new Set(atomicCapabilities.map(c=>c.operation)).size!==byId.size||
      inventory.atomicCapabilities.length!==byId.size||inventory.summary.atomicCapabilities!==byId.size)
    throw Error('Incomplete or ambiguous atomic registry');
  for(const {nativeBackendKinds,...c} of inventory.atomicCapabilities){
    if(seen.has(c.id)||!isDeepStrictEqual(byId.get(c.id),c)||!c.contracts.length||!c.boundary.trim()||
        !Array.isArray(nativeBackendKinds))
      throw Error('Registry and inventory disagree on '+c.id);
    seen.add(c.id);
  }
  return byId;
}

// A source witness must be reproducible from this checkout. The inventory
// checker independently regenerates the call sites from the TypeScript AST.
function sourceChecker(inventory){
  const checked=new Map();
  return (file,line=1)=>{
    if(!/^(?:content|engine)\/[a-zA-Z0-9_/-]+\.ts$/.test(file))throw Error('Invalid source path');
    if(!checked.has(file)){
      const body=text(file);
      if(createHash('sha256').update(body).digest('hex')!==inventory.sourceHashes[file])
        throw Error('Stale capability source '+file);
      checked.set(file,body.split('\n'));
    }
    if(!Number.isSafeInteger(line)||line<1||!checked.get(file)[line-1]?.trim())
      throw Error('Invalid source location '+file);
    return checked.get(file)[line-1];
  };
}

function boundRules(inventory){
  const products=new Map();
  for(const product of inventory.products)for(const skill of product.skills){
    if(skill.implementation!=='dsl')continue;
    for(const id of skill.dslRuleIds){
      const owners=products.get(id)??new Set();
      owners.add(skill.mappingKey);
      products.set(id,owners);
    }
  }
  return inventory.skillMappings.flatMap(({key,executableRules})=>executableRules
    .filter(r=>products.get(r.id)?.has(key)).map(r=>({...r,key})));
}

function ruleWitness(w,capabilities,rules,check){
  fields(w,'capabilities point rule skill');
  if(!Array.isArray(w.capabilities)||!w.capabilities.length||new Set(w.capabilities).size!==w.capabilities.length)
    throw Error('Missing or duplicate rule operation');
  const atoms=w.capabilities.map(id=>{
    const c=capabilities.get(id);
    if(!c)throw Error('Unknown runtime capability '+id);
    return c;
  });
  const matches=rules.filter(r=>r.id===w.rule&&r.key===w.skill&&r.point===w.point);
  if(matches.length!==1||!atoms.every(c=>matches[0].operations.includes(c.operation)))
    throw Error('No unique installed rule for claimed operations '+w.rule);
  const {id,point,key,origin,dispatcher}=matches[0];
  check(origin);
  const dispatch=check(dispatcher.file,dispatcher.line);
  if(!dispatcher.file.startsWith('engine/')||!dispatcher.function||!dispatch.includes(dispatcher.function))
    throw Error('No runtime dispatcher for '+id);
  return {rule:id,point,key,origin,dispatcher,atoms};
}

// A lowerable operation with no installed product rule stays in a separate
// class. Require both the typed producer and an actual dispatch case.
function backendWitness(w,inventory,capabilities,rules,check){
  fields(w,'backend');
  const c=capabilities.get(w.backend);
  if(!c||rules.some(r=>r.operations.includes(c.operation)))
    throw Error('Invalid lowering-only reference');
  const kinds=inventory.atomicCapabilities.find(x=>x.id===w.backend).nativeBackendKinds;
  const effects=inventory.effects.filter(e=>kinds.includes(e.kind)&&e.atomicOperations.includes(c.operation));
  if(effects.length!==1)throw Error('Expected one lowering target');
  const effect=effects[0];
  const producer=effect.producers.find(p=>p.file==='engine/atomic/commands.ts'&&
    p.function===c.operation&&p.precision==='typed-effect');
  const lowering=effect.producers.find(p=>p.file==='engine/atomic/lower.ts'&&
    p.function==='lowerIntent'&&p.viaAtomic===c.operation&&p.precision==='typed-effect');
  const dispatch=effect.runtimeDispatch.find(d=>d.form==='switch-case'&&
    d.file===effect.runtimeBehavior?.implementation?.file&&d.line===effect.runtimeBehavior.implementation.line);
  if(!producer||!lowering||!dispatch||atomicContract(c.operation)!==c||
      !check(producer.file,producer.line).includes('"'+effect.kind+'"')||
      !check(lowering.file,lowering.line).includes('atom.'+c.operation+'(')||
      !check(dispatch.file,dispatch.line).includes('"'+effect.kind+'"'))
    throw Error('Missing lowering or dispatch evidence');
  return {kind:effect.kind,producer,lowering,dispatch,atoms:[c]};
}

// A deck operation may use either a constant or the current population.
// Probe the installed operation, including deaths and the dying state. These
// local inputs exercise the numeric observation only, not a full legal game.
function checkPopulation(witnesses){
  for(const {atoms,point,rule,key} of witnesses){
    if(point!=='prepare'||!atoms.some(a=>a.operation==='arrangeTop'&&a.reads.includes('livingSeats')))
      throw Error('Missing population observation');
    for(const scenario of [identity(8),installedIdentity()])for(let living=1;living<=scenario.seats.length;living++){
      const players=Array.from(scenario.seats,(_,seat)=>({
        seat,life:seat>=living?'dead':seat===1?'dying':'alive',general:{skills:seat?[]:[key]},
      }));
      const g={scenario,players,stack:[]};
      startEvent(g,{actor:0,id:rule});
      const choice=g.stack.pop();
      if(choice?.kind!=='eventChoice')throw Error('Missing population choice');
      eventChoice(g,choice);
      const alternatives=g.prompt?.options.map(o=>o.steps.filter(s=>s.kind==='stars'));
      if(alternatives?.length!==2||alternatives[0].length!==1||alternatives[1].length||
          alternatives[0][0].look!==Math.min(living,5))
        throw Error('Incorrect population-dependent count');
    }
  }
}

function selections(evidence){
  if(evidence.admission!=='material-only'||evidence.reviewStatus!=='unreviewed'||
      evidence.analyzed.length+evidence.missing.length!==evidence.total)
    throw Error('Unexpected material analysis scope');
  const counts=new Map(vocabulary.atom.map(tag=>[tag,0]));
  for(const {facts} of evidence.analyzed){
    const seen=new Set();
    for(const [tag] of facts.atom){
      if(!counts.has(tag)||seen.has(tag))throw Error('Unknown or duplicate selected label '+tag);
      seen.add(tag);
      counts.set(tag,counts.get(tag)+1);
    }
  }
  const {atoms}=evidence.coverage;
  if(Object.keys(atoms).length!==counts.size)throw Error('Vocabulary and analysis coverage disagree');
  for(const [tag,n] of counts){
    const row=atoms[tag];
    if(row?.selected!==n||!Number.isSafeInteger(row.witnessed)||!Number.isSafeInteger(row.lexical)||
        n>row.witnessed||row.witnessed>row.lexical||row.lexical>evidence.total)
      throw Error('Incorrect mechanism totals for '+tag);
  }
  return atoms;
}

export function auditCapabilityLinks({rows,evidence,inventory}){
  const counts=selections(evidence),capabilities=registry(inventory),rules=boundRules(inventory);
  const check=sourceChecker(inventory);
  check('engine/atomic/registry.ts');
  check('content/hero-skill-bindings.ts');
  check('content/hero-catalog.ts');
  if(!Array.isArray(rows)||rows.length!==vocabulary.atom.length)
    throw Error('Missing or additional mechanism links');
  const gaps=new Set(),lowering=new Set(),atomIds=new Set(),ruleIds=new Set();
  const mechanisms=rows.map((row,index)=>{
    const {tag,status,scope,remaining}=row;
    if(tag!==vocabulary.atom[index])throw Error('Wrong or duplicate mechanism '+tag);
    if(typeof remaining!=='string'||!remaining.trim())throw Error('Missing review boundary for '+tag);
    if(status==='gap'){
      fields(row,'remaining status tag');
      gaps.add(tag);
      return {...row,counts:counts[tag]};
    }
    fields(row,'remaining scope status tag witnesses');
    if(status!=='candidate'||typeof scope!=='string'||!scope.trim()||scope===remaining||
        !Array.isArray(row.witnesses)||!row.witnesses.length)
      throw Error('Missing bounded candidate for '+tag);
    const seen=new Set();
    const witnesses=row.witnesses.map(w=>{
      const backend=Object.hasOwn(w,'backend');
      const key=backend?w.backend:w.rule;
      if(seen.has(key))throw Error('Repeated runtime witness for '+tag);
      seen.add(key);
      const witness=backend?backendWitness(w,inventory,capabilities,rules,check):
        ruleWitness(w,capabilities,rules,check);
      for(const c of witness.atoms)atomIds.add(c.id);
      if(!backend)ruleIds.add(w.rule);
      return witness;
    });
    if(tag==='query.population')checkPopulation(witnesses);
    if(witnesses.every(w=>!w.rule))lowering.add(tag);
    return {tag,status,scope,remaining,counts:counts[tag],witnesses};
  });
  const hits=set=>evidence.analyzed.filter(({facts})=>facts.atom.some(([tag])=>set.has(tag))).length;
  return {admission:'material-only',reviewStatus:'unreviewed',
    labels:{total:rows.length,installedCandidate:rows.length-gaps.size-lowering.size,
      loweringOnly:lowering.size,withoutWitness:gaps.size},
    references:{ruleIds:ruleIds.size,capabilities:atomIds.size},
    versions:{total:evidence.total,analyzed:evidence.analyzed.length,missing:evidence.missing.length,
      selectingGap:hits(gaps),selectingLoweringOnly:hits(lowering),
      withoutSelectedAtom:evidence.analyzed.filter(r=>!r.facts.atom.length).length},
    mechanisms};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  if(args.length>1||args.some(a=>!['--check','--details'].includes(a)))
    throw Error('Usage: node capabilities.mjs [--check|--details]');
  await verifySnapshot(resolve(root,'content/skill-materials'));
  const {mechanisms,...summary}=auditCapabilityLinks(readCapabilityInputs());
  console.log(JSON.stringify(args.includes('--details')?{...summary,mechanisms}:summary,null,2));
}
