import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {pack,verifyBundle,writeArchive,readArchive,capture,restore,publishProposal,sha} from './index.mjs';
import {capture as oldCapture,restore as oldRestore} from '../hero-dispatch-executor/snapshot.mjs';
import {inspectJournalDirectory,acquireGlobalGuard,validateJournalSnapshotFiles} from '../hero-dispatch-executor/guard.mjs';

// Public synthetic scopes only. No private/production journal or provider receipt.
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
function rebind(bundle,mutate){
  const b=new Map(bundle),m=JSON.parse(b.get('manifest.json')),p=JSON.parse(b.get('head.json'));mutate(m,b);
  const mb=json(m);b.set('manifest.json',mb);p.manifestSha256=sha(mb);const pb=json(p);b.set('head.json',pb);return {bundle:b,head:{streamId:p.streamId,mode:p.mode,sequence:p.sequence,sha256:sha(pb)}};
}
function alterChunk(m,b,i,change){
  const c=m.chunks[i],x=JSON.parse(gunzipSync(b.get(c.file))),old=c.file;change(x.files);
  const raw=Buffer.from(JSON.stringify(x)),gzip=gzipSync(raw,{level:9}),gzipSha256=sha(gzip);
  c.file='chunk-'+String(c.index).padStart(5,'0')+'-'+gzipSha256.slice(0,12)+'.gz';
  Object.assign(c,{rawBytes:raw.length,rawSha256:sha(raw),gzipBytes:gzip.length,gzipSha256,entries:x.files.length,first:x.files[0]?.name,last:x.files.at(-1)?.name});
  b.delete(old);b.set(c.file,gzip);
}

test('720 terminal + one unresolved synthetic scope: real old checkpoint versus compressed bounded chunks, exact private restore',()=>{
  const root=mkdtempSync(join(tmpdir(),'opensha-chunk-scale-'));
  try{
    const f=fixture(720),legacy=legacyBytes(f),journal=join(root,'journal'),archive=join(root,'archive'),recovered=join(root,'recovered');
    oldRestore(journal,legacy,sha(legacy));assert.equal(inspectJournalDirectory(journal).readyForNewScope,false);
    let t=performance.now();const old=oldCapture(journal);const oldCaptureMs=performance.now()-t;
    const opt={streamId,mode,previous:{kind:'legacy',sequence:25,sha256:old.sha256},previousLegacyBytes:old.bytes,chunkTargetBytes:32768};
    t=performance.now();const p=capture(journal,opt);const captureMs=performance.now()-t;
    assert.equal(p.head.sequence,26);assert.equal(p.manifest.progress,'legacy-repack-no-new-journal-transition');
    t=performance.now();writeArchive(archive,p.bundle);const writeMs=performance.now()-t;
    t=performance.now();const readBack=readArchive(archive),checked=verifyBundle(readBack,p.head),verifyMs=performance.now()-t;
    sameFiles(f,checked.files);
    t=performance.now();const r=restore(recovered,readBack,p.head);const restoreMs=performance.now()-t;
    assert.equal(r.journals.length,721);assert.equal(r.readyForNewScope,false);assert.equal(r.blockers.filter(x=>x.kind==='unresolved-journal').length,1);
    const pending=state(720,'send-pending'),pendingFile=pending.taskId+'.simulation.dispatch-journal.json';
    assert.throws(()=>acquireGlobalGuard(recovered,state(999,'prepared').taskId+'.simulation.dispatch-journal.json','absent'),/blocks new scope/);
    const lock=acquireGlobalGuard(recovered,pendingFile,sha(f.get(pendingFile)));lock.release();
    const bytes=[...p.bundle.values()].reduce((n,b)=>n+b.length,0);assert.ok(bytes<old.bytes.length);
    assert.ok(p.manifest.chunks.length>1&&p.manifest.chunks.every(c=>c.rawBytes<=32768));
    console.log('CHECKPOINT_SCALE '+JSON.stringify({syntheticOnly:true,scopes:r.journals.length,files:f.size,oldBytes:old.bytes.length,chunkedBytes:bytes,chunks:p.manifest.chunks.length,maxRawChunk:Math.max(...p.manifest.chunks.map(c=>c.rawBytes)),maxGzipChunk:Math.max(...p.manifest.chunks.map(c=>c.gzipBytes)),oldCaptureMs:Math.round(oldCaptureMs),newCaptureMs:Math.round(captureMs),writeMs:Math.round(writeMs),verifyMs:Math.round(verifyMs),restoreMs:Math.round(restoreMs),blocked:r.blockers.length,externalSideEffects:0}));
    assert.equal(p.admission.externalExecutionAllowed,false);
  }finally{rmSync(root,{recursive:true,force:true})}
});
test('deterministic archive, exact trusted stream/mode/sequence/head required',()=>{
  const f=fixture(50),a=pack(f,genesis),b=pack(f,genesis);
  assert.deepEqual(a.head,b.head);sameFiles(a.bundle,b.bundle);sameFiles(f,verifyBundle(a.bundle,a.head).files);
  assert.throws(()=>verifyBundle(a.bundle,{...a.head,sequence:2}),/sequence/);
  assert.throws(()=>verifyBundle(a.bundle,{...a.head,streamId:'another-stream'}),/stream/);
  assert.throws(()=>verifyBundle(a.bundle,{...a.head,mode:'coordination'}),/mode/);
  assert.throws(()=>verifyBundle(a.bundle,{...a.head,sha256:H(1,'wrong')}),/digest/);
});
test('same-head no-op and explicit genesis proof are not implicit admissions',()=>{
  const f=fixture(),a=pack(f,genesis);
  assert.throws(()=>pack(f,{...genesis,genesisConfirmed:false}),/empty-history/);
  assert.throws(()=>pack(f,nextOptions(a)),/no new journal transition/);
  assert.throws(()=>pack(f,{...nextOptions(a),previousBundle:undefined}),/previous exact chunked/);
});
test('trusted previous append, stale CAS, rollback and deletion detected',()=>{
  const f=fixture(),a=pack(f,genesis),n=new Map(f);
  addState(n,state(6,'done'));addState(n,state(7,'prepared'));
  const b=pack(n,nextOptions(a));assert.equal(b.head.sequence,2);assert.equal(b.manifest.progress,'appended-history');
  assert.deepEqual(publishProposal(a.head,b.bundle,b.head).expected,a.head);
  assert.throws(()=>publishProposal(b.head,b.bundle,b.head),/predecessor changed/);
  assert.throws(()=>verifyBundle(a.bundle,b.head),/digest mismatch/);
  assert.throws(()=>pack(f,nextOptions(b)),/rollback or deletion/);
  const rewind=new Map(n);addState(rewind,state(6,'send-pending'));
  assert.throws(()=>pack(rewind,nextOptions(b)),/terminal journal rewritten/);
  const oldState=new Map(f);addState(oldState,state(6,'needs-reconciliation'));
  const c=pack(oldState,nextOptions(a));
  assert.throws(()=>pack(f,nextOptions(c)),/rollback, divergent/);
});
test('non-appended history and sidecar-only rewrite reject even if guard shape is valid',()=>{
  const f=fixture(),a=pack(f,genesis),n=new Map(f),p=state(6,'needs-reconciliation');
  p.history[0].at='2026-12-27T23:59:00.000Z';addState(n,p);
  assert.throws(()=>pack(n,nextOptions(a)),/divergent/);
  const m=new Map(f),name=[...m.keys()].find(x=>x.endsWith('.guard.json'));
  m.set(name,Buffer.from(JSON.stringify(JSON.parse(m.get(name)))));addState(m,state(6,'needs-reconciliation'));
  assert.throws(()=>pack(m,nextOptions(a)),/sidecar changed/);
});
test('missing/unknown chunks or damaged actual compressed bytes fail closed',()=>{
  const a=pack(fixture(90),genesis),c=a.manifest.chunks[0],missing=new Map(a.bundle);missing.delete(c.file);
  assert.throws(()=>verifyBundle(missing,a.head),/missing\/extra/);
  const extra=new Map(a.bundle);extra.set('junk.gz',Buffer.from('x'));assert.throws(()=>verifyBundle(extra,a.head),/missing\/extra/);
  const bad=new Map(a.bundle),b=Buffer.from(bad.get(c.file));b[b.length-4]^=1;bad.set(c.file,b);
  assert.throws(()=>verifyBundle(bad,a.head),/corrupt compressed/);
});
test('structurally reordered/duplicated chunk manifest rejects even after hypothetical rebind',()=>{
  const a=pack(fixture(90),genesis);
  for(const x of [rebind(a.bundle,m=>m.chunks.reverse()),rebind(a.bundle,m=>{m.chunks[1]={...m.chunks[0]}})]){
    assert.throws(()=>verifyBundle(x.bundle,x.head),/out-of-order chunk/);
  }
});
test('duplicate/missing file within freshly re-bound chunk cannot evade original guard',()=>{
  const a=pack(fixture(90),genesis);
  const dup=rebind(a.bundle,(m,b)=>alterChunk(m,b,0,rows=>{rows.splice(1,0,structuredClone(rows[0]))}));
  assert.throws(()=>verifyBundle(dup.bundle,dup.head),/duplicate|out-of-order file/);
  const missing=rebind(a.bundle,(m,b)=>alterChunk(m,b,0,rows=>{rows.splice(1,1)}));
  assert.throws(()=>verifyBundle(missing.bundle,missing.head),/whole file set|unverified snapshot|orphan/);
  const f=fixture();f.delete([...f.keys()].find(x=>x.endsWith('.guard.json')));
  assert.throws(()=>pack(f,genesis),/unverified snapshot/);
});
test('manifest/head schema, wrong predecessor and bounded decompression refusal',()=>{
  const a=pack(fixture(90),genesis),p=JSON.parse(a.bundle.get('head.json'));p.previous.sequence=3;
  const wrong=new Map(a.bundle),pb=json(p);wrong.set('head.json',pb);
  assert.throws(()=>verifyBundle(wrong,{...a.head,sha256:sha(pb)}),/invalid independently bound predecessor|non-contiguous/);
  const small=rebind(a.bundle,m=>{m.chunks[0].rawBytes=1});assert.throws(()=>verifyBundle(small.bundle,small.head));
});
test('interrupted output, existing directory, unsafe path and unknown local file are not recovery',()=>{
  const t=mkdtempSync(join(tmpdir(),'opensha-chunk-partial-'));
  try{
    const a=pack(fixture(),genesis),partial=join(t,'partial'),target=join(t,'target');mkdirSync(partial);
    const c=a.manifest.chunks[0];writeFileSync(join(partial,c.file),a.bundle.get(c.file));
    assert.throws(()=>verifyBundle(readArchive(partial),a.head),/invalid\/empty archive/);
    assert.throws(()=>writeArchive(partial,a.bundle),/EEXIST/);
    mkdirSync(target);assert.throws(()=>restore(target,a.bundle,a.head),/EEXIST/);
    const bad=new Map(a.bundle);bad.set('../escape',Buffer.from('bad'));assert.throws(()=>writeArchive(join(t,'bad'),bad),/unsafe filename/);
    writeFileSync(join(partial,'unknown'),Buffer.from('x'));assert.throws(()=>readArchive(partial),/unknown archive entry/);
  }finally{rmSync(t,{recursive:true,force:true})}
});
test('mode separation, exact legacy bytes and pending unknown preserved',()=>{
  const f=fixture(5,'needs-reconciliation'),a=pack(f,genesis),v=verifyBundle(a.bundle,a.head);sameFiles(f,v.files);
  const mixed=new Map(f);addState(mixed,state(999,'done','coordination'));assert.throws(()=>pack(mixed,genesis),/wrong mode/);
  const old=legacyBytes(f),p={streamId,mode,previous:{kind:'legacy',sequence:9,sha256:sha(old)},previousLegacyBytes:old};
  const converted=pack(f,p);assert.equal(converted.head.sequence,10);
  assert.throws(()=>pack(f,{...p,previousLegacyBytes:Buffer.from('tampered')}),/digest/);
});
