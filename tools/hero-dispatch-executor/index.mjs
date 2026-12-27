// Offline coordination journal. No network, Git mutation, or task-provider integration.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync,rmdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {acquireGlobalGuard,sealJournal} from './guard.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const full=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const text=x=>typeof x==='string'&&x.length>0;
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const unique=a=>new Set(a).size===a.length;
const sort=x=>Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;
const canonical=x=>JSON.stringify(sort(x));
const equal=(a,b)=>canonical(a)===canonical(b);
const copy=x=>JSON.parse(JSON.stringify(x));
const ttl=120000;
const iso=n=>new Date(n).toISOString();
const fresh=(at,now)=>Number.isFinite(Date.parse(at))&&Date.parse(at)<=now&&now-Date.parse(at)<=ttl;
const noEffect=(kind,extra={})=>({kind,sideEffect:false,proposalOnly:true,externalActionPerformed:false,...extra});
const sideEffect=(kind,extra={})=>({kind,sideEffect:true,proposalOnly:true,externalActionPerformed:false,...extra});
const rowsSorted=rs=>rs.slice().sort((a,b)=>a.version_key<b.version_key?-1:a.version_key>b.version_key?1:0);
const stateBytes=s=>Buffer.from(JSON.stringify(s,null,2)+'\n');
export const stateDigest=s=>sha(stateBytes(s));

// Validate exactly the planner data, with a trusted external digest supplied by the coordinator.
// taskId deliberately omits changing Git refs, lane and batch: the same complete version scope
// cannot be issued again merely because a fresh planning snapshot or ownership change occurs.
export function select(planBytes,expectedPlanSha256,claimId){
  check(hash(expectedPlanSha256)&&sha(planBytes)===expectedPlanSha256,'plan digest mismatch');
  const p=JSON.parse(planBytes.toString('utf8'));
  check(p.schema==='opensha.dispatch-plan/1'&&p.kind==='proposed-only-no-writes-no-sends'&&p.occupancy?.actualSendAllowed===false&&Array.isArray(p.selected),'not a planner proposal');
  const matches=p.selected.filter(x=>x.claimId===claimId);check(matches.length===1,'unknown/duplicate claim ID');
  const c=matches[0];check(/^msgs-[1-9]\d*$/.test(c.unitKey)&&/^H[1-4]$/.test(c.lane)&&/^[A-Za-z0-9_-]+$/.test(c.owner)&&c.action==='propose-atomic-release-and-claim'&&c.dispatchable===false&&c.formalAcceptance===false,'invalid claim identity');
  const sides={roster:p.refs?.roster,handoff:p.refs?.handoff};
  for(const [k,s] of Object.entries(sides))check(full(s?.ref)&&full(s?.blob),'invalid pinned '+k+' ref/blob');
  check(c.atomic?.state==='proposal-only'&&c.atomic.expectedRosterBlob===sides.roster.blob&&c.atomic.expectedHandoffBlob===sides.handoff.blob,'invalid atomic proposal');
  check(Array.isArray(c.versions)&&Array.isArray(c.changes)&&c.versions.length>0&&c.versions.length===c.changes.length&&unique(c.versions.map(x=>x.versionKey))&&equal(c.atomic.versionKeys,c.versions.map(x=>x.versionKey)),'incomplete page proposal');
  const target=c.versions.filter(v=>v.mode==='identity');check(target.length===1,'not exact target mode');
  for(const v of c.versions){check(v.versionKey.startsWith(c.unitKey+'-')&&/^\d+$/.test(v.revision)&&v.formalAcceptance===false&&v.currentRank==='unknown'&&v.ranked==='unknown-not-authorized'&&(v.mode==='identity'&&v.edition==='经典'&&v.eligibility==='source-indicated-classic-runtime-pending'&&v.versionKey===c.unitKey+'-classic'&&Array.isArray(v.skillIds)&&v.skillIds.length>0||v.mode==='deferred'&&/^(国战|巅峰[23]?)$/.test(v.edition)),'unsupported or accepted version');}
  const tc=c.changes.find(x=>x.versionKey===target[0].versionKey);const claimState=tc?.roster?.next?.claim_state;
  check(/^claimed-batch-[0-9]{2}[a-z]?$/.test(claimState),'invalid claim state');
  const expectedClaimId=sha(JSON.stringify([p.refs.roster,p.refs.handoff,c.lane,claimState,c.unitKey,c.versions.map(v=>[v.versionKey,v.revision])])).slice(0,24);
  check(expectedClaimId===claimId,'planner claim ID mismatch');
  const expected={roster:[],handoff:[]},next={roster:[],handoff:[]};
  for(const v of c.versions){const matches=c.changes.filter(x=>x.versionKey===v.versionKey);check(matches.length===1,'missing or duplicate version change');const change=matches[0];for(const field of ['unit_key','version_key','hero','version','original_batch','proposed_lane','reference_url','wiki_revision'])check(change.roster?.expected?.[field]===change.handoff?.expected?.[field],'cross-ledger expected row mismatch');const status=v.mode==='deferred'?'claimed-deferred-mode':claimState;
    for(const side of ['roster','handoff']){const raw=change[side],r=raw?.expected,n=raw?.next;check(r?.unit_key===c.unitKey&&r.version_key===v.versionKey&&r.wiki_revision===v.revision&&r.version===v.edition&&r.reference_url===v.source&&r.proposed_lane===c.lane&&r.claim_state==='transfer-pending','mismatched expected row '+side);check(n?.claim_state===status&&n.proposed_lane===c.lane,'mismatched claim result');
      check(equal(Object.keys(n).sort(),(side==='roster'?['claim_state','proposed_lane']:['claim_state','proposed_lane','release']).sort()),'unexpected row mutation');
      if(side==='handoff')check(r.release==='待协调复核，未释放'&&r.portrait_work==='未开画'&&r.reference_state==='文件已核'&&hash(r.source_sha256)&&n.release==='协调确认后 '+c.owner+' / '+claimState+' 整页认领（计划 '+claimId+'）','handoff was not pending or release mismatch');
      else check(r.special_review==='normal','special-review cannot claim');
      expected[side].push(copy(r));next[side].push({...copy(r),...copy(n)});
    }
  }
  const scope=c.versions.map(v=>[v.versionKey,v.revision,v.mode]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
  const taskId=sha(canonical(['opensha.dispatch-task/1',c.unitKey,scope]));
  return {taskId,claimId,planSha256:expectedPlanSha256,unitKey:c.unitKey,lane:c.lane,owner:c.owner,versions:c.versions.map(v=>({versionKey:v.versionKey,edition:v.edition,revision:v.revision,mode:v.mode,source:v.source,skillIds:v.skillIds??[],acceptance:v.acceptance??null})),sides:{roster:{ref:sides.roster.ref,blob:sides.roster.blob},handoff:{ref:sides.handoff.ref,blob:sides.handoff.blob}},expected:{roster:rowsSorted(expected.roster),handoff:rowsSorted(expected.handoff)},next:{roster:rowsSorted(next.roster),handoff:rowsSorted(next.handoff)},planAdmission:p.occupancy.admission,planSimulation:p.occupancy.simulation===true||p.refs?.replaySnapshot===true,planCapturedAt:p.occupancy.capturedAt};
}
function checkMode(job,mode,now){check(['coordination','simulation'].includes(mode),'invalid mode');if(mode==='coordination')check(job.planAdmission==='available'&&!job.planSimulation&&fresh(job.planCapturedAt,now),'blocked, simulated, snapshot-replay or expired plan; regenerate before actual coordination');}
function readShape(job,o,now,mode){
  check(o?.schema==='opensha.dispatch-observation/1'&&o.taskId===job.taskId&&fresh(o.observedAt,now)&&o.kind===(mode==='coordination'?'coordinator-current-readback':'offline-simulation'),'stale, mismatched or wrong-kind observation');
  for(const side of ['roster','handoff']){const r=o[side];check(full(r?.ref)&&full(r?.blob)&&Array.isArray(r.rows)&&unique(r.rows.map(x=>x.version_key))&&equal(rowsSorted(r.rows).map(x=>x.version_key),job.expected[side].map(x=>x.version_key)),'incomplete latest page readback '+side);}
}
function readiness(job,o,now){
  check(o.admission?.status==='available'&&o.admission.normal===true&&fresh(o.admission.observedAt,now)&&Date.parse(o.admission.expiresAt)>=now&&hash(o.admission.evidenceSha256),'normal current admission unavailable or stale');
  const send=o.sendCapability;check(send?.lane===job.lane&&send.owner===job.owner&&send.exact===true&&send.canSend===true&&fresh(send.observedAt,now)&&Date.parse(send.expiresAt)>=now&&hash(send.evidenceSha256),'exact current send capability unavailable or stale');
  const release=o.releaseAuthorization;check(release?.taskId===job.taskId&&release.claimId===job.claimId&&release.owner===job.owner&&release.lane===job.lane&&release.coordinatorApproved===true&&release.wholePage===true&&equal(release.versionKeys,job.versions.map(v=>v.versionKey))&&release.expectedRosterBlob===job.sides.roster.blob&&release.expectedHandoffBlob===job.sides.handoff.blob&&fresh(release.observedAt,now)&&Date.parse(release.expiresAt)>=now&&hash(release.evidenceSha256),'missing fresh independent whole-page release authorization');
  const q=o.occupancy;check(q?.unitKey===job.unitKey&&q.taskId===job.taskId&&q.exclusive===true&&fresh(q.observedAt,now)&&hash(q.evidenceSha256),'fresh exclusive occupancy not verified');
  const targets=job.versions.filter(v=>v.mode==='identity');check(Array.isArray(o.sourceChecks)&&o.sourceChecks.length===targets.length&&unique(o.sourceChecks.map(x=>x.versionKey))&&targets.every(v=>o.sourceChecks.some(s=>s.versionKey===v.versionKey&&s.revision===v.revision&&s.source===v.source&&s.mode==='identity'&&s.status==='confirmed-exact'&&fresh(s.observedAt,now)&&hash(s.evidenceSha256))),'missing fresh exact target-mode source verification');
}
function readIs(job,o,side,which,point){return equal(rowsSorted(o[side].rows),job[which][side])&&o[side].ref===point.ref&&o[side].blob===point.blob;}
const point=r=>({ref:r.ref,blob:r.blob});
function record(s,event,now){s.history.push({event,at:iso(now),sequence:s.history.length+1});}
function priorAction(s,kind){return sha(canonical([s.taskId,kind,kind==='send'?s.sendAttempt:1]));}
function issue(s,kind,now,extra){s.pending={kind,actionId:priorAction(s,kind),issuedAt:iso(now)};record(s,'issued-'+kind,now);return sideEffect(kind,{taskId:s.taskId,actionId:s.pending.actionId,...extra});}
function invokeClaim(job,s,side,now){s.phase=side+'-cas-pending';const before=job.sides[side];return issue(s,'cas-'+side,now,{side,branch:side==='roster'?'coord/hero-bundles':'codex/studio-handoff',path:side==='roster'?'docs/tasks/hero-bundles/roster.csv':'docs/tasks/hero-portraits/handoff/pending-656.csv',expectedRef:before.ref,expectedBlob:before.blob,expectedRows:job.expected[side],nextRows:job.next[side],atomicVersionKeys:job.versions.map(v=>v.versionKey),requireAllRows:true});}
function repairPlan(job,s,o,reason){
  // A repair proposal is intentionally not a CAS action. Both branches require another
  // independent readback and coordinator approval; never auto-rollback over another writer.
  const r=s.confirmed.roster;
  const rosterOwned=Boolean(r&&readIs(job,o,'roster','next',r));const hOld=readIs(job,o,'handoff','expected',job.sides.handoff);
  return {reason,taskId:s.taskId,blockedSend:true,rosterOwned,unmodifiedHandoff:hOld,observed:{roster:point(o.roster),handoff:point(o.handoff)},
    next:'independent coordinator reconciliation and fresh readback (no automatic overwrite or rollback)',
    conditionalRepair:rosterOwned&&hOld?{option:'inspect conditional completion of all handoff rows',expectedRef:o.handoff.ref,expectedBlob:o.handoff.blob,expectedRows:job.expected.handoff,nextRows:job.next.handoff,requiresCoordinatorApproval:true}:null};
}
function reconcile(job,s,o,reason,now){s.phase='needs-reconciliation';s.reason=reason;s.repair=repairPlan(job,s,o,reason);record(s,'needs-reconciliation:'+reason,now);return {state:s,action:noEffect('reconcile',{reason,taskId:s.taskId,repair:s.repair})};}
function finish(s,receipt,now){s.phase='done';s.receipt={receiptSha256:receipt.receiptSha256,evidenceSha256:receipt.evidenceSha256,actionId:receipt.actionId,observedAt:receipt.observedAt};s.pending=null;record(s,'confirmed-send-receipt',now);return {state:s,action:noEffect('done',{taskId:s.taskId,receipt:s.receipt})};}
function validateReceipt(s,r,now){check(r&&r.taskId===s.taskId&&r.actionId===s.pending?.actionId&&fresh(r.observedAt,now)&&hash(r.evidenceSha256)&&['confirmed','failed','unknown'].includes(r.status),'invalid/stale or mismatched operation receipt');}
function confirmedWrite(job,s,o,side,r){const before=job.sides[side];return r.status==='confirmed'&&r.side===side&&r.beforeRef===before.ref&&r.beforeBlob===before.blob&&full(r.afterRef)&&full(r.afterBlob)&&r.afterRef!==r.beforeRef&&r.afterBlob!==r.beforeBlob&&readIs(job,o,side,'next',{ref:r.afterRef,blob:r.afterBlob});}
function authorizationFresh(job,s,now){return s.mode==='simulation'||fresh(job.planCapturedAt,now)||fresh(s.renewedAt,now);}
function checkedClaims(job,s,o){return Boolean(s.confirmed.roster&&s.confirmed.handoff&&readIs(job,o,'roster','next',s.confirmed.roster)&&readIs(job,o,'handoff','next',s.confirmed.handoff));}

export function prepare(job,o,{mode='simulation',now=Date.now()}={}){
  checkMode(job,mode,now);readShape(job,o,now,mode);readiness(job,o,now);
  check(readIs(job,o,'roster','expected',job.sides.roster)&&readIs(job,o,'handoff','expected',job.sides.handoff),'latest refs or whole-page rows changed; replan');
  const s={schema:'opensha.dispatch-execution/1',taskId:job.taskId,claimId:job.claimId,planSha256:job.planSha256,mode,phase:'prepared',createdAt:iso(now),sendAttempt:1,pending:null,confirmed:{},history:[]};
  record(s,'prepared',now);return {state:s,action:noEffect('prepared',{taskId:s.taskId})};
}
export function advance(job,state,o,{now=Date.now()}={}){
  check(state?.schema==='opensha.dispatch-execution/1'&&state.taskId===job.taskId&&state.claimId===job.claimId&&state.planSha256===job.planSha256,'journal belongs to another plan/task');
  const s=copy(state);
  if(s.phase==='done'||s.phase==='aborted')return {state:s,action:noEffect(s.phase,{taskId:s.taskId,receipt:s.receipt??null})};
  // A prepared task must be fresh before the first write. After writing, old plan expiry
  // cannot erase history: still require fresh observation/readiness for further side effects.
  readShape(job,o,now,s.mode);
  if(s.phase==='prepared'){
    checkMode(job,s.mode,now);readiness(job,o,now);
    if(!readIs(job,o,'roster','expected',job.sides.roster)||!readIs(job,o,'handoff','expected',job.sides.handoff))return reconcile(job,s,o,'prepared-input-changed',now);
    return {state:s,action:invokeClaim(job,s,'roster',now)};
  }
  if(s.phase==='roster-cas-pending'||s.phase==='handoff-cas-pending'){
    const side=s.phase.startsWith('roster')?'roster':'handoff';const other=side==='roster'?'handoff':'roster';
    const otherOk=other==='handoff'?readIs(job,o,other,'expected',job.sides.handoff):Boolean(s.confirmed.roster&&readIs(job,o,other,'next',s.confirmed.roster));
    if(!otherOk)return reconcile(job,s,o,other+'-changed-during-cas',now);
    if(!o.receipt){if(now-Date.parse(s.pending.issuedAt)>ttl)return reconcile(job,s,o,side+'-cas-timeout-unknown',now);return {state:s,action:noEffect('observe-cas-receipt',{side,taskId:s.taskId,actionId:s.pending.actionId})};}
    validateReceipt(s,o.receipt,now);
    if(!confirmedWrite(job,s,o,side,o.receipt))return reconcile(job,s,o,side+'-cas-'+o.receipt.status+'-or-readback-mismatch',now);
    s.confirmed[side]={ref:o.receipt.afterRef,blob:o.receipt.afterBlob,evidenceSha256:o.receipt.evidenceSha256,actionId:o.receipt.actionId};s.pending=null;
    s.phase=side==='roster'?'roster-confirmed':'claims-confirmed';record(s,'confirmed-'+side+'-cas',now);
    return {state:s,action:noEffect(s.phase,{taskId:s.taskId})};
  }
  if(s.phase==='roster-confirmed'){
    if(!authorizationFresh(job,s,now))return reconcile(job,s,o,'plan-authorization-expired-before-second-cas',now);
    if(!readIs(job,o,'roster','next',s.confirmed.roster)||!readIs(job,o,'handoff','expected',job.sides.handoff))return reconcile(job,s,o,'changed-before-second-cas',now);
    readiness(job,o,now);return {state:s,action:invokeClaim(job,s,'handoff',now)};
  }
  if(s.phase==='claims-confirmed'){
    if(!authorizationFresh(job,s,now))return reconcile(job,s,o,'plan-authorization-expired-before-send',now);
    if(!checkedClaims(job,s,o))return reconcile(job,s,o,'claims-changed-before-send',now);
    readiness(job,o,now);s.phase='send-pending';return {state:s,action:issue(s,'send',now,{owner:job.owner,lane:job.lane,unitKey:job.unitKey,versions:job.versions,claimId:job.claimId,idempotencyKey:job.taskId,confirmedClaims:copy(s.confirmed)})};
  }
  if(s.phase==='send-pending'){
    if(!o.receipt){if(now-Date.parse(s.pending.issuedAt)>ttl)return reconcile(job,s,o,'send-timeout-unknown',now);return {state:s,action:noEffect('inspect-send-status',{taskId:s.taskId,actionId:s.pending.actionId,noRetry:true})};}
    validateReceipt(s,o.receipt,now);
    if(o.receipt.status==='confirmed'&&hash(o.receipt.receiptSha256))return finish(s,o.receipt,now);
    return reconcile(job,s,o,'send-'+o.receipt.status+'-or-missing-receipt',now);
  }
  if(s.phase==='needs-reconciliation'){
    if(!o.resolution)return {state:s,action:noEffect('reconcile',{taskId:s.taskId,reason:s.reason,repair:s.repair,noRetry:true})};
    const r=o.resolution;check(r.taskId===s.taskId&&r.coordinatorConfirmed===true&&fresh(r.observedAt,now)&&hash(r.evidenceSha256),'untrusted or stale reconciliation');
    if(s.pending?.kind==='send'){
      if(r.kind==='confirmed-send'){validateReceipt(s,r.receipt,now);check(r.receipt.status==='confirmed'&&hash(r.receipt.receiptSha256),'no confirmed send receipt');return finish(s,r.receipt,now);}
      check(r.kind==='verified-no-send-retry'&&r.actionId===s.pending.actionId&&r.retryAuthorized===true,'no verified non-send and retry authorization');
      check(checkedClaims(job,s,o),'claims changed during reconciliation');readiness(job,o,now);s.pending=null;s.phase='claims-confirmed';s.renewedAt=iso(now);s.sendAttempt++;record(s,'coordinator-verified-no-send-retry',now);return {state:s,action:noEffect('claims-confirmed',{taskId:s.taskId})};
    }
    if(r.kind==='verified-renew-claim'){
      check(s.confirmed.roster&&readIs(job,o,'roster','next',s.confirmed.roster)&&readIs(job,o,'handoff','expected',job.sides.handoff)&&r.verifiedNoSecondWrite===true,'cannot renew unresolved second-write state');
      readiness(job,o,now);s.pending=null;s.phase='roster-confirmed';s.renewedAt=iso(now);record(s,'coordinator-renewed-claim-authorization',now);return {state:s,action:noEffect('roster-confirmed',{taskId:s.taskId})};
    }
    if(r.kind==='confirmed-claims'){
      check(equal(rowsSorted(o.roster.rows),job.next.roster)&&equal(rowsSorted(o.handoff.rows),job.next.handoff),'claims not completely repaired');readiness(job,o,now);
      s.confirmed={roster:{...point(o.roster),evidenceSha256:r.evidenceSha256},handoff:{...point(o.handoff),evidenceSha256:r.evidenceSha256}};s.pending=null;s.phase='claims-confirmed';s.renewedAt=iso(now);record(s,'coordinator-confirmed-repair',now);return {state:s,action:noEffect('claims-confirmed',{taskId:s.taskId})};
    }
    if(r.kind==='verified-aborted'){
      check(equal(rowsSorted(o.roster.rows),job.expected.roster)&&equal(rowsSorted(o.handoff.rows),job.expected.handoff),'cannot abort while any claim remains');s.phase='aborted';s.pending=null;s.abortReceipt={coordinatorConfirmed:true,evidenceSha256:r.evidenceSha256,observedAt:r.observedAt};record(s,'coordinator-confirmed-abort',now);return {state:s,action:noEffect('aborted',{taskId:s.taskId})};
    }
    throw Error('unsupported reconciliation');
  }
  throw Error('invalid journal phase');
}

// A real adapter is intentionally not implemented. A caller performing coordination
// must first durably persist the pending state's hash and use its exact action ID.
// Only an explicitly in-memory simulation adapter may execute effects from this module.
export async function simulateOnce(job,adapter,{now=Date.now()}={}){
  check(adapter?.kind==='offline-simulation'&&typeof adapter.load==='function'&&typeof adapter.observe==='function'&&typeof adapter.persist==='function'&&typeof adapter.simulateEffect==='function','only an injected offline simulation adapter is supported');
  const prior=await adapter.load(job.taskId);const o=await adapter.observe(job.taskId);
  if(prior?.state)check(prior.sha256===stateDigest(prior.state)&&prior.state.mode==='simulation','invalid mock journal');
  const result=prior?.state?advance(job,prior.state,o,{now}):prepare(job,o,{mode:'simulation',now});
  const digest=stateDigest(result.state);
  await adapter.persist(job.taskId,prior?.sha256??'absent',result.state,digest);
  if(result.action.sideEffect)await adapter.simulateEffect({...result.action,simulationOnly:true},digest);
  return {...result,stateSha256:digest};
}

// Atomic local CAS: one file per stable task and mode; no remote calls. Lock is
// acquired before reading; crash-left lock is a manual review, not auto-break.
export function journalStep({job,observation,mode,now=Date.now(),journalDir,expectedStateSha256}){
  check(['simulation','coordination'].includes(mode)&&text(journalDir)&&(expectedStateSha256==='absent'||hash(expectedStateSha256)),'invalid journal parameters');
  const dir=resolve(journalDir),name=job.taskId+'.'+mode+'.dispatch-journal.json',file=resolve(dir,name),lock=file+'.lock';
  check(/^[a-f0-9]{64}\.(simulation|coordination)\.dispatch-journal\.json$/.test(name),'invalid journal file name');
  const guard=acquireGlobalGuard(dir,name,expectedStateSha256);
  try{
  try{mkdirSync(lock,{mode:0o700})}catch(e){if(e.code==='EEXIST')throw Error('journal locked; reconcile owner, do not break automatically');throw e;}
  let tmp;
  try{
    let bytes=null;try{bytes=readFileSync(file)}catch(e){if(e.code!=='ENOENT')throw e;}
    const priorSha=bytes?sha(bytes):'absent';check(priorSha===expectedStateSha256,'journal digest changed; reload and reconcile');
    const prior=bytes?JSON.parse(bytes):null;
    if(prior)check(prior.mode===mode,'journal mode mismatch');
    const result=prior?advance(job,prior,observation,{now}):prepare(job,observation,{mode,now});
    const out=stateBytes(result.state),stateSha256=sha(out);
    if(priorSha!==stateSha256){tmp=file+'.tmp-'+randomBytes(8).toString('hex');let fd=openSync(tmp,'wx',0o600);try{writeFileSync(fd,out);fsyncSync(fd)}finally{closeSync(fd)}renameSync(tmp,file);tmp=null;
      // Directory fsync makes rename durable on the supported POSIX coordinator. Failure is fatal;
      // no action is returned if the persistence boundary is not reached.
      const dfd=openSync(dir,'r');try{fsyncSync(dfd)}finally{closeSync(dfd)}
    }
    sealJournal(dir,name,result.state,stateSha256);
    return {schema:'opensha.dispatch-next/1',taskId:job.taskId,journalFile:name,stateSha256,priorStateSha256:priorSha,mode,action:{...result.action,simulationOnly:mode==='simulation',externalExecutionAllowed:false},state:result.state};
  }finally{if(tmp)try{unlinkSync(tmp)}catch{}rmdirSync(lock);}
  }finally{guard.release();}
}
function main(args){
  const {values:v}=parseArgs({args,options:{plan:{type:'string'},'plan-sha256':{type:'string'},claim:{type:'string'},observation:{type:'string'},'journal-dir':{type:'string'},'expected-state-sha256':{type:'string'},mode:{type:'string'},now:{type:'string'}}});
  check(v.plan&&v['plan-sha256']&&v.claim&&v.observation&&v['journal-dir']&&v['expected-state-sha256']&&v.mode,'required: --plan --plan-sha256 --claim --observation --journal-dir --expected-state-sha256 --mode');
  check(!v.now||v.mode==='simulation','manual clock is permitted only in offline simulation');
  const job=select(readFileSync(v.plan),v['plan-sha256'],v.claim),observation=JSON.parse(readFileSync(v.observation,'utf8'));
  const now=v.now?Date.parse(v.now):Date.now();check(Number.isFinite(now),'invalid clock');
  console.log(JSON.stringify(journalStep({job,observation,mode:v.mode,now,journalDir:v['journal-dir'],expectedStateSha256:v['expected-state-sha256']}),null,2));
}
if(import.meta.main)try{main(process.argv.slice(2))}catch(e){if(e.guard)console.log(JSON.stringify(e.guard,null,2));console.error(e.message);process.exitCode=2;}
