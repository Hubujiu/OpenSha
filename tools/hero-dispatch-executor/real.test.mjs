import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {select,prepare,advance,simulateOnce} from './index.mjs';
import {prepareCsvPatch,gitBlob} from './csv.mjs';
const dir=dirname(fileURLToPath(import.meta.url)),root=resolve(dir,'../..');
const occupancy=resolve(root,'tools/hero-dispatch/occupancy-20261227-2311.json'),cfg=JSON.parse(readFileSync(occupancy));
const gateRoot=process.env.OPENSHA_DISPATCH_GATE_ROOT??resolve(root,'.nsh/dispatch-gate');
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',['-C',root,...a],{maxBuffer:12*1024*1024});
const now=Date.parse('2026-12-27T23:11:00+08:00'),at=new Date(now).toISOString(),expiry=new Date(now+60000).toISOString(),proof='7'.repeat(64);
function getPlan(simulate=false){return execFileSync(process.execPath,[resolve(root,'tools/hero-dispatch/index.mjs'),'--root',root,'--coord-ref',cfg.refs.roster,'--handoff-ref',cfg.refs.handoff,'--gate-ref',cfg.refs.gate,'--gate-root',gateRoot,'--occupancy',occupancy,'--replay-snapshot',...(simulate?['--simulate']:[])],{maxBuffer:12*1024*1024});}
function observation(job){return {schema:'opensha.dispatch-observation/1',kind:'offline-simulation',taskId:job.taskId,observedAt:at,roster:{...job.sides.roster,rows:job.expected.roster},handoff:{...job.sides.handoff,rows:job.expected.handoff},admission:{status:'available',normal:true,observedAt:at,expiresAt:expiry,evidenceSha256:proof},sendCapability:{lane:job.lane,owner:job.owner,exact:true,canSend:true,observedAt:at,expiresAt:expiry,evidenceSha256:proof},releaseAuthorization:{taskId:job.taskId,claimId:job.claimId,owner:job.owner,lane:job.lane,coordinatorApproved:true,wholePage:true,versionKeys:job.versions.map(v=>v.versionKey),expectedRosterBlob:job.sides.roster.blob,expectedHandoffBlob:job.sides.handoff.blob,observedAt:at,expiresAt:expiry,evidenceSha256:proof},occupancy:{unitKey:job.unitKey,taskId:job.taskId,exclusive:true,observedAt:at,evidenceSha256:proof},sourceChecks:job.versions.filter(v=>v.mode==='identity').map(v=>({versionKey:v.versionKey,source:v.source,revision:v.revision,mode:'identity',status:'confirmed-exact',observedAt:at,evidenceSha256:proof}))};}
const fakeRefs={roster:'1'.repeat(40),handoff:'2'.repeat(40)};
const parsers=async()=>{const a='tools/hero-acceptance/index.mjs',m='tools/hero-matrix/index.mjs';for(const p of [a,m])assert.ok(readFileSync(resolve(gateRoot,p)).equals(git('show',cfg.refs.gate+':'+p)));return {roster:(await import(pathToFileURL(resolve(gateRoot,a)).href)).parseRoster,handoff:(await import(pathToFileURL(resolve(gateRoot,m)).href)).handoffRows};};

test('actual nine page proposals: blocked actual coordination, simulation patches both full CSVs offline and exactly one mock send per scope',async()=>{
  const before=git('status','--porcelain=v1'),raw=getPlan(),plan=JSON.parse(raw);assert.equal(plan.counts.selected,9);const parse=await parsers(),seen=new Set();
  for(const claim of plan.selected){const job=select(raw,sha(raw),claim.claimId);assert.ok(!seen.has(job.taskId));seen.add(job.taskId);const o=observation(job);
    assert.throws(()=>prepare(job,o,{mode:'coordination',now}),/regenerate/);
    const files={roster:git('show',job.sides.roster.ref+':docs/tasks/hero-bundles/roster.csv'),handoff:git('show',job.sides.handoff.ref+':docs/tasks/hero-portraits/handoff/pending-656.csv')};
    let saved=null,mockSends=0,patches=0;
    const adapter={kind:'offline-simulation',load:async()=>saved,observe:async()=>o,persist:async(id,prior,state,sha256)=>{assert.equal(prior,saved?.sha256??'absent');saved={state,sha256}},simulateEffect:async(action,digest)=>{assert.equal(digest,saved.sha256);assert.equal(action.simulationOnly,true);
      if(action.kind==='send'){mockSends++;o.receipt={taskId:job.taskId,actionId:action.actionId,status:'confirmed',receiptSha256:proof,evidenceSha256:proof,observedAt:at};return;}
      const side=action.side,original=files[side],before=o[side],patch=prepareCsvPatch(original,action,parse[side]);patches++;
      assert.equal(patch.beforeBlob,before.blob);assert.equal(patch.remoteWritePerformed,false);assert.deepEqual(patch.changedVersionKeys,action.atomicVersionKeys);
      const rs=parse[side](original.toString('utf8')),next=parse[side](patch.content),oldRows=rs instanceof Map?[...rs.values()]:rs,newRows=next instanceof Map?[...next.values()]:next;
      const oldLines=original.toString('utf8').split(/\r?\n/),newLines=patch.content.split(/\r?\n/);assert.equal(oldLines.length,newLines.length);
      for(let i=0;i<oldRows.length;i++)if(oldRows[i].unit_key!==job.unitKey){assert.deepEqual(oldRows[i],newRows[i]);assert.equal(oldLines[i+1],newLines[i+1]);}
      files[side]=Buffer.from(patch.content);o[side]={ref:fakeRefs[side],blob:patch.afterBlob,rows:newRows.filter(r=>r.unit_key===job.unitKey)};
      o.receipt={taskId:job.taskId,actionId:action.actionId,side,status:'confirmed',beforeRef:before.ref,beforeBlob:before.blob,afterRef:o[side].ref,afterBlob:o[side].blob,evidenceSha256:proof,observedAt:at};
    }};
    for(let i=0;i<10;i++)await simulateOnce(job,adapter,{now});assert.equal(saved.state.phase,'done');assert.equal(patches,2);assert.equal(mockSends,1);
  }
  assert.equal(seen.size,9);assert.ok(before.equals(git('status','--porcelain=v1')));console.log('9 distinct task scopes; 18 pure CSV patches, 9 mock sends; no external effects');
});

test('actual BOM handoff pure patch rejects stale blob, unknown column and partial-page change',async()=>{
  const raw=getPlan(),p=JSON.parse(raw),job=select(raw,sha(raw),p.selected.find(c=>c.versions.length===2).claimId),o=observation(job),parse=await parsers();
  let x=advance(job,prepare(job,o,{mode:'simulation',now}).state,o,{now});const r=git('show',job.sides.roster.ref+':docs/tasks/hero-bundles/roster.csv'),rp=prepareCsvPatch(r,x.action,parse.roster);o.roster={ref:fakeRefs.roster,blob:rp.afterBlob,rows:job.next.roster};o.receipt={taskId:job.taskId,actionId:x.action.actionId,side:'roster',status:'confirmed',beforeRef:job.sides.roster.ref,beforeBlob:job.sides.roster.blob,afterRef:o.roster.ref,afterBlob:o.roster.blob,evidenceSha256:proof,observedAt:at};x=advance(job,x.state,o,{now});delete o.receipt;x=advance(job,x.state,o,{now});
  const h=git('show',job.sides.handoff.ref+':docs/tasks/hero-portraits/handoff/pending-656.csv');assert.equal(h.toString('utf8').charCodeAt(0),0xfeff);const hp=prepareCsvPatch(h,x.action,parse.handoff);assert.equal(hp.content.charCodeAt(0),0xfeff);assert.equal(hp.beforeBlob,gitBlob(h));assert.throws(()=>prepareCsvPatch(Buffer.concat([h,Buffer.from('\n')]),x.action,parse.handoff),/blob changed/);const q=structuredClone(x.action);q.nextRows[0].hero='tampered';assert.throws(()=>prepareCsvPatch(h,q,parse.handoff),/unexpected CSV field/);const partial=structuredClone(x.action);partial.expectedRows.pop();partial.nextRows.pop();partial.atomicVersionKeys.pop();assert.throws(()=>prepareCsvPatch(h,partial,parse.handoff),/different full scope/);
});

test('actual blocked/simulated planner JSON CLI journal runs locally and cannot start coordination',()=>{const raw=getPlan(true),p=JSON.parse(raw),job=select(raw,sha(raw),p.selected[0].claimId),o=observation(job);const temp=mkdtempSync(join(tmpdir(),'opensha-executor-real-'));try{const planPath=join(temp,'plan.json'),obsPath=join(temp,'observation.json');writeFileSync(planPath,raw);writeFileSync(obsPath,JSON.stringify(o));const common=[resolve(dir,'index.mjs'),'--plan',planPath,'--plan-sha256',sha(raw),'--claim',job.claimId,'--observation',obsPath,'--journal-dir',join(temp,'journal')];const run=(...args)=>JSON.parse(execFileSync(process.execPath,[...common,...args]));const a=run('--mode','simulation','--now',at,'--expected-state-sha256','absent');assert.equal(a.action.kind,'prepared');const b=run('--mode','simulation','--now',at,'--expected-state-sha256',a.stateSha256);assert.equal(b.action.kind,'cas-roster');assert.equal(b.action.simulationOnly,true);assert.equal(b.action.externalExecutionAllowed,false);const c=run('--mode','simulation','--now',at,'--expected-state-sha256',b.stateSha256);assert.equal(c.action.kind,'observe-cas-receipt');assert.equal(c.action.sideEffect,false);assert.throws(()=>execFileSync(process.execPath,[...common,'--mode','coordination','--expected-state-sha256','absent'],{stdio:'pipe'}));}finally{rmSync(temp,{recursive:true,force:true});}});
