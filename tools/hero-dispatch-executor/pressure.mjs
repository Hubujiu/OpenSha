// Real fixed public inputs, entirely in-memory simulated CAS and mock send acknowledgements.
// No real calls, Git writes, or private session identifiers. Control-path timing only.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {performance} from 'node:perf_hooks';
import {plan} from '../hero-dispatch/index.mjs';
import {select,prepare,advance} from './index.mjs';
import {prepareCsvPatch,gitBlob} from './csv.mjs';
const dir=dirname(fileURLToPath(import.meta.url)),root=resolve(dir,'../..');
const fixture=resolve(root,'tools/hero-dispatch/occupancy-20261227-2311.json');
const cfg=JSON.parse(readFileSync(fixture));
const sha=b=>createHash('sha256').update(b).digest('hex'),sha1=b=>createHash('sha1').update(b).digest('hex');
const git=(...a)=>execFileSync('git',['-C',root,...a],{maxBuffer:12*1024*1024});
const lanes=['H1','H2','H3'],clock=Date.parse(cfg.capturedAt),at=new Date(clock).toISOString(),expiry=new Date(clock+60000).toISOString();
const proof=sha('offline pressure simulation; not real evidence');
const {values:args}=parseArgs({options:{'gate-root':{type:'string'},groups:{type:'string'}}});
const gateRoot=args['gate-root']??process.env.OPENSHA_DISPATCH_GATE_ROOT??resolve(root,'.nsh/dispatch-gate');
const capacities=(args.groups??'6,9').split(',').map(Number);assert.ok(capacities.length&&capacities.every(x=>Number.isInteger(x)&&x>=1&&x<=20));
const get=(ref,path)=>git('show',ref+':'+path),getJson=(ref,path)=>JSON.parse(get(ref,path));
const pArgs=[resolve(root,'tools/hero-dispatch/index.mjs'),'--root',root,'--coord-ref',cfg.refs.roster,'--handoff-ref',cfg.refs.handoff,'--gate-ref',cfg.refs.gate,'--gate-root',gateRoot,'--occupancy',fixture,'--replay-snapshot'];
const raw=execFileSync(process.execPath,pArgs,{maxBuffer:12*1024*1024});const original=JSON.parse(raw);
assert.equal(original.counts.candidates,47);assert.equal(original.counts.dispatchable,0);
const sourcePrefix='tools/hero-qualification/snapshots/20261227-2130/';
const official=getJson(cfg.refs.gate,sourcePrefix+'index.json'),qualification=new Map();
for(const q of [...official.reviewed,...official.queueFiles.flatMap(p=>getJson(cfg.refs.gate,sourcePrefix+p))]){if(qualification.has(q.versionKey))assert.deepEqual(q,qualification.get(q.versionKey));qualification.set(q.versionKey,q);}
const productionPaths=getJson(cfg.refs.gate,sourcePrefix+'manifest.json').productionPaths,matrix=getJson(cfg.refs.gate,'tools/hero-matrix/snapshots/20261227-2035/integration-candidates.json');
const queues=original.refs.queues.map(x=>({path:x.path,data:getJson(x.ref,x.path)}));
const parserFiles={roster:'tools/hero-acceptance/index.mjs',handoff:'tools/hero-matrix/index.mjs'};
for(const p of Object.values(parserFiles))assert.ok(readFileSync(resolve(gateRoot,p)).equals(get(cfg.refs.gate,p)));
const parse={roster:(await import(pathToFileURL(resolve(gateRoot,parserFiles.roster)).href)).parseRoster,handoff:(await import(pathToFileURL(resolve(gateRoot,parserFiles.handoff)).href)).handoffRows};
const initialFiles={roster:get(cfg.refs.roster,original.refs.roster.path),handoff:get(cfg.refs.handoff,original.refs.handoff.path)};
const baseline=Object.fromEntries(['H1','H2','H3','H4'].map(l=>{const g=original.candidates.filter(x=>x.lane===l);return [l,{groups:g.length,versions:g.reduce((n,x)=>n+x.versions.length,0)}]}));
assert.deepEqual(baseline,{H1:{groups:18,versions:29},H2:{groups:10,versions:20},H3:{groups:16,versions:24},H4:{groups:3,versions:4}});
const asRows=x=>x instanceof Map?[...x.values()]:x;
function context(){return {files:{...initialFiles},refs:structuredClone(original.refs),occupancy:structuredClone(cfg),rows:parse.roster(initialFiles.roster.toString('utf8')),handoff:parse.handoff(initialFiles.handoff.toString('utf8')),taskIds:new Set(),completedUnits:new Set(),mockCAS:0,mockSends:0};}
function nextBatch(rows,lane){const n=Math.max(1,...rows.filter(r=>r.proposed_lane===lane).map(r=>Number(r.claim_state.match(/^claimed-batch-(\d+)/)?.[1]??1)))+1;return 'claimed-batch-'+String(n).padStart(2,'0');}
function freshPlan(c,limits){const o=structuredClone(c.occupancy);assert.equal(o.admission,'blocked');o.refs={roster:c.refs.roster.ref,handoff:c.refs.handoff.ref,gate:c.refs.gate.ref};for(const l of lanes){o.lanes[l].maxGroups=limits[l];o.lanes[l].maxVersions=2*limits[l];o.lanes[l].claimState=nextBatch(c.rows,l);}const p=plan({rows:c.rows,handoff:c.handoff,queues,qualification:[...qualification.values()],productionPaths,matrix,occupancy:o,refs:c.refs,simulate:true});assert.equal(p.counts.dispatchable,0);assert.ok(p.selected.every(g=>!g.dispatchable&&g.admission==='simulated-available'&&g.lane!=='H4'));assert.ok(!p.candidates.some(g=>c.completedUnits.has(g.unitKey)));return p;}
const asJob=(p,g)=>{const b=Buffer.from(JSON.stringify(p));return select(b,sha(b),g.claimId);};
function currentSide(c,job,side){const rs=side==='roster'?c.rows:[...c.handoff.values()];return {ref:c.refs[side].ref,blob:c.refs[side].blob,rows:rs.filter(r=>r.unit_key===job.unitKey)};}
function observe(c,job){return {schema:'opensha.dispatch-observation/1',kind:'offline-simulation',taskId:job.taskId,observedAt:at,roster:currentSide(c,job,'roster'),handoff:currentSide(c,job,'handoff'),admission:{status:'available',normal:true,observedAt:at,expiresAt:expiry,evidenceSha256:proof},sendCapability:{lane:job.lane,owner:job.owner,exact:true,canSend:true,observedAt:at,expiresAt:expiry,evidenceSha256:proof},releaseAuthorization:{taskId:job.taskId,claimId:job.claimId,owner:job.owner,lane:job.lane,coordinatorApproved:true,wholePage:true,versionKeys:job.versions.map(v=>v.versionKey),expectedRosterBlob:job.sides.roster.blob,expectedHandoffBlob:job.sides.handoff.blob,observedAt:at,expiresAt:expiry,evidenceSha256:proof},occupancy:{unitKey:job.unitKey,taskId:job.taskId,exclusive:true,observedAt:at,evidenceSha256:proof},sourceChecks:job.versions.filter(v=>v.mode==='identity').map(v=>({versionKey:v.versionKey,revision:v.revision,source:v.source,mode:'identity',status:'confirmed-exact',observedAt:at,evidenceSha256:proof}))};}
function mockCas(c,job,o,action){const side=action.side,old=c.refs[side],before=asRows(parse[side](c.files[side].toString('utf8'))),patch=prepareCsvPatch(c.files[side],action,parse[side]),after=Buffer.from(patch.content);assert.equal(patch.beforeBlob,old.blob);assert.equal(patch.afterBlob,gitBlob(after));assert.equal(patch.remoteWritePerformed,false);
 const oldLines=c.files[side].toString('utf8').split(/\r?\n/),newLines=patch.content.split(/\r?\n/);assert.equal(oldLines.length,newLines.length);for(let i=0;i<before.length;i++)if(before[i].unit_key!==job.unitKey)assert.equal(oldLines[i+1],newLines[i+1]);
 c.files[side]=after;c.mockCAS++;c.refs[side]={...old,ref:sha1('SIMULATION:'+old.ref+':'+patch.afterBlob+':'+c.mockCAS),blob:patch.afterBlob,sha256:sha(after)};
 if(side==='roster')c.rows=parse.roster(patch.content);else c.handoff=parse.handoff(patch.content);
 o[side]=currentSide(c,job,side);o.receipt={taskId:job.taskId,actionId:action.actionId,side,status:'confirmed',beforeRef:old.ref,beforeBlob:old.blob,afterRef:c.refs[side].ref,afterBlob:c.refs[side].blob,evidenceSha256:proof,observedAt:at};
}
const advanceNow=(job,s,o)=>advance(job,s,o,{now:clock});
function serialGuard(state){assert.ok(state.phase==='done'||state.phase==='aborted','unresolved journal blocks next group');}
function firstWrite(c,job,o){assert.throws(()=>prepare(job,o,{mode:'coordination',now:clock}),/regenerate/);let x=prepare(job,o,{mode:'simulation',now:clock});x=advanceNow(job,x.state,o);assert.equal(x.action.kind,'cas-roster');mockCas(c,job,o,x.action);x=advanceNow(job,x.state,o);assert.equal(x.state.phase,'roster-confirmed');delete o.receipt;return x.state;}
function bothWrites(c,job,o,s=firstWrite(c,job,o)){let x=advanceNow(job,s,o);assert.equal(x.action.kind,'cas-handoff');mockCas(c,job,o,x.action);x=advanceNow(job,x.state,o);assert.equal(x.state.phase,'claims-confirmed');delete o.receipt;return x.state;}
function simulatedGroup(c,p,g,verifyStale){const job=asJob(p,g),o=observe(c,job);assert.ok(!c.taskIds.has(job.taskId));const co=bothWrites(c,job,o);if(verifyStale)verifyStale();let x=advanceNow(job,co,o);assert.equal(x.action.kind,'send');c.mockSends++;o.receipt={taskId:job.taskId,actionId:x.action.actionId,status:'confirmed',receiptSha256:proof,evidenceSha256:proof,observedAt:at};x=advanceNow(job,x.state,o);assert.equal(x.state.phase,'done');serialGuard(x.state);assert.equal(advanceNow(job,x.state,{}).action.sideEffect,false);
 c.taskIds.add(job.taskId);c.completedUnits.add(job.unitKey);c.occupancy.jobs.push({id:'mock-receipt-'+job.taskId,lane:job.lane,state:'completed',canSend:false,unitKeys:[job.unitKey],refs:[],note:'simulation only: mock send receipt; no development or acceptance completion'});
 for(const v of job.versions){const a=c.rows.find(r=>r.version_key===v.versionKey),h=c.handoff.get(v.versionKey);assert.equal(a.claim_state,h.claim_state);assert.equal(a.claim_state==='claimed-deferred-mode',v.mode==='deferred');}
 return {unitKey:job.unitKey,lane:job.lane,taskId:job.taskId,versionKeys:job.versions.map(v=>v.versionKey),deferredVersionKeys:job.versions.filter(v=>v.mode==='deferred').map(v=>v.versionKey)};
}
function wave(c,capacity){const t=performance.now(),limits=Object.fromEntries(lanes.map(l=>[l,capacity])),summary=Object.fromEntries(lanes.map(l=>[l,{requestedGroups:capacity,selectedGroups:0,versions:0,deferredVersions:0,unfilledGroups:capacity}])),beforeCAS=c.mockCAS,beforeSend=c.mockSends;
 const first=freshPlan(c,limits),planned=first.selected.map(g=>g.unitKey),jobs=[];let staleRejected=false,replans=0;
 while(true){const p=freshPlan(c,limits);replans++;if(!p.selected.length)break;const g=p.selected[0];assert.ok(limits[g.lane]>0);const stale=p.selected[1]?asJob(p,p.selected[1]):null;
 const completed=simulatedGroup(c,p,g,!staleRejected&&stale?()=>{assert.throws(()=>prepare(stale,observe(c,stale),{mode:'simulation',now:clock}),/replan/);staleRejected=true;}:null);
 jobs.push(completed);limits[g.lane]--;const s=summary[g.lane];s.selectedGroups++;s.versions+=completed.versionKeys.length;s.deferredVersions+=completed.deferredVersionKeys.length;s.unfilledGroups--;
 }
 assert.deepEqual(jobs.map(x=>x.unitKey).sort(),planned.sort());assert.equal(c.mockCAS-beforeCAS,2*jobs.length);assert.equal(c.mockSends-beforeSend,jobs.length);
 return {requestedGroupsPerLane:capacity,lanes:summary,groups:jobs.length,versions:jobs.reduce((n,x)=>n+x.versionKeys.length,0),deferredVersions:jobs.reduce((n,x)=>n+x.deferredVersionKeys.length,0),freshPlans:replans,staleNeighborProposalRejected:staleRejected,mockCAS:c.mockCAS-beforeCAS,mockSendReceipts:c.mockSends-beforeSend,selection:jobs,elapsedMs:Math.round(performance.now()-t)};
}
function faults(){const cap={H1:6,H2:6,H3:6},a=context(),p=freshPlan(a,cap),job=asJob(p,p.selected[0]),o=observe(a,job);let s=firstWrite(a,job,o),x=advanceNow(job,s,o);assert.equal(x.action.kind,'cas-handoff');o.receipt={taskId:job.taskId,actionId:x.action.actionId,side:'handoff',status:'failed',evidenceSha256:proof,observedAt:at};x=advanceNow(job,x.state,o);assert.equal(x.state.phase,'needs-reconciliation');assert.ok(x.action.repair.conditionalRepair.requiresCoordinatorApproval);delete o.receipt;assert.equal(advanceNow(job,x.state,o).action.sideEffect,false);assert.equal(a.mockSends,0);assert.throws(()=>serialGuard(x.state),/unresolved journal/);const partialReplan=freshPlan(a,cap);assert.ok(partialReplan.rejected.find(g=>g.unitKey===job.unitKey).reasons.includes('already-claimed-or-protected'));const firstFault={phase:x.state.phase,reason:x.state.reason,completedMockWrites:a.mockCAS,mockSends:a.mockSends,priorUnitExcludedFromReplan:true,otherGroupsStillProspective:partialReplan.selected.length,globalCoordinatorMustStop:true};
 const b=context(),q=freshPlan(b,cap),j=asJob(q,q.selected[0]),z=observe(b,j);s=bothWrites(b,j,z);x=advanceNow(j,s,z);assert.equal(x.action.kind,'send');const action=x.action;assert.equal(advanceNow(j,x.state,z).action.sideEffect,false);const later=clock+121000;z.observedAt=new Date(later).toISOString();x=advance(j,x.state,z,{now:later});assert.equal(x.state.phase,'needs-reconciliation');assert.equal(advance(j,x.state,z,{now:later}).action.sideEffect,false);assert.throws(()=>serialGuard(x.state),/unresolved journal/);assert.ok(!freshPlan(b,cap).candidates.some(g=>g.unitKey===j.unitKey));const secondFault={phase:x.state.phase,reason:x.state.reason,issuedMockSendProposals:1,confirmedSendReceipts:0,retryProposals:0,priorUnitExcludedFromReplan:true,actionId:action.actionId,globalCoordinatorMustStop:true};
 const c=context(),p0=freshPlan(c,cap),g=p0.selected.find(x=>x.lane==='H1');c.occupancy.jobs.push({id:'simulated-not-yet-finished',lane:'H1',state:'running',canSend:false,refs:[],unitKeys:[g.unitKey]});const blocked=freshPlan(c,cap);assert.ok(!blocked.selected.some(g=>g.lane==='H1'));return {secondCAS: firstFault,sendUnknown:secondFault,activeLaneBarrier:{lane:'H1',newProposals:0,existingWorkPreserved:true}};
}
const statusBefore=git('status','--porcelain=v1'),inputDigest={roster:sha(initialFiles.roster),handoff:sha(initialFiles.handoff)},scenarios=[];
for(const capacity of capacities){const c=context(),first=wave(c,capacity),second=wave(c,capacity);assert.equal(c.taskIds.size,c.mockSends);assert.equal(c.completedUnits.size,c.mockSends);assert.equal(c.mockCAS,2*c.mockSends);assert.ok(c.occupancy.jobs.some(j=>j.lane==='H4'&&j.state==='running'));scenarios.push({capacity,first,second,totalMockCAS:c.mockCAS,totalMockSends:c.mockSends,remainingCandidates:freshPlan(c,Object.fromEntries(lanes.map(l=>[l,capacity]))).candidates.map(g=>({unitKey:g.unitKey,lane:g.lane}))});}
const faultResults=faults();assert.ok(statusBefore.equals(git('status','--porcelain=v1')));assert.equal(inputDigest.roster,sha(initialFiles.roster));assert.equal(inputDigest.handoff,sha(initialFiles.handoff));
console.log(JSON.stringify({schema:'opensha.dispatch-pressure/1',kind:'offline-simulation-only',sourceRefs:{roster:cfg.refs.roster,handoff:cfg.refs.handoff,gate:cfg.refs.gate,planner:'a75f45a15aa17ef1f2d25caf551b1ffe9936a247',executor:'3cd994ee6aa68b71f190896e4f2c79fef9715b99'},sourceSha256:inputDigest,baseline,initialLaneProfiles:Object.fromEntries(capacities.map(cap=>[cap,Object.fromEntries(lanes.map(l=>[l,{...cfg.lanes[l],maxGroups:cap,maxVersions:2*cap}]))])),actualAdmission:cfg.admission,actualWrites:0,actualSends:0,formalAcceptance:0,scenarioNote:'Mock send receipts immediately complete control-path simulation, not development. Real running lane blocks new groups; one coordinator must stop the serial claim loop at any unresolved journal. Timings exclude actual cloud admission, external writes, Agent work and media.',scenarios,faults:faultResults},null,2));
