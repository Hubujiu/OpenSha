import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,mkdirSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {parseRoster} from "../hero-acceptance/index.mjs";
import {handoffRows} from "../hero-matrix/index.mjs";
import {plan} from "../hero-dispatch/index.mjs";
import {select,prepare,advance,journalStep} from "../hero-dispatch-executor/index.mjs";
import {prepareCsvPatch,gitBlob} from "../hero-dispatch-executor/csv.mjs";
import {pins} from "./dispatch.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex"),mockRef=b=>createHash("sha1").update("offline-mock-commit:"+b).digest("hex");
const parser={roster:parseRoster,handoff:handoffRows};
const rows=(side,bytes)=>{const result=parser[side](bytes.toString("utf8"));return result instanceof Map?[...result.values()]:result;};
const paths={roster:"docs/tasks/hero-bundles/roster.csv",handoff:"docs/tasks/hero-portraits/handoff/pending-656.csv"};
const occupancyPath="tools/hero-dispatch/occupancy-20261227-2311.json";
const now=Date.parse("2026-12-27T23:11:00+08:00"),at=new Date(now).toISOString(),expiresAt=new Date(now+60000).toISOString();
const simulationProof=sha("offline mock only, not an external fact or authorization");
const git=(root,ref,path)=>execFileSync("git",["-C",root,"show",ref+":"+path],{maxBuffer:64*1024*1024});
const copy=x=>structuredClone(x);
function initial(root,refs){return {files:{roster:git(root,refs.roster.ref,paths.roster),handoff:git(root,refs.handoff.ref,paths.handoff)},refs:copy(refs)};}
function page(ledger,side,unit){return {ref:ledger.refs[side].ref,blob:ledger.refs[side].blob,rows:rows(side,ledger.files[side]).filter(r=>r.unit_key===unit)};}
function observation(job,ledger){return {
 schema:"opensha.dispatch-observation/1",kind:"offline-simulation",taskId:job.taskId,observedAt:at,
 roster:page(ledger,"roster",job.unitKey),handoff:page(ledger,"handoff",job.unitKey),
 admission:{status:"available",normal:true,observedAt:at,expiresAt,evidenceSha256:simulationProof},
 sendCapability:{lane:job.lane,owner:job.owner,exact:true,canSend:true,observedAt:at,expiresAt,evidenceSha256:simulationProof},
 releaseAuthorization:{taskId:job.taskId,claimId:job.claimId,owner:job.owner,lane:job.lane,coordinatorApproved:true,wholePage:true,versionKeys:job.versions.map(v=>v.versionKey),expectedRosterBlob:job.sides.roster.blob,expectedHandoffBlob:job.sides.handoff.blob,observedAt:at,expiresAt,evidenceSha256:simulationProof},
 occupancy:{unitKey:job.unitKey,taskId:job.taskId,exclusive:true,observedAt:at,evidenceSha256:simulationProof},
 sourceChecks:job.versions.filter(v=>v.mode==="identity").map(v=>({versionKey:v.versionKey,revision:v.revision,source:v.source,mode:"identity",status:"confirmed-exact",observedAt:at,evidenceSha256:simulationProof}))
};}
function patch(job,ledger,o,action){
 assert.ok(["cas-roster","cas-handoff"].includes(action.kind));const side=action.side,before=o[side],raw=ledger.files[side];
 assert.equal(before.ref,ledger.refs[side].ref);assert.equal(before.blob,gitBlob(raw));
 const result=prepareCsvPatch(raw,action,parser[side]);assert.equal(result.remoteWritePerformed,false);assert.equal(result.beforeBlob,before.blob);assert.deepEqual(result.changedVersionKeys,action.atomicVersionKeys);
 const p=rows(side,raw),next=Buffer.from(result.content),q=rows(side,next),oldLines=raw.toString("utf8").split(/\r?\n/),newLines=next.toString("utf8").split(/\r?\n/);
 assert.equal(oldLines.length,newLines.length);for(let i=0;i<p.length;i++)if(p[i].unit_key!==job.unitKey){assert.deepEqual(q[i],p[i]);assert.equal(newLines[i+1],oldLines[i+1]);}
 ledger.files[side]=next;ledger.refs[side]={...ledger.refs[side],ref:mockRef(before.ref+":"+result.afterBlob),blob:result.afterBlob,sha256:sha(next)};o[side]=page(ledger,side,job.unitKey);
 assert.equal(o[side].blob,gitBlob(next));o.receipt={taskId:job.taskId,actionId:action.actionId,side,status:"confirmed",beforeRef:before.ref,beforeBlob:before.blob,afterRef:o[side].ref,afterBlob:o[side].blob,observedAt:at,evidenceSha256:simulationProof};
}
function plannerArgs(root,refs,occupancy,ledger){
 const load=x=>JSON.parse(git(root,x.ref,x.path));const gi=load(refs.gate),qualification=new Map();
 for(const x of [...(gi.reviewed??[]),...refs.qualificationRows.flatMap(load)]){if(qualification.has(x.versionKey))assert.deepEqual(qualification.get(x.versionKey),x);qualification.set(x.versionKey,x);}
 return {rows:parseRoster(ledger.files.roster.toString()),handoff:handoffRows(ledger.files.handoff.toString()),queues:refs.queues.map(x=>({path:x.path,data:load(x)})),qualification:[...qualification.values()],productionPaths:load(refs.manifest).productionPaths,matrix:load(refs.matrix),occupancy,refs,simulate:true};
}
function planBytes(p){return Buffer.from(JSON.stringify(p,null,2)+"\n");}
function noActual(p){assert.equal(p.occupancy.actualSendAllowed,false);assert.equal(p.counts.dispatchable,0);assert.ok(p.selected.every(x=>x.dispatchable===false&&x.formalAcceptance===false));}
// Both CSVs share global blobs. A single coordinator journal is the guard for
// every next scope; not just the same page. A pending/unknown/locked journal
// cannot be bypassed by finding an unrelated still-unoccupied planner group.
function globalClear(journal){
 for(const file of readdirSync(journal)){
  if(file.endsWith(".lock"))throw Error("unresolved journal lock: global CAS stop");
  if(!file.endsWith(".dispatch-journal.json"))continue;
  const s=JSON.parse(readFileSync(join(journal,file),"utf8"));
  if(s.schema!=="opensha.dispatch-execution/1"||!["done","aborted"].includes(s.phase))throw Error("unresolved journal: global CAS stop");
 }
}
function complete(job,ledger,journal){
 globalClear(journal);
 const o=observation(job,ledger),steps=[],effects=[];let expected="absent",out;
 for(let i=0;i<10;i++){
  out=journalStep({job,observation:o,mode:"simulation",now,journalDir:journal,expectedStateSha256:expected});
  assert.equal(out.priorStateSha256,expected);assert.equal(sha(readFileSync(join(journal,out.journalFile))),out.stateSha256);expected=out.stateSha256;
  steps.push({phase:out.state.phase,action:out.action.kind,stateSha256:expected});assert.equal(out.action.externalExecutionAllowed,false);assert.equal(out.action.simulationOnly,true);
  if(out.action.sideEffect){const a=out.action;effects.push(a.kind);
   if(a.kind==="send"){
    assert.deepEqual(effects,["cas-roster","cas-handoff","send"]);assert.equal(out.state.phase,"send-pending");assert.ok(out.state.confirmed.roster&&out.state.confirmed.handoff);
    o.receipt={taskId:job.taskId,actionId:a.actionId,status:"confirmed",receiptSha256:simulationProof,evidenceSha256:simulationProof,observedAt:at};
   }else patch(job,ledger,o,a);
  }else delete o.receipt;
  if(out.state.phase==="done")break;
 }
 assert.equal(out.state.phase,"done");assert.deepEqual(effects,["cas-roster","cas-handoff","send"]);
 const replay=journalStep({job,observation:o,mode:"simulation",now,journalDir:journal,expectedStateSha256:expected});assert.equal(replay.action.sideEffect,false);assert.equal(replay.action.kind,"done");assert.equal(replay.stateSha256,expected);
 assert.throws(()=>journalStep({job,observation:o,mode:"simulation",now,journalDir:journal,expectedStateSha256:"absent"}),/journal digest changed/);
 return {taskId:job.taskId,claimId:job.claimId,unitKey:job.unitKey,scope:job.versions.map(v=>({versionKey:v.versionKey,revision:v.revision,mode:v.mode})),before:{roster:job.sides.roster.blob,handoff:job.sides.handoff.blob},after:{roster:ledger.refs.roster.blob,handoff:ledger.refs.handoff.blob},phases:steps,mockCsvPatches:2,mockSends:1,externalEffects:0,terminalReplay:"done-no-effect"};
}
function negativeCases(root,temp,raw,parsed){
 const job=select(raw,sha(raw),parsed.selected[0].claimId),cases=[];
 function setup(){const ledger=initial(root,parsed.refs);return {ledger,o:observation(job,ledger)};}
 for(const [name,mutate,pattern] of [
  ["false-release",o=>{o.releaseAuthorization.wholePage=false},/release authorization/],
  ["no-capability",o=>{o.sendCapability.canSend=false},/send capability/],
  ["no-exact-source",o=>{o.sourceChecks=[]},/source verification/],
  ["unavailable-admission",o=>{o.admission.status="blocked"},/admission unavailable/],
  ["stale-observation",o=>{o.observedAt="2000-01-01T00:00:00Z"},/stale, mismatched/],
  ["expired-authorization",o=>{o.releaseAuthorization.expiresAt="2000-01-01T00:00:00Z"},/release authorization/],
 ]){const {o}=setup();mutate(o);assert.throws(()=>prepare(job,o,{mode:"simulation",now}),pattern);cases.push({name,result:"rejected-before-first-write",externalEffects:0});}
 const {o}=setup();assert.throws(()=>prepare(job,o,{mode:"coordination",now}),/regenerate/);cases.push({name:"recorded-plan-cannot-enter-real-mode",result:"rejected",externalEffects:0});
 for(const status of ["failed","unknown"]){
  const {ledger,o}=setup();let s=prepare(job,o,{mode:"simulation",now}).state,x=advance(job,s,o,{now});patch(job,ledger,o,x.action);x=advance(job,x.state,o,{now});delete o.receipt;x=advance(job,x.state,o,{now});assert.equal(x.action.kind,"cas-handoff");
  o.receipt={taskId:job.taskId,actionId:x.action.actionId,side:"handoff",status,evidenceSha256:simulationProof,observedAt:at};x=advance(job,x.state,o,{now});assert.equal(x.state.phase,"needs-reconciliation");assert.equal(x.action.sideEffect,false);delete o.receipt;const held=advance(job,x.state,o,{now});assert.equal(held.action.kind,"reconcile");assert.equal(held.action.sideEffect,false);cases.push({name:"second-cas-"+status,result:"reconcile-no-send",mockCsvPatches:1,mockSends:0,externalEffects:0});
 }
 {
  const {ledger,o}=setup();let x=prepare(job,o,{mode:"simulation",now});x=advance(job,x.state,o,{now});patch(job,ledger,o,x.action);x=advance(job,x.state,o,{now});delete o.receipt;x=advance(job,x.state,o,{now});patch(job,ledger,o,x.action);x=advance(job,x.state,o,{now});delete o.receipt;x=advance(job,x.state,o,{now});assert.equal(x.state.phase,"send-pending");assert.equal(x.action.kind,"send");
  // Simulated crash after pending state was produced, before any send receipt.
  x=advance(job,x.state,o,{now});assert.equal(x.action.kind,"inspect-send-status");assert.equal(x.action.sideEffect,false);
  const later=now+121000;o.observedAt=new Date(later).toISOString();x=advance(job,x.state,o,{now:later});assert.equal(x.state.phase,"needs-reconciliation");assert.equal(x.action.sideEffect,false);x=advance(job,x.state,o,{now:later});assert.equal(x.action.kind,"reconcile");assert.equal(x.action.sideEffect,false);
  cases.push({name:"pending-send-interrupted-unknown",result:"inspect-then-reconcile-no-retry",mockCsvPatches:2,mockSends:0,externalEffects:0});
 }
 {
  const {ledger,o}=setup(),journal=join(temp,"fault-global-journal");mkdirSync(journal);globalClear(journal);
  let x=journalStep({job,observation:o,mode:"simulation",now,journalDir:journal,expectedStateSha256:"absent"});
  x=journalStep({job,observation:o,mode:"simulation",now,journalDir:journal,expectedStateSha256:x.stateSha256});
  assert.equal(x.state.phase,"roster-cas-pending");assert.equal(x.action.externalExecutionAllowed,false);
  // Even an unrelated currently unoccupied group would prepare against the
  // unchanged bytes; the global coordinator must refuse to start it.
  const unrelated=select(raw,sha(raw),parsed.selected[1].claimId);assert.notEqual(unrelated.taskId,job.taskId);assert.equal(prepare(unrelated,observation(unrelated,ledger),{mode:"simulation",now}).state.phase,"prepared");
  assert.throws(()=>globalClear(journal),/unresolved journal/);
  o.receipt={taskId:job.taskId,actionId:x.action.actionId,side:"roster",status:"unknown",evidenceSha256:simulationProof,observedAt:at};
  x=journalStep({job,observation:o,mode:"simulation",now,journalDir:journal,expectedStateSha256:x.stateSha256});assert.equal(x.state.phase,"needs-reconciliation");assert.equal(x.action.sideEffect,false);
  assert.throws(()=>globalClear(journal),/unresolved journal/);cases.push({name:"global-unresolved-journal-blocks-unrelated-group",result:"blocked-before-replan-and-before-next-cas",mockCsvPatches:0,mockSends:0,externalEffects:0});
 }
 return cases;
}
export function executorSmoke(root,temp,originalRaw){
 const original=JSON.parse(originalRaw);noActual(original);assert.equal(original.selected.length,9);
 const ledger=initial(root,original.refs),occupancy=JSON.parse(readFileSync(join(root,occupancyPath))),refs=ledger.refs;
 const baseline=plan(plannerArgs(root,refs,occupancy,ledger));assert.deepEqual(baseline,original,"pure planner and actual CLI differ on same pinned inputs");
 const initialJobs=new Map(original.selected.map(g=>[g.unitKey,select(originalRaw,sha(originalRaw),g.claimId)]));
 const cases=negativeCases(root,temp,originalRaw,original),journal=join(temp,"journal");mkdirSync(journal);const results=[],remain=original.selected.map(g=>g.unitKey);
 let current=baseline,priorPlanRaw=originalRaw;const staleControls=[];
 while(remain.length){
  globalClear(journal);noActual(current);const g=current.selected.find(x=>x.unitKey===remain[0]);assert.ok(g,`fresh proposal missing ${remain[0]}`);
  const job=select(priorPlanRaw,sha(priorPlanRaw),g.claimId),old=initialJobs.get(job.unitKey);assert.equal(job.taskId,old.taskId,"scope task ID changed across replan");
  results.push(complete(job,ledger,journal));remain.shift();
  globalClear(journal);if(!remain.length)break;
  const oldNext=initialJobs.get(remain[0]);assert.throws(()=>prepare(oldNext,observation(oldNext,ledger),{mode:"simulation",now}),/latest refs or whole-page rows changed; replan/);staleControls.push({unitKey:oldNext.unitKey,staleClaimRejected:true,externalEffects:0});
  occupancy.refs.roster=ledger.refs.roster.ref;occupancy.refs.handoff=ledger.refs.handoff.ref;
  occupancy.jobs.push({id:"mock-completed-"+job.taskId,lane:job.lane,state:"completed",canSend:false,unitKeys:[job.unitKey],refs:[]});
  const cap=occupancy.lanes[job.lane];cap.maxGroups--;cap.maxVersions-=job.versions.length;
  let n=Number(cap.claimState.match(/\d+/)[0]);const used=new Set(rows("roster",ledger.files.roster).filter(r=>r.proposed_lane===job.lane).map(r=>r.claim_state));do{n++;cap.claimState="claimed-batch-"+String(n).padStart(2,"0");}while(used.has(cap.claimState));
  ledger.refs.occupancy={sha256:sha(JSON.stringify(occupancy))};current=plan(plannerArgs(root,ledger.refs,occupancy,ledger));priorPlanRaw=planBytes(current);
 }
 assert.equal(results.length,9);assert.equal(new Set(results.map(x=>x.taskId)).size,9);assert.ok(results.every(x=>x.externalEffects===0));
 assert.equal(results.reduce((n,x)=>n+x.scope.length,0),15);assert.equal(staleControls.length,8);
 return {mode:"offline-simulation-only",initialPlanSha256:sha(originalRaw),initialScopes:9,scopeVersions:15,mockCsvPatches:18,mockSends:9,actualWrites:0,actualSends:0,stalePlanRejections:staleControls,negativeCases:cases,results};
}
