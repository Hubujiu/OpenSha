import assert from 'node:assert/strict';
import {test} from 'node:test';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {reviewReceipt} from '../skill-materials/installed.mjs';
import {candidatePlan,digest,replayCandidate,selectCandidate} from '../skill-materials/programs.mjs';
import {compilePlan} from './compile.mjs';
import {screen,selectBatch} from './screen.mjs';

const plan=await candidatePlan();
const report=screen(plan);
const {materials,groups,installed,reviewed,eligible}=report;
const key=page=>'msgs-'+page+'-classic';
const ids=rows=>rows.map(m=>m.materialId);
const slots=installed.flatMap(h=>h.skills);

test('one authenticated plan accounts for all material and mode rows, including source gaps',()=>{
  assert.equal(report.schema,1);
  assert.equal(report.admission,'material-only');
  assert.equal(report.acquisition,'incomplete');
  assert.equal(report.planDigest,plan.planDigest);
  assert.deepEqual(JSON.parse(JSON.stringify(report)),report);
  assert.equal(screen(plan),report);
  assert.deepEqual(ids(materials),ids(plan.materials));
  assert.equal(new Set(ids(materials)).size,2648);
  assert.equal(groups.length,1042);
  assert.equal(groups.filter(g=>g.versionKey===null).length,32);
  assert.equal(groups.filter(g=>g.excludedPages).length,68);
  assert.deepEqual(groups.map(g=>[g.versionKey,g.mode,g.generalPageId,g.generalRevision]),
    plan.groups.map(g=>[g.versionKey,g.mode,g.generalPageId,g.generalRevision]));
  const grouped=groups.flatMap(g=>[...g.current,...g.historical]);
  assert.equal(new Set(grouped).size,grouped.length);
  const orphans=materials.filter(m=>m.groupIndex===null);
  assert.equal(orphans.filter(m=>m.evidence.ownerType==='linked').length,9);
  assert.equal(orphans.filter(m=>m.evidence.ownerType==='unlinked').length,8);
  assert.ok(orphans.every(m=>m.versionKey===null&&m.evidence.owner&&!m.eligible));
  assert.deepEqual(new Set([...grouped,...ids(orphans)]),new Set(ids(materials)));
  assert.equal(report.pending.length,report.summary.pendingPages);
  const gaps=materials.filter(m=>m.reasons.includes('source-unavailable'));
  assert.deepEqual(gaps.map(m=>[m.skillPageId,m.skillRevision]),[[16786,37845]]);
  assert.ok(groups[gaps[0].groupIndex].reasons.includes('source-unavailable'));
  assert.equal(materials.filter(m=>m.historical).length,643);
  assert.equal(materials.filter(m=>m.evidence.derived).length,180);
  assert.ok(groups.some(g=>g.historical.length&&!g.current.length));
  for(const m of materials){
    assert.equal(m.eligible,!m.reasons.length);
    if(m.historical||m.evidence.derived||m.mode!=='经典'||!m.reviewed)assert.equal(m.eligible,false);
  }
  for(const g of groups){
    assert.equal(g.eligible,!g.reasons.length);
    if(g.mode!=='经典'||!g.versionKey||!g.evidence.identityMode||g.evidence.inclusion!=='included'||
       !g.current.length||g.pendingPages.length||g.missing?.length)assert.equal(g.eligible,false);
  }
});

test('133 selected-field receipts retain all installed programs and separate observed differences from compilation',()=>{
  assert.deepEqual(installed.map(r=>r.versionKey),productionCatalog.heroes.map(h=>h.versionKey));
  assert.equal(installed.length,79);
  assert.equal(slots.length,133);
  assert.equal(slots.flatMap(s=>s.programs).length,139);
  assert.deepEqual(report.summary.classifications,{bounded:117,unresolved:12,different:1,narrower:3});
  assert.equal(report.summary.differences,4);
  assert.equal(report.summary.factionReviews,3);
  assert.equal(slots.flatMap(s=>s.witnesses).length,7);
  assert.deepEqual(slots.flatMap(s=>s.witnesses.filter(w=>!w.aligned)).map(w=>w.page).sort((a,b)=>a-b),
    [2476,3608,3674,13704]);
  for(const [i,row] of installed.entries()){
    const installedHero=productionCatalog.heroes[i];
    assert.deepEqual(row.profile,installedHero.profile);
    assert.equal(row.catalogDigest,digest(installedHero));
    assert.equal(row.eligible,false);
    assert.equal(row.canRecompile,reviewed.includes(row.versionKey));
    assert.deepEqual(row.skills.map(s=>s.key),installedHero.profile.skills);
    for(const [j,s] of row.skills.entries()){
      const slot=installedHero.skills[j];
      assert.deepEqual(s.reference,slot.reference);
      assert.equal(s.receipt,reviewReceipt(slot.reference,slot.programs,s.signals,s.status,s.scope));
      if(s.status!=='bounded')assert.ok(row.semanticReasons.includes('installed-scope-'+s.status));
      if(s.witnesses.some(w=>!w.aligned))assert.ok(row.semanticReasons.includes('runtime-difference'));
    }
  }
  assert.ok(installed.some(h=>!h.semanticReasons.length&&!h.canRecompile));
  assert.ok(installed.find(h=>h.versionKey===key(2027)).reasons.includes('installed-order-mismatch'));
});

test('only complete importable non-installed versions reach the new trial list',()=>{
  assert.deepEqual(reviewed,plan.heroes.map(h=>h.input.hero.versionKey));
  assert.equal(reviewed.length,42);
  assert.equal(installed.filter(r=>r.reviewed).length,38);
  assert.equal(materials.filter(m=>m.reviewed).length,90);
  assert.equal(materials.filter(m=>m.eligible).length,7);
  assert.deepEqual(eligible,[1178,467,1058,2150].map(key));
  assert.deepEqual(groups.filter(g=>g.eligible).map(g=>g.versionKey),eligible);
  assert.ok(materials.some(m=>m.reviewed&&!m.installed&&!m.eligible));
  for(const g of groups.filter(g=>g.reviewed)){
    const record=selectCandidate(plan,'--emit',g.versionKey);
    assert.equal(g.evidence.compiler.accepted,true);
    assert.equal(g.evidence.compiler.candidateDigest,digest(record));
    assert.deepEqual(g.current,record.input.evidence.map(e=>e.material.materialId));
    const active=materials.filter(m=>m.versionKey===g.versionKey&&!m.historical);
    assert.deepEqual(g.current,ids(active.sort((a,b)=>Number(a.evidence.ordinal)-Number(b.evidence.ordinal))));
    if(g.eligible){
      assert.equal(g.installed,false);
      assert.equal(g.mode,'经典');
      assert.equal(record.input.hero.profile.versionKey,g.versionKey);
      assert.ok(g.evidence.compiler.kinds.flat().every(k=>['event','challenge','action','query','library'].includes(k)));
      assert.ok(g.current.every(id=>materials.find(m=>m.materialId===id).eligible));
    }
  }
  const staged=compilePlan(plan,selectBatch(plan));
  assert.deepEqual(staged.additions,eligible);
  for(const check of staged.checks){
    const g=groups.find(row=>row.versionKey===check.versionKey);
    assert.equal(g.evidence.compiler.compiledDigest,digest(check.compiled));
  }
});

test('batch selection emits original canonical bytes in plan order and accepts no partial or ambiguous input',()=>{
  assert.deepEqual(selectBatch(plan),plan.heroes.map(h=>JSON.stringify(h)+'\n'));
  const mixed=[key(1058),key(1536),key(2797),key(1178)];
  const bytes=selectBatch(plan,Object.freeze(mixed));
  assert.deepEqual(selectBatch(plan,mixed.toReversed()),bytes);
  assert.deepEqual(bytes.map(text=>JSON.parse(text).input.hero.versionKey),reviewed.filter(k=>mixed.includes(k)));
  for(const file of bytes)assert.equal(replayCandidate(plan,file).verified,'--emit');
  const partial=materials.find(m=>m.reviewed&&!reviewed.includes(m.versionKey));
  for(const input of [[],null,true,key(1058),[undefined],[null],[{}],[''],[key(1058),key(1058)],
    [key(1058),key(2027)],[partial.versionKey],[partial.materialId],[key(1058)+' '],
    ['msgs-1058-1V1'],[groups.find(g=>g.excludedPages).versionKey],[plan.heroes[0]],Array(1)])
    assert.throws(()=>selectBatch(plan,input));
  let reads=0;
  const dynamic=Object.defineProperty([],0,{enumerable:true,get(){reads++;return key(1058)}});
  assert.throws(()=>selectBatch(plan,dynamic));
  assert.throws(()=>selectBatch(plan,new Proxy(mixed,{get(){reads++;return 1}})));
  assert.throws(()=>selectBatch(plan,[new Proxy({},{ownKeys(){reads++;return []}})]));
  assert.equal(reads,0);
});

test('a serialized or rehashed plan and the screening report never authorize a batch',()=>{
  const copy=structuredClone(plan);
  copy.groups[0].reasons=[];
  delete copy.planDigest;
  copy.planDigest=digest(copy);
  for(const fake of [structuredClone(plan),copy,report,{...plan},Object.create(plan),new Proxy(plan,{})]){
    assert.throws(()=>screen(fake),/regenerated plan/);
    assert.throws(()=>selectBatch(fake,[key(1058)]),/regenerated plan/);
  }
  assert.throws(()=>report.eligible.push(key(2027)));
  assert.throws(()=>groups[0].reasons.pop());
  assert.throws(()=>installed[0].skills[0].status='unresolved');
  assert.deepEqual(eligible,[1178,467,1058,2150].map(key));
});
