import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {sha} from './index.mjs';
import {validateJournalSnapshotFiles} from '../hero-dispatch-executor/guard.mjs';
import {prepareTransport,stageTransport,recoverTransport,restoreTransport,proposal} from './note-transport.mjs';
const streamId='synthetic-opensha-720',mode='simulation',at='2026-12-28T00:00:00.000Z';
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const H=(i,n)=>sha(Buffer.from('synthetic:'+i+':'+n)),F=(i,n)=>H(i,n).slice(0,40);
const genesis={streamId,mode,previous:{kind:'genesis',sequence:0,sha256:H(0,'independent-empty-history-mock')},genesisConfirmed:true,chunkTargetBytes:32768};
function state(i,phase='done',stateMode=mode){
  const taskId=H(i,'scope'),s={schema:'opensha.dispatch-execution/1',taskId,claimId:H(i,'claim').slice(0,24),planSha256:H(i,'plan'),mode:stateMode,phase,createdAt:at,sendAttempt:1,pending:null,confirmed:{},history:[]};
  const add=event=>s.history.push({event,at,sequence:s.history.length+1});
  const action=kind=>sha(Buffer.from(JSON.stringify([taskId,kind,1])));
  add('prepared');if(phase==='prepared')return s;
  add('issued-cas-roster');s.confirmed.roster={ref:F(i,'roster-ref'),blob:F(i,'roster-blob'),evidenceSha256:H(i,'roster-proof')};add('confirmed-roster-cas');
  add('issued-cas-handoff');s.confirmed.handoff={ref:F(i,'handoff-ref'),blob:F(i,'handoff-blob'),evidenceSha256:H(i,'handoff-proof')};add('confirmed-handoff-cas');
  add('issued-send');
  if(phase==='done'){s.receipt={actionId:action('send'),receiptSha256:H(i,'receipt'),evidenceSha256:H(i,'receipt-proof'),observedAt:at};add('confirmed-send-receipt');}
  else{
    s.pending={kind:'send',actionId:action('send'),issuedAt:at};
    if(phase==='needs-reconciliation'){s.reason='send-timeout-unknown';s.repair={blockedSend:true};add('needs-reconciliation:send-timeout-unknown');}
  }
  return s;
}
function addState(files,s){
  const name=s.taskId+'.'+s.mode+'.dispatch-journal.json',b=json(s);
  files.set(name,b);files.set(name+'.guard.json',json({schema:'opensha.dispatch-journal-seal/1',file:name,taskId:s.taskId,mode:s.mode,phase:s.phase,stateSha256:sha(b)}));return name;
}
function fixture(n=6,last='send-pending'){
  const f=new Map();for(let i=0;i<n;i++)addState(f,state(i));
  addState(f,state(n,last));validateJournalSnapshotFiles(f);return f;
}
function sameFiles(a,b){assert.deepEqual([...a.keys()].sort(),[...b.keys()].sort());for(const [name,bytes] of a)assert.deepEqual(b.get(name),bytes,name);}
function nextOptions(previous,overrides={}){return {streamId,mode,previous:{kind:'chunked',sequence:previous.head.sequence,sha256:previous.head.sha256},previousBundle:previous.bundle,chunkTargetBytes:32768,...overrides};}
function legacyBytes(f){return json({schema:'opensha.dispatch-private-snapshot/1',files:[...f].sort(([a],[b])=>a.localeCompare(b)).map(([name,b])=>({name,sha256:sha(b),size:b.length,base64:b.toString('base64')}))})}

function store(initial=new Map()){let map=new Map(initial);return {map,read:async k=>map.get(k)??null,create:async(k,v)=>{assert.ok(!map.has(k));map.set(k,v)}}}
const source=(bytes,sequence)=>({sequence,legacySha256:sha(bytes),streamId,mode});
test('721 scope exact legacy restore and reuse, pending remains blocked',async()=>{
 const f=fixture(720),b=legacyBytes(f),s=store();let t=performance.now();const p=prepareTransport(b,source(b,32));const build=performance.now()-t;t=performance.now();const report=await stageTransport(p,s);const stageMs=performance.now()-t;assert.equal(report.creates,p.objects.size);
 assert.ok([...s.map.values()].every(x=>x.length<=45000));const recovered=await recoverTransport(p.pointer,s,{expectedPrevious:null});assert.deepEqual(recovered.bytes,b);sameFiles(recovered.files,f);
 const base=mkdtempSync(join(tmpdir(),'note-synthetic-'));try{const dir=join(base,'recovered');const g=await restoreTransport(dir,p.pointer,s);assert.equal(g.readyForNewScope,false);assert.equal(g.blockers.length,1);sameFiles(new Map(readdirSync(dir).map(n=>[n,readFileSync(join(dir,n))])),f);await assert.rejects(restoreTransport(dir,p.pointer,s));}finally{rmSync(base,{recursive:true,force:true})}
 const b2=legacyBytes(f),p2=prepareTransport(b2,source(b2,33),{prior:p.pointer,previousLegacyBytes:b}); const r2=await stageTransport(p2,s);assert.ok(r2.reused>0);assert.ok(r2.creates<report.creates);assert.deepEqual((await recoverTransport(p2.pointer,s)).bytes,b2);assert.equal((await proposal(p2,s,p.pointer)).externalExecutionAllowed,false);
 const repeat=await stageTransport(p2,s);assert.equal(repeat.creates,0);
 addState(f,state(90000));const b3=legacyBytes(f);const p3=prepareTransport(b3,source(b3,34),{prior:p2.pointer,previousLegacyBytes:b2});const r3=await stageTransport(p3,s);assert.deepEqual((await recoverTransport(p3.pointer,s)).bytes,b3);
 console.log('NOTE_SCALE '+JSON.stringify({syntheticOnly:true,scopes:721,files:1442,growthScopes:722,growthFiles:f.size,legacyBytes:b.length,objects:report.creates,initialChars:report.writtenChars,maxChars:Math.max(...[...s.map.values()].map(x=>x.length)),buildMs:build,stageMs,repackReused:r2.reused,repackCreated:r2.creates,repackChars:r2.writtenChars,repeatCreates:repeat.creates,actualGrowthReused:r3.reused,actualGrowthCreated:r3.creates,actualGrowthChars:r3.writtenChars,externalSideEffects:0}));
});
test('missing/corrupt, stale/wrong pointer, unknown and interrupted writes fail closed',async()=>{
 const b=legacyBytes(fixture()),p=prepareTransport(b,source(b,32)),s=store();await stageTransport(p,s);
 const first=[...s.map.keys()].find(k=>k!=='objects/'+p.pointer.rootSha256);const saved=s.map.get(first);s.map.delete(first);await assert.rejects(recoverTransport(p.pointer,s));s.map.set(first,saved+'x');await assert.rejects(recoverTransport(p.pointer,s));s.map.set(first,'A'.repeat(50000));await assert.rejects(recoverTransport(p.pointer,s));s.map.set(first,saved);
 await assert.rejects(recoverTransport({...p.pointer,sequence:39},s));await assert.rejects(recoverTransport({...p.pointer,legacySha256:sha(Buffer.from('bad'))},s));await assert.rejects(proposal(p,s,p.pointer));
 const bad=store();let calls=0;const interrupt={read:bad.read,create:async(k,v)=>{await bad.create(k,v);if(++calls===2)throw Error('unknown outcome')}};await assert.rejects(stageTransport(p,interrupt));assert.ok(!bad.map.has('objects/'+p.pointer.rootSha256));await assert.rejects(recoverTransport(p.pointer,bad));const repaired=await stageTransport(p,bad);assert.ok(repaired.reused>=2);
 const extra=Buffer.from('unreferenced');const tampered={...p,objects:new Map(p.objects)};tampered.objects.set('objects/'+sha(extra),extra.toString('base64'));const untouched=store();await assert.rejects(stageTransport(tampered,untouched));assert.equal(untouched.map.size,0);
 const unknown={read:async()=>{throw Error('unavailable')},create:async()=>assert.fail('write after unknown')};await assert.rejects(stageTransport(p,unknown));
 assert.throws(()=>prepareTransport(b,source(b,31),{prior:p.pointer,previousLegacyBytes:b}));assert.throws(()=>prepareTransport(legacyBytes(fixture(1)),source(legacyBytes(fixture(1)),33),{prior:p.pointer,previousLegacyBytes:b}));
});
test('new scope retains old files but exact legacy bytes and no live CAS',async()=>{
 const f=fixture(5),b=legacyBytes(f),p=prepareTransport(b,source(b,1));addState(f,state(777));const b2=legacyBytes(f),p2=prepareTransport(b2,source(b2,2),{prior:p.pointer,previousLegacyBytes:b});const s=store();await stageTransport(p,s);await stageTransport(p2,s);assert.deepEqual((await recoverTransport(p2.pointer,s,{expectedPrevious:p.pointer})).bytes,b2);await assert.rejects(recoverTransport(p2.pointer,s,{expectedPrevious:null}));
});
