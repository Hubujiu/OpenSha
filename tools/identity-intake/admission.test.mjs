import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {candidatePlan,selectCandidate} from '../skill-materials/programs.mjs';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {compilePlan} from './compile.mjs';
import {verifyAdmission} from './admission.mjs';
import {reportedReceipt,physicalFrame} from './receipts.mjs';

// Unit fixtures exercise the boundary for installed-only audits, including
// legacy general bindings, legacy skill bindings and a mixed library/history
// slot. The staged integration separately obtains real totals from Main.lean.
const source=await candidatePlan();
const files=[13406,1416,351].map(page=>JSON.stringify(
  selectCandidate(source,'--emit','msgs-'+page+'-classic'))+'\n');
const {artifacts,...manifest}=compilePlan(source,files);
const programs=JSON.parse(JSON.stringify(productionCatalog.heroes));
const slots=programs.flatMap(h=>h.skills);
const keys=[...new Set([...manifest.checks.map(h=>h.versionKey),...manifest.baseline])].slice(0,5);
const observation={source:manifest.source,versions:programs.length,initial:slots.length,
  witnesses:[],games:[{seed:7,keys,seats:[...keys].reverse(),steps:72,sha256:'a'.repeat(64),traceSha256:'b'.repeat(64)}],
  steps:72,negative:0,cold:3,
  commands:180,forged:19,lean:{games:1,steps:72,rejected:0}};

test('a physical receipt has exactly one payment form and no ignored fields',()=>{
  const common={point:'play',event:73,branch:'hp',target:2,price:0};
  const hp={...common,hp:1};
  assert.deepEqual(reportedReceipt(hp),{
    event:73,branch:'hp',outcome:{health:{target:2,price:0,hp:1}},
  });
  for(const malformed of [
    common,{...hp,card:34},{...hp,cards:[]},{...hp,helper:4},
    {...hp,point:'unobserved'},{point:'recruit',branch:'',event:1,effect:2,helper:4,need:'evade',cards:[9]},
    {point:'retrial',event:40,branch:'retrial',card:9,zone:'hand'},
  ])assert.throws(()=>reportedReceipt(malformed),/receipt|evidence contract/);
});

test('extract the last damage per seat in the same turn, independent of later payments',()=>{
  const row=(turn,...changes)=>({action:{stamp:turn},next:{
    turn,draw:[1],discard:[2],people:changes.map(changes=>({changes})),
  }});
  const damage=amount=>({kind:0,amount});
  const input=[row(5,[damage(5)],[damage(3)]),row(6,[damage(1),damage(2)],[]),
    row(6,[{kind:1,amount:1}],[]),row(6,[],[damage(4)])];
  const f=physicalFrame(input,3);
  assert.deepEqual(f.people.map(p=>p.damage),[2,null]);
  assert.deepEqual(f.people.map(p=>p.changes),[[],[damage(4)]]);
  assert.equal(f.pile,2);
  assert.deepEqual(f.recent.map(a=>a.stamp),[6,6,5]);
});

test('installed-only review preserves every entry and requires a complete group witness',()=>{
  assert(artifacts);
  assert.equal(manifest.additions.length,0);
  assert.deepEqual(manifest.checks.map(c=>c.versionKey),[351,1416,13406].map(p=>'msgs-'+p+'-classic'));
  const {negativeControls,...actual}=verifyAdmission(manifest,programs,observation);
  assert.deepEqual(actual,{schema:1,baseline:programs.length,requested:3,additions:0,installed:programs.length,
    initial:slots.length,rules:slots.flatMap(s=>s.programs).length,games:1,steps:72,rejected:0,witnesses:0});
  assert(negativeControls>=24);
});

test('fail closed before projection on ambiguous or malformed catalog rows',()=>{
  for(const edit of [
    a=>a[0].skills[0].reference.derived=false,
    a=>a[0].skills[0].programs[0].eligible=true,
    a=>a[0].profile.revision=null,
  ]){
    const changed=structuredClone(programs);
    edit(changed);
    assert.throws(()=>verifyAdmission(manifest,changed,observation),/catalog fields|explicit revision/);
  }
  const partial=structuredClone(manifest);
  partial.checks[0].evidence.pop();
  assert.throws(()=>verifyAdmission(partial,programs,observation),/submitted slots/);
});

test('trace projection rejects relabeled seats, premature picks and inflated per-game totals',t=>{
  const directory=mkdtempSync(resolve(tmpdir(),'opensha-admission-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const path=resolve(directory,'accepted.ndjson');
  const names=observation.games[0].seats.map(key=>{
    const {general}=heroCatalog.find(h=>h.versionKey===key);
    return general.versionKey??general.name;
  });
  const people=n=>names.map((name,i)=>({general:i<n?name:''}));
  const record={initial:{pool:names.map(n=>[n]),people:people(0)},
    moves:Array.from({length:72},(_,i)=>({action:{actor:i%5,choice:0},next:{revision:i+1,people:people(i+1)}}))};
  for(const [alter,message] of [
    [r=>r.moves.pop(),/per-game move count/],
    [r=>r.initial.pool[0][0]=observation.games[0].seats[0],/opening candidates/],
    [r=>r.initial.people[1].general=names[1],/Preselected/],
    [r=>r.moves[1].action.actor=0,/Repeated draft/],
    [r=>r.moves[2].next.people[4].general=names[4],/replay seats/],
    [r=>r.moves.at(-1).next.people.reverse(),/replay seats/],
  ]){
    const changed=structuredClone(record);
    alter(changed);
    writeFileSync(path,JSON.stringify(changed)+'\n');
    assert.throws(()=>verifyAdmission(manifest,programs,observation,path),message);
  }
});
