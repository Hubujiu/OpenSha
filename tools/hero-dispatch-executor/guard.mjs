// Private-directory global guard for #73's existing journal format. No remote operations.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync,mkdirSync,rmdirSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
const digest=b=>createHash('sha256').update(b).digest('hex');
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),full=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const time=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const journal=/^([a-f0-9]{64})\.(simulation|coordination)\.dispatch-journal\.json$/;
const markerSuffix='.guard.json',globalLock='.dispatch-global.lock';
const phases=new Set(['prepared','roster-cas-pending','roster-confirmed','handoff-cas-pending','claims-confirmed','send-pending','needs-reconciliation','done','aborted']);
const terminal=new Set(['done','aborted']);
const expectedAction=(s,kind)=>digest(JSON.stringify([s.taskId,kind,kind==='send'?s.sendAttempt:1]));
const confirmed=x=>x&&full(x.ref)&&full(x.blob)&&hash(x.evidenceSha256);
function object(bytes){const o=JSON.parse(bytes);if(!o||typeof o!=='object'||Array.isArray(o))throw Error('not an object');return o;}
function regularBytes(dir,name){const path=resolve(dir,name);if(!lstatSync(path).isFile())throw Error('not a regular file');return readFileSync(path);}
function stateProblem(s,name){
  const m=journal.exec(name);
  if(!m||s.schema!=='opensha.dispatch-execution/1'||s.taskId!==m[1]||s.mode!==m[2]||!hash(s.planSha256)||typeof s.claimId!=='string'||!/^[a-f0-9]{24}$/.test(s.claimId)||!time(s.createdAt)||!Number.isInteger(s.sendAttempt)||s.sendAttempt<1||!s.confirmed||typeof s.confirmed!=='object'||Array.isArray(s.confirmed))return 'invalid-journal-identity';
  if(!phases.has(s.phase))return 'unknown-phase';
  if(!Array.isArray(s.history)||!s.history.length||s.history[0].event!=='prepared'||!s.history.every((e,i)=>e?.sequence===i+1&&typeof e.event==='string'&&time(e.at)))return 'invalid-history';
  const last=s.history.at(-1).event,hasR=confirmed(s.confirmed.roster),hasH=confirmed(s.confirmed.handoff);
  if(s.pending!==null&&(!s.pending||!['cas-roster','cas-handoff','send'].includes(s.pending.kind)||s.pending.actionId!==expectedAction(s,s.pending.kind)||!time(s.pending.issuedAt)))return 'invalid-pending-action';
  const pending={ 'roster-cas-pending':'cas-roster','handoff-cas-pending':'cas-handoff','send-pending':'send' }[s.phase];
  if(pending&&s.pending?.kind!==pending)return 'missing-matching-pending-action';
  if(['prepared','roster-confirmed','claims-confirmed','done','aborted'].includes(s.phase)&&s.pending!==null)return 'unexpected-pending-action';
  if(['roster-confirmed','handoff-cas-pending','claims-confirmed','send-pending','done'].includes(s.phase)&&!hasR)return 'missing-roster-confirmation';
  if(['claims-confirmed','send-pending','done'].includes(s.phase)&&!hasH)return 'missing-handoff-confirmation';
  if(s.phase==='needs-reconciliation'&&(!s.repair||s.repair.blockedSend!==true||typeof s.reason!=='string'||last!=='needs-reconciliation:'+s.reason))return 'invalid-reconciliation-state';
  if(s.phase==='done'&&(!s.receipt||s.receipt.actionId!==expectedAction(s,'send')||!hash(s.receipt.receiptSha256)||!hash(s.receipt.evidenceSha256)||!time(s.receipt.observedAt)||last!=='confirmed-send-receipt'))return 'unverified-done-receipt';
  if(s.phase==='aborted'&&(!s.abortReceipt||s.abortReceipt.coordinatorConfirmed!==true||!hash(s.abortReceipt.evidenceSha256)||!time(s.abortReceipt.observedAt)||last!=='coordinator-confirmed-abort'))return 'unverified-abort-receipt';
  return null;
}
function markerMatches(mark,name,s,stateSha256){
  return mark.schema==='opensha.dispatch-journal-seal/1'&&mark.file===name&&mark.taskId===s.taskId&&mark.mode===s.mode&&mark.phase===s.phase&&mark.stateSha256===stateSha256;
}
export function validateJournalSnapshotFiles(files){
  if(!(files instanceof Map)||!files.size)throw Error('empty journal snapshot is not recovery evidence');
  for(const [name,bytes] of files){
    if(name.endsWith(markerSuffix)){
      const stateName=name.slice(0,-markerSuffix.length);
      if(!journal.test(stateName)||!files.has(stateName))throw Error('orphan or unknown snapshot sidecar');
      continue;
    }
    if(!journal.test(name))throw Error('unknown snapshot entry');
    const s=object(bytes),problem=stateProblem(s,name);
    if(problem)throw Error(problem);
    const mark=files.get(name+markerSuffix);
    if(!mark||!markerMatches(object(mark),name,s,digest(bytes)))throw Error('unverified snapshot journal seal');
  }
}
export function captureJournalSnapshotFiles(journalDir){
  const dir=resolve(journalDir),lock=resolve(dir,globalLock);
  if(!lstatSync(dir).isDirectory())throw Error('not a regular journal directory');
  mkdirSync(lock,{mode:0o700});
  try{
    const r=report(dir,true);
    if(r.blockers.some(b=>b.kind!=='unresolved-journal'))throw Error('journal directory has damage, unknown entries or local locks; reconcile first');
    const files=new Map(readdirSync(dir).sort().filter(n=>n!==globalLock).map(n=>[n,regularBytes(dir,n)]));
    validateJournalSnapshotFiles(files);
    return files;
  }finally{rmdirSync(lock);}
}
function report(dir,ignoreOwnedGlobal=false){
  const blockers=[],journals=[];let names;
  try{if(!lstatSync(dir).isDirectory())throw Error('not a private regular directory');names=readdirSync(dir).sort()}catch(e){
    if(e.code==='ENOENT')return {schema:'opensha.dispatch-global-guard/1',readyForNewScope:true,directoryExists:false,blockers,journals,next:'new scope still requires locked journalStep admission'};
    return {schema:'opensha.dispatch-global-guard/1',readyForNewScope:false,directoryExists:true,blockers:[{kind:'unverifiable-directory'}],journals,next:'coordinator must inspect private journal directory; no new scope'};
  }
  const nameSet=new Set(names);
  for(const name of names){
    if(name===globalLock){if(!ignoreOwnedGlobal)blockers.push({kind:'global-lock',file:name});continue;}
    const m=journal.exec(name);
    if(!m){
      if(name.endsWith(markerSuffix)&&journal.test(name.slice(0,-markerSuffix.length))&&nameSet.has(name.slice(0,-markerSuffix.length)))continue;
      // Lock, interrupted temporary write, orphan marker, and every other unknown entry fail closed.
      blockers.push({kind:name.endsWith('.lock')?'journal-lock':name.includes('.tmp-')?'interrupted-write':name.endsWith(markerSuffix)?'orphan-marker':'unknown-directory-entry',file:name});continue;
    }
    let bytes,s,problem;
    try{bytes=regularBytes(dir,name);s=object(bytes);problem=stateProblem(s,name)}catch{problem='unreadable-or-corrupt-journal';}
    const row={file:name,taskId:m[1],mode:m[2],phase:typeof s?.phase==='string'&&phases.has(s.phase)?s.phase:null,stateSha256:bytes?digest(bytes):null,structurallyValid:!problem,sealed:false};journals.push(row);
    if(problem){blockers.push({kind:problem,file:name,taskId:m[1]});continue;}
    try{
      const mark=object(regularBytes(dir,name+markerSuffix));row.sealed=markerMatches(mark,name,s,row.stateSha256);
    }catch{}
    if(!row.sealed)blockers.push({kind:'unverified-journal-seal',file:name,taskId:m[1]});
    if(!terminal.has(s.phase))blockers.push({kind:'unresolved-journal',file:name,taskId:m[1],phase:s.phase});
  }
  return {schema:'opensha.dispatch-global-guard/1',readyForNewScope:blockers.length===0,directoryExists:true,blockers,journals,next:blockers.length?'stop new scopes and lane switches; inspect and recover the exact existing scope with independently trusted journal SHA; locks/damage/unknown entries require coordinator reconciliation (never auto-delete)':'new scope still requires locked journalStep admission'};
}
export function inspectJournalDirectory(journalDir){return report(resolve(journalDir));}
export class GuardBlocked extends Error{constructor(message,details){super(message);this.guard={...details,readyForNewScope:false,kind:'blocked',reason:message,action:'read-only/reconcile-existing-scope',externalExecutionAllowed:false};}}

// One global lock around scan, per-scope CAS, state persistence and seal persistence.
// Only the exact sole unresolved journal may resume; a second/unknown scope cannot bypass by switching lanes.
export function acquireGlobalGuard(dir,name,expectedStateSha256){
  const lock=resolve(dir,globalLock);
  try{mkdirSync(dir,{recursive:true,mode:0o700});if(!lstatSync(dir).isDirectory())throw Error('not a directory');}
  catch{throw new GuardBlocked('unverifiable private journal directory',report(dir));}
  try{mkdirSync(lock,{mode:0o700})}catch(e){if(e.code==='EEXIST')throw new GuardBlocked('global journal locked; reconcile owner, do not auto-break',report(dir));throw e;}
  try{
    const r=report(dir,true),own=r.journals.find(j=>j.file===name);
    if(expectedStateSha256==='absent'){
      if(own)throw new GuardBlocked('journal digest changed; global guard blocks duplicate scope',r);
      if(r.blockers.length)throw new GuardBlocked('global guard blocks new scope or lane switch',r);
    }else{
      if(!own||!own.structurallyValid||own.stateSha256!==expectedStateSha256)throw new GuardBlocked('journal digest changed or state unverifiable; reload and reconcile',r);
      const other=r.blockers.filter(b=>b.file!==name||!['unresolved-journal','unverified-journal-seal'].includes(b.kind));
      if(other.length)throw new GuardBlocked(other.some(b=>b.kind.includes('lock'))?'journal locked; reconcile owner, do not auto-break':'global guard blocks switching away from another unresolved/unknown scope',r);
    }
    return {release:()=>rmdirSync(lock)};
  }catch(e){rmdirSync(lock);throw e;}
}
export function sealJournal(dir,name,state,stateSha256){
  if(stateProblem(state,name))throw Error('cannot seal invalid journal state');
  const file=resolve(dir,name+markerSuffix),tmp=file+'.tmp-'+randomBytes(8).toString('hex');let pending=true;
  try{
    const fd=openSync(tmp,'wx',0o600);try{writeFileSync(fd,JSON.stringify({schema:'opensha.dispatch-journal-seal/1',file:name,taskId:state.taskId,mode:state.mode,phase:state.phase,stateSha256},null,2)+'\n');fsyncSync(fd)}finally{closeSync(fd)}
    renameSync(tmp,file);pending=false;const dfd=openSync(dir,'r');try{fsyncSync(dfd)}finally{closeSync(dfd)}
  }finally{if(pending)try{unlinkSync(tmp)}catch{}}
}
if(import.meta.main){try{const {values:v}=parseArgs({options:{'journal-dir':{type:'string'}}});if(!v['journal-dir'])throw Error('--journal-dir required');const r=inspectJournalDirectory(v['journal-dir']);console.log(JSON.stringify(r,null,2));if(!r.readyForNewScope)process.exitCode=2;}catch(e){console.error(e.message);process.exitCode=2;}}
