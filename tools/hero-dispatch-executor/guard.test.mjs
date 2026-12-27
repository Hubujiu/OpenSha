import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,readdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync,spawn} from 'node:child_process';
import {plan} from '../hero-dispatch/index.mjs';
import {select} from './index.mjs';
import {inspectJournalDirectory} from './guard.mjs';
const here=dirname(fileURLToPath(import.meta.url)),cli=resolve(here,'index.mjs'),inspect=resolve(here,'guard.mjs');
const sha=b=>createHash('sha256').update(b).digest('hex'),F=c=>c.repeat(40),proof='a'.repeat(64);
const now=Date.parse('2026-12-28T09:00:00+08:00'),at=new Date(now).toISOString(),expiry=new Date(now+60000).toISOString();
const initRefs={roster:{ref:F('1'),blob:F('2')},handoff:{ref:F('3'),blob:F('4')},gate:{ref:F('5')}};
const claimedRefs={roster:{ref:F('6'),blob:F('7')},handoff:{ref:F('8'),blob:F('9')},gate:initRefs.gate};
function fixture(){
  const rows=['H1','H2'].flatMap((lane,i)=>['经典','国战'].map((edition,j)=>({unit_key:'msgs-'+(11+i),version_key:'msgs-'+(11+i)+(j?'-guozhan':'-classic'),hero:'武将'+i,version:edition,original_batch:'C15',proposed_lane:lane,reference_url:'https://wiki.biligame.com/msgs/mock'+i,wiki_revision:'101',special_review:'normal',claim_state:'transfer-pending',faction:'魏'})));
  const hof=r=>({...r,release:'待协调复核，未释放',portrait_work:'未开画',reference_state:'文件已核',source_sha256:proof});
  const pre=r=>({unitKey:r.unit_key,versionKey:r.version_key,name:r.hero,version:r.version,wikiRevision:r.wiki_revision,source:r.reference_url,claimState:r.claim_state,...(r.version==='经典'?{verifiedWikiRevision:r.wiki_revision,skillIds:['sk-22'],targetModeStatus:'identity-source-verified-recheck-ledger-before-claim',identityModeEvidence:'verified-public-page-classic-identity-and-footer-revision'}:{targetModeStatus:'defer-current-mode-if-group-claimed'})});
  const queues=[{path:'preflight',data:{schema:'opensha-resume-queue/1',kind:'preflight-only-no-claims',lanes:{H1:[rows.slice(0,2).map(pre)],H2:[rows.slice(2).map(pre)]}}}];
  return {rows,handoff:new Map(rows.map(r=>[r.version_key,hof(r)])),queues};
}
function makePlan(f,refs=initRefs,renew=false){const p=plan({...f,qualification:[],occupancy:{schema:'opensha.dispatch-occupancy/1',complete:true,refs:{roster:refs.roster.ref,handoff:refs.handoff.ref,gate:refs.gate.ref},capturedAt:at,admission:'available',lanes:{H1:{owner:'H1',claimState:renew?'claimed-batch-14':'claimed-batch-13',maxGroups:1,maxVersions:2},H2:{owner:'H2',claimState:'claimed-batch-13',maxGroups:1,maxVersions:2}},jobs:[],holds:[]},refs});const bytes=Buffer.from(JSON.stringify(p));return {p,bytes};}
function getJob(p,lane){return select(p.bytes,sha(p.bytes),p.p.selected.find(x=>x.lane===lane).claimId);}
function obs(job){return {schema:'opensha.dispatch-observation/1',kind:'offline-simulation',taskId:job.taskId,observedAt:at,roster:{...job.sides.roster,rows:job.expected.roster},handoff:{...job.sides.handoff,rows:job.expected.handoff},admission:{status:'available',normal:true,observedAt:at,expiresAt:expiry,evidenceSha256:proof},sendCapability:{lane:job.lane,owner:job.owner,exact:true,canSend:true,observedAt:at,expiresAt:expiry,evidenceSha256:proof},releaseAuthorization:{taskId:job.taskId,claimId:job.claimId,owner:job.owner,lane:job.lane,coordinatorApproved:true,wholePage:true,versionKeys:job.versions.map(v=>v.versionKey),expectedRosterBlob:job.sides.roster.blob,expectedHandoffBlob:job.sides.handoff.blob,observedAt:at,expiresAt:expiry,evidenceSha256:proof},occupancy:{unitKey:job.unitKey,taskId:job.taskId,exclusive:true,observedAt:at,evidenceSha256:proof},sourceChecks:job.versions.filter(v=>v.mode==='identity').map(v=>({versionKey:v.versionKey,source:v.source,revision:v.revision,mode:'identity',status:'confirmed-exact',observedAt:at,evidenceSha256:proof}))};}
function setup(){const temp=mkdtempSync(join(tmpdir(),'opensha-global-guard-')),journalDir=join(temp,'journals'),f=fixture(),p=makePlan(f),a=getJob(p,'H1'),b=getJob(p,'H2');return {temp,journalDir,f,p,a,b,oa:obs(a),ob:obs(b)};}
function args(t,p,j,o,expected='absent',clock=at){const planPath=join(t.temp,'plan-'+j.taskId+'.json'),obsPath=join(t.temp,'obs-'+j.taskId+'.json');writeFileSync(planPath,p.bytes);writeFileSync(obsPath,JSON.stringify(o));return [cli,'--plan',planPath,'--plan-sha256',sha(p.bytes),'--claim',j.claimId,'--observation',obsPath,'--journal-dir',t.journalDir,'--expected-state-sha256',expected,'--mode','simulation','--now',clock];}
function run(t,p,j,o,expected='absent',clock=at){const r=spawnSync(process.execPath,args(t,p,j,o,expected,clock),{encoding:'utf8',maxBuffer:2*1024*1024});return {status:r.status,out:r.stdout?JSON.parse(r.stdout):null,err:r.stderr??''};}
function ok(r){assert.equal(r.status,0,r.err);return r.out;}
function blocked(r,kind){assert.equal(r.status,2);assert.equal(r.out?.schema,'opensha.dispatch-global-guard/1',r.err);assert.equal(r.out?.externalExecutionAllowed,false);if(kind)assert.ok(r.out.blockers.some(b=>b.kind===kind),JSON.stringify(r.out));return r.out;}
function inspectCLI(t,ready){const r=spawnSync(process.execPath,[inspect,'--journal-dir',t.journalDir],{encoding:'utf8'});assert.equal(r.status,ready?0:2);const p=JSON.parse(r.stdout);assert.equal(p.readyForNewScope,ready);return p;}
function successWrite(j,o,x,side,refs=claimedRefs){const old=o[side];o[side]={...refs[side],rows:j.next[side]};o.receipt={taskId:j.taskId,actionId:x.action.actionId,side,status:'confirmed',beforeRef:old.ref,beforeBlob:old.blob,afterRef:o[side].ref,afterBlob:o[side].blob,evidenceSha256:proof,observedAt:at};}
function prepareA(t){return ok(run(t,t.p,t.a,t.oa));}
function advanceA(t,x){return ok(run(t,t.p,t.a,t.oa,x.stateSha256));}
function oneCAS(t,x){x=advanceA(t,x);assert.equal(x.action.kind,'cas-roster');successWrite(t.a,t.oa,x,'roster');x=advanceA(t,x);assert.equal(x.state.phase,'roster-confirmed');delete t.oa.receipt;return x;}
function cleanup(t){rmSync(t.temp,{recursive:true,force:true});}

test('two lanes via fresh Node CLI processes: second CAS failure, restart and unknown send block B, complete actual-scope receipt then fresh replan enables B',()=>{const t=setup();try{
 let x=prepareA(t);assert.equal(x.state.phase,'prepared');blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');inspectCLI(t,false);
 x=oneCAS(t,x);blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');x=advanceA(t,x);assert.equal(x.action.kind,'cas-handoff');t.oa.receipt={taskId:t.a.taskId,actionId:x.action.actionId,side:'handoff',status:'failed',observedAt:at,evidenceSha256:proof};x=advanceA(t,x);assert.equal(x.state.phase,'needs-reconciliation');assert.equal(x.action.sideEffect,false);
 // Every call is a new process: no in-memory state from process A survives.
 blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');inspectCLI(t,false);delete t.oa.receipt;
 t.oa.handoff={...claimedRefs.handoff,rows:t.a.next.handoff};t.oa.resolution={taskId:t.a.taskId,kind:'confirmed-claims',coordinatorConfirmed:true,observedAt:at,evidenceSha256:proof};x=advanceA(t,x);assert.equal(x.state.phase,'claims-confirmed');delete t.oa.resolution;blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');
 x=advanceA(t,x);assert.equal(x.action.kind,'send');const sendId=x.action.actionId;blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');x=advanceA(t,x);assert.equal(x.action.sideEffect,false);assert.equal(x.action.kind,'inspect-send-status');
 const late=new Date(now+121000).toISOString();t.oa.observedAt=late;x=ok(run(t,t.p,t.a,t.oa,x.stateSha256,late));assert.equal(x.state.reason,'send-timeout-unknown');assert.equal(x.action.sideEffect,false);blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');
 t.oa.resolution={taskId:t.a.taskId,kind:'confirmed-send',coordinatorConfirmed:true,observedAt:late,evidenceSha256:proof,receipt:{taskId:t.a.taskId,actionId:sendId,status:'confirmed',observedAt:late,receiptSha256:proof,evidenceSha256:proof}};x=ok(run(t,t.p,t.a,t.oa,x.stateSha256,late));assert.equal(x.state.phase,'done');assert.equal(x.action.sideEffect,false);assert.ok(inspectCLI(t,true).journals[0].sealed);
 // A terminal receipt opens the global guard, but B's stale global blobs are still invalid.
 t.ob.roster={...claimedRefs.roster,rows:t.b.expected.roster};t.ob.handoff={...claimedRefs.handoff,rows:t.b.expected.handoff};const stale=run(t,t.p,t.b,t.ob);assert.equal(stale.status,2);assert.match(stale.err,/replan/);assert.equal(inspectCLI(t,true).journals.length,1);
 t.f.rows=t.f.rows.map(r=>r.proposed_lane==='H1'?t.a.next.roster.find(x=>x.version_key===r.version_key):r);for(const r of t.a.next.handoff)t.f.handoff.set(r.version_key,r);const fresh=makePlan(t.f,claimedRefs,true),b=getJob(fresh,'H2');assert.equal(b.taskId,t.b.taskId);const z=ok(run(t,fresh,b,obs(b)));assert.equal(z.state.phase,'prepared');assert.equal(inspectCLI(t,false).journals.length,2);
 }finally{cleanup(t)}});

test('verified-aborted nonblocking only with independently recorded abort evidence; original rows unchanged',()=>{const t=setup();try{let x=prepareA(t);x=advanceA(t,x);t.oa.receipt={taskId:t.a.taskId,actionId:x.action.actionId,status:'failed',side:'roster',observedAt:at,evidenceSha256:proof};x=advanceA(t,x);assert.equal(x.state.phase,'needs-reconciliation');delete t.oa.receipt;t.oa.resolution={kind:'verified-aborted',taskId:t.a.taskId,coordinatorConfirmed:true,evidenceSha256:proof,observedAt:at};x=advanceA(t,x);assert.equal(x.state.phase,'aborted');assert.equal(x.state.abortReceipt.evidenceSha256,proof);inspectCLI(t,true);assert.equal(ok(run(t,t.p,t.b,t.ob)).state.phase,'prepared');}finally{cleanup(t)}});

test('legacy/missing seal blocks new scope; exact independently trusted existing journal hash may recover it, never wrong digest',()=>{const t=setup();try{let x=prepareA(t);unlinkSync(join(t.journalDir,x.journalFile+'.guard.json'));blocked(run(t,t.p,t.b,t.ob),'unverified-journal-seal');blocked(run(t,t.p,t.a,t.oa,'b'.repeat(64)),'unverified-journal-seal');x=advanceA(t,x);assert.equal(x.action.kind,'cas-roster');assert.ok(inspectCLI(t,false).journals[0].sealed);}finally{cleanup(t)}});

test('corrupt, unknown and unverified terminal state, orphan marker, local/global lock and unknown files all fail closed',()=>{for(const kind of ['corrupt','unknown','terminal','orphan','lock','global-lock','unknown-file','temp','wrong-directory']){const t=setup();try{let x=prepareA(t),file=join(t.journalDir,x.journalFile);if(kind==='corrupt')writeFileSync(file,'{');if(kind==='unknown'){let s=JSON.parse(readFileSync(file));s.phase='unknown';writeFileSync(file,JSON.stringify(s));}if(kind==='terminal'){let s=JSON.parse(readFileSync(file));s.phase='aborted';s.pending=null;s.history.push({event:'coordinator-confirmed-abort',at,sequence:s.history.length+1});writeFileSync(file,JSON.stringify(s));}if(kind==='orphan')unlinkSync(file);if(kind==='lock')mkdirSync(file+'.lock');if(kind==='global-lock')mkdirSync(join(t.journalDir,'.dispatch-global.lock'));if(kind==='unknown-file')writeFileSync(join(t.journalDir,'stray.json'),'{}');if(kind==='temp')writeFileSync(file+'.tmp-deadbeef','partial');if(kind==='wrong-directory'){rmSync(t.journalDir,{recursive:true});writeFileSync(t.journalDir,'not directory');assert.equal(inspectJournalDirectory(t.journalDir).readyForNewScope,false);continue;}
 const reasons={corrupt:'unreadable-or-corrupt-journal',unknown:'unknown-phase',terminal:'unverified-abort-receipt',orphan:'orphan-marker',lock:'journal-lock','global-lock':'global-lock','unknown-file':'unknown-directory-entry',temp:'interrupted-write'};blocked(run(t,t.p,t.b,t.ob),reasons[kind]);inspectCLI(t,false);
 }finally{cleanup(t)}}});

test('two concurrent CLI processes cannot both create journals from a clear directory',async()=>{const t=setup();try{const start=(j,o)=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,args(t,t.p,j,o));let out='',err='';p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);p.on('error',reject);p.on('close',status=>resolve({status,out,err}));});const results=await Promise.all([start(t.a,t.oa),start(t.b,t.ob)]);assert.deepEqual(results.map(x=>x.status).sort(),[0,2]);const p=inspectCLI(t,false);assert.equal(p.journals.length,1);assert.equal(readdirSync(t.journalDir).filter(n=>n.endsWith('.dispatch-journal.json')).length,1);}finally{cleanup(t)}});
test('old terminal without seal remains blocked until exact trusted recovery, never treats missing abort proof as verified',()=>{const t=setup();try{let x=prepareA(t);x=advanceA(t,x);t.oa.receipt={taskId:t.a.taskId,actionId:x.action.actionId,status:'failed',side:'roster',observedAt:at,evidenceSha256:proof};x=advanceA(t,x);delete t.oa.receipt;t.oa.resolution={kind:'verified-aborted',taskId:t.a.taskId,coordinatorConfirmed:true,evidenceSha256:proof,observedAt:at};x=advanceA(t,x);assert.equal(x.state.phase,'aborted');unlinkSync(join(t.journalDir,x.journalFile+'.guard.json'));blocked(run(t,t.p,t.b,t.ob),'unverified-journal-seal');let y=advanceA(t,x);assert.equal(y.state.phase,'aborted');assert.equal(y.action.sideEffect,false);inspectCLI(t,true);const path=join(t.journalDir,x.journalFile);let invalid=JSON.parse(readFileSync(path));delete invalid.abortReceipt;writeFileSync(path,JSON.stringify(invalid));blocked(run(t,t.p,t.b,t.ob),'unverified-abort-receipt');}finally{cleanup(t)}});

test('private snapshot across rollback: both files preserved, fresh directory blocks B and exact A can inspect pending action',async()=>{
 const {capture,verify,restore}=await import('./snapshot.mjs');const t=setup();try{
 let x=prepareA(t);x=oneCAS(t,x);x=advanceA(t,x);assert.equal(x.action.kind,'cas-handoff');
 const snap=capture(t.journalDir);assert.equal(snap.files,2);assert.equal(verify(snap.bytes,snap.sha256).size,2);
 const original=t.journalDir;t.journalDir=join(t.temp,'recovered');const r=restore(t.journalDir,snap.bytes,snap.sha256);assert.equal(r.readyForNewScope,false);assert.ok(r.journals[0].sealed);
 for(const n of readdirSync(original))assert.deepEqual(readFileSync(join(original,n)),readFileSync(join(t.journalDir,n)));
 blocked(run(t,t.p,t.b,t.ob),'unresolved-journal');const y=advanceA(t,x);assert.equal(y.action.sideEffect,false);assert.equal(y.action.kind,'observe-cas-receipt');
 assert.throws(()=>restore(t.journalDir,snap.bytes,snap.sha256),/EEXIST/);
 }finally{cleanup(t)}
});
test('snapshot rejects corruption, missing files, unknown paths, stale or missing trusted digest; capture refuses damaged directory',async()=>{
 const {capture,verify,restore}=await import('./snapshot.mjs');const t=setup();try{
 const x=prepareA(t),snap=capture(t.journalDir),p=JSON.parse(snap.bytes);
 const reject=doc=>{const b=Buffer.from(JSON.stringify(doc));assert.throws(()=>verify(b,sha(b)));};
 reject({...p,files:p.files.slice(0,1)});reject({...p,files:[p.files[0],p.files[0]]});reject({...p,files:[...p.files,{...p.files[0],name:'../escape'}]});
 reject({...p,files:p.files.map((f,i)=>i?f:{...f,base64:f.base64+'x'})});
 assert.throws(()=>verify(snap.bytes,'b'.repeat(64)),/digest/);assert.throws(()=>verify(snap.bytes),/digest/);
 const y=advanceA(t,x);const newer=capture(t.journalDir);assert.notEqual(newer.sha256,snap.sha256);assert.throws(()=>restore(join(t.temp,'stale'),snap.bytes,newer.sha256),/digest/);
 unlinkSync(join(t.journalDir,y.journalFile+'.guard.json'));assert.throws(()=>capture(t.journalDir),/damage/);blocked(run(t,t.p,t.b,t.ob),'unverified-journal-seal');
 }finally{cleanup(t)}
});
