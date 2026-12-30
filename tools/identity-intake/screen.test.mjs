import assert from 'node:assert/strict';
import {test} from 'node:test';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {compileChallenges} from '../../engine/skill-dsl/challenges.ts';
import {compileEvents} from '../../engine/skill-dsl/events.ts';
import {compileQueries} from '../../engine/skill-dsl/queries.ts';
import {reviewReceipt} from '../skill-materials/installed.mjs';
import {candidatePlan,digest,replayCandidate,selectCandidate} from '../skill-materials/programs.mjs';
import {compilePlan} from './compile.mjs';
import {receiptContract} from './preflight.mjs';
import {screen,selectBatch,selectableVersions} from './screen.mjs';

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
    assert.equal(row.canRecompile,report.batch.includes(row.versionKey));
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
  assert.equal(report.summary.batch,42);
  const accepted=new Set([...eligible,...installed.filter(h=>h.canRecompile).map(h=>h.versionKey)]);
  assert.deepEqual(report.batch,reviewed.filter(k=>accepted.has(k)));
  assert.equal(report.summary.unsupportedReceipts,0);
  assert.equal(installed.filter(r=>r.reviewed).length,38);
  assert.equal(materials.filter(m=>m.reviewed).length,90);
  assert.equal(materials.filter(m=>m.eligible).length,7);
  assert.deepEqual(eligible,[1178,467,1058,2150].map(key));
  assert.deepEqual(groups.filter(g=>g.eligible).map(g=>g.versionKey),eligible);
  assert.ok(materials.some(m=>m.reviewed&&!m.installed&&!m.eligible));
  for(const g of groups.filter(g=>g.reviewed)){
    const record=selectCandidate(plan,'--emit',g.versionKey);
    assert.equal(g.evidence.compiler.candidateDigest,digest(record));
    if(!report.batch.includes(g.versionKey)){
      assert(g.reasons.length>0);
      assert.throws(()=>selectBatch(plan,[g.versionKey]));
      assert.throws(()=>compilePlan(plan,[JSON.stringify(record)+'\n']),/not eligible/);
      continue;
    }
    assert.equal(g.evidence.compiler.accepted,true);
    assert.deepEqual(g.current,record.input.evidence.map(e=>e.material.materialId));
    const active=materials.filter(m=>m.versionKey===g.versionKey&&!m.historical);
    assert.deepEqual(g.current,ids(active.sort((a,b)=>Number(a.evidence.ordinal)-Number(b.evidence.ordinal))));
    if(g.eligible){
      assert.equal(g.installed,false);
      assert.equal(g.mode,'经典');
      assert.equal(record.input.hero.profile.versionKey,g.versionKey);
      assert.ok(g.evidence.compiler.kinds.flat().every(k=>['event','challenge','query'].includes(k)));
      assert.ok(g.current.every(id=>materials.find(m=>m.materialId===id).eligible));
    }
  }
  const staged=compilePlan(plan,selectBatch(plan));
  assert.deepEqual(staged.additions,eligible);
  assert.deepEqual(compilePlan(plan),staged);
  for(const check of staged.checks){
    const g=groups.find(row=>row.versionKey===check.versionKey);
    assert.equal(g.evidence.compiler.compiledDigest,digest(check.compiled));
  }
});

test('future complete but unsupported reviews stay visible and cannot block or join a batch',()=>{
  const incoming=structuredClone(groups.filter(g=>g.reviewed));
  const reject=(page,reason)=>{
    const g=incoming.find(row=>row.versionKey===key(page));
    g.eligible=false;
    g.reasons.push(reason);
    Object.assign(g.evidence.compiler,{accepted:false,reason});
  };
  reject(1178,'unsupported-receipt');
  reject(351,'recompile-rejected');
  reject(1058,'reserved-program-id');
  // An accepted compiler result must not override a separate source gate.
  const pending=incoming.find(g=>g.versionKey===key(2150));
  assert(pending.evidence.compiler.accepted);
  pending.eligible=false;
  pending.reasons.push('pending-pages');
  const blocked=[1178,351,1058,2150].map(key);
  const available=selectableVersions(incoming);
  assert.deepEqual(available,reviewed.filter(k=>!blocked.includes(k)));
  assert.equal(incoming.filter(g=>g.reviewed).length,42);
  assert.deepEqual(selectableVersions(incoming,available.toReversed()),available);
  for(const k of blocked)assert.throws(()=>selectableVersions(incoming,[key(467),k]));
});

test('a reviewed slot needs support for its complete compiled operation and condition set',()=>{
  const slot=page=>plan.skills.find(r=>r.evidence.material.skillPageId===page);
  const contract=r=>receiptContract(r.evidence.material,(r.programs??[r.program]).map(p=>p.kind),r.compiled);
  const expected=new Map([[3506,'takePerPoint'],[3507,'replaceWithOwned'],[3503,'claimAvailableThenDraw'],
    [3504,'requestDodge'],[1059,'damagePrice'],[2151,'compareHigher'],[2152,'refillByCap']]);
  for(const [page,form] of expected){
    const item=materials.find(m=>m.skillPageId===page&&m.eligible);
    assert.equal(item.evidence.review.receiptContract,form);
    assert.equal(contract(slot(page)),form);
  }
  assert.equal(report.summary.unsupportedSkills,16);
  for(const page of [2209,3920,1457,3473,4278]){
    const r=slot(page),m=materials.find(m=>m.materialId===r.evidence.material.materialId);
    assert.equal(contract(r),null);
    assert.equal(m.reviewed,true);
    assert.equal(m.evidence.review.receiptContract,null);
    assert(m.reasons.includes('unsupported-receipt')&&m.reasons.includes('blocked-group'));
  }
  // Each alternative is legal in the DSL. A new filter, payment, target
  // or outcome that the current receipt does not attest is still blocked.
  for(const [page,compile,change] of [
    [3507,compileQueries,a=>a.when.color=['black']],
    [3507,compileQueries,a=>a.when.zone=['hand']],
    [3504,compileQueries,a=>a.when.need=['evade','slash']],
    [1059,compileChallenges,a=>a.prices[1][1]='armor'],
    [1059,compileChallenges,a=>a.prices.push(['discardSlot','treasure','treasure',2])],
    [1059,compileChallenges,a=>a.body[0][1].push(['damage','owner','target',1])],
    [2151,compileChallenges,a=>a.filters.pop()],
    [2151,compileChallenges,a=>a.body[0][1][0][1]='owner'],
    [2151,compileChallenges,a=>a.body.pop()],
    [3506,compileEvents,a=>a.body[0][3][3]=true],
    [2152,compileEvents,a=>a.body[0][3][1]='others'],
    [2152,compileEvents,a=>a.body[0][5][1][3]=4],
  ]){
    const variant=structuredClone(slot(page));
    change(variant.program.data);
    variant.compiled=compile([variant.program.data]);
    assert.equal(contract(variant),null,'Unexpected compiled receipt for '+page);
  }
  for(const [page,change] of [
    [3506,a=>a.when=[]],[3506,a=>delete a.repeat],
    [3507,a=>a.value='obtain'],[3507,a=>a.announce+='x'],
    [3503,a=>a.body[0][5].splice(1,1)],[3503,a=>a.body[0][5].reverse()],
    [3504,a=>a.conditions[1].allowed=['slash']],[3504,a=>a.value='蜀'],
    [1059,a=>a.prices[0][1]++],[1059,a=>a.frequency='target'],
    [2151,a=>a.compare.settle='processing'],[2151,a=>a.body[1][1][0][3]++],
    [2152,a=>a.body[0][5][1][2]='hp'],[2152,a=>a.body[0][6].push(['draw','owner',1,0])],
    [2152,a=>a.blocks.pop()],[2152,a=>a.versionKey+='x'],[2152,a=>a.key+='x'],
  ]){
    const r=structuredClone(slot(page));
    change(r.compiled[0]);
    assert.equal(contract(r),null,'Unexpected receipt for '+page);
  }
  const multi=structuredClone(slot(3507));
  multi.compiled.push({...multi.compiled[0],id:123456});
  assert.equal(contract(multi),null);
  const {evidence:{material},compiled}=slot(3507);
  for(const kinds of [[],['library'],['event'],['query','query']])
    assert.equal(receiptContract(material,kinds,compiled),null);
  assert.equal(receiptContract({...material,ruleFingerprint:slot(3504).evidence.material.ruleFingerprint},
    ['query'],compiled),null);
});

test('batch selection emits original canonical bytes in plan order and accepts no partial or ambiguous input',()=>{
  assert.deepEqual(selectBatch(plan),plan.heroes.filter(h=>report.batch.includes(h.input.hero.versionKey))
    .map(h=>JSON.stringify(h)+'\n'));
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
  assert.throws(()=>report.batch.push(key(2027)));
  assert.throws(()=>groups[0].reasons.pop());
  assert.throws(()=>installed[0].skills[0].status='unresolved');
  assert.deepEqual(eligible,[1178,467,1058,2150].map(key));
});
