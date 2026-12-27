// Incremental source refresh, not a live occupancy check or execution.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {pins} from "./dispatch.mjs";
import {select} from "../hero-dispatch-executor/index.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
const newestCoord="1e7232d5b5b0aca2638434ebf04288ca5f8de5e5",newestHandoff="888bbedfd7ab42688a16aceb40cdf5e63a6edca8",oldStage2="9cbc0516533fd1df0d98485d14299376e10ac1cf";
const p61="65f039742f8de9929302607dd711c85a4a1025d7",p68="8f5aaa04243b0adf2a0984d76c307d5eb45b95cb";
const sha=b=>createHash("sha256").update(b).digest("hex"),git=(...a)=>execFileSync("git",["-C",root,...a],{maxBuffer:64*1024*1024});
const read=(ref,path)=>git("show",ref+":"+path);
function run(file,args,want=0){const r=spawnSync(process.execPath,[resolve(root,file),...args],{cwd:root,maxBuffer:64*1024*1024,timeout:300000});if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,want,r.stderr.toString().slice(0,600));if(want===2){assert.equal(r.stdout.length,0);return {stderr:r.stderr.toString()};}return r.stdout;}
const planArgs=(ref,occupancy)=>["--root",root,"--coord-ref",ref,"--handoff-ref",pins.handoff,"--gate-ref",pins.gate,"--gate-root",root,"--occupancy",occupancy,"--replay-snapshot","--simulate"];
function prune(v,counter,trail=[]){if(Array.isArray(v))return v.map((x,i)=>prune(x,counter,[...trail,i]));if(v&&typeof v==="object"){const out={};for(const [k,x] of Object.entries(v)){
 if(k==="alternatePublicSourceCheck"){assert(/^lanes\.H[1-4]\.\d+\.\d+$/.test(trail.join("."))&&x&&typeof x==="object"&&!Array.isArray(x));counter.count++;continue;}
 if(k==="alternateSourceCheck"){assert.equal(trail.join("."),"sourceQualification");assert.equal(typeof x,"string");counter.summary++;continue;}
 out[k]=prune(x,counter,[...trail,k]);}return out;}return v;}
function forbidReceipt(raw,tmp){const fake=join(tmp,"producer-not-pilot-index.json");writeFileSync(fake,raw);const r=run("tools/hero-rework/index.mjs",["--root",root,"--candidate","5ef88e2beca6aa18fc5aafda52b66f092a15cf87","--roster",join(root,"tools/hero-rework/fixtures/identity-roster.csv"),"--roster-sha","b86adc6f2050df4b306af989c194551f5b8fd9411d8dd41595470840a4298d42","--pilot-index",fake,"--pilot-index-sha",sha(raw)],2);assert.match(r.stderr,/pilot index binding/);}
export function main(argv=[]){assert.equal(argv.length,0,"read-only source refresh accepts no actual execution options");const status=()=>git("status","--porcelain=v1","--untracked-files=all"),before=status(),tmp=mkdtempSync(join(tmpdir(),"opensha-latest-readonly-"));
 try{
  const oldReceipt=JSON.parse(read(oldStage2,"tools/hero-production-smoke/stage2-receipt.json"));assert.equal(oldReceipt.service.actualSends,0);assert.equal(oldReceipt.service.formalComplete,0);
  const queuePaths=["docs/tasks/hero-bundles/next-resume/20261228-preflight.json","docs/tasks/hero-bundles/next-resume/20261228-preflight-batch02.json","docs/tasks/hero-bundles/next-resume/20261228-preflight-batch03.json"];
  const changed=git("diff","--name-only",pins.coord,newestCoord).toString().trim().split("\n");assert.deepEqual(changed.slice().sort(),queuePaths.slice().sort());
  assert.ok(read(pins.coord,"docs/tasks/hero-bundles/roster.csv").equals(read(newestCoord,"docs/tasks/hero-bundles/roster.csv")));
  const queues=queuePaths.map(path=>{const a=read(pins.coord,path),b=read(newestCoord,path),old={count:0,summary:0},fresh={count:0,summary:0};assert.deepEqual(prune(JSON.parse(a),old),prune(JSON.parse(b),fresh),"other queue fields changed: "+path);assert.ok(fresh.count>old.count);return {path,oldSha:sha(a),newSha:sha(b),alternatePublicSourceChecksAdded:fresh.count-old.count,sourceSummaryAdded:fresh.summary-old.summary};});
  assert.deepEqual(queues.map(q=>q.alternatePublicSourceChecksAdded),[1,3,9]);assert.deepEqual(queues.map(q=>q.sourceSummaryAdded),[1,1,1]);
  const fixture=join(root,"tools/hero-dispatch/occupancy-20261227-2311.json"),prior=JSON.parse(readFileSync(fixture));assert.equal(prior.admission,"blocked");const rebased=structuredClone(prior);rebased.refs.roster=newestCoord;rebased.note+=" Offline historical metadata-only source rebind; NOT new live occupancy/admission.";const copy=join(tmp,"rebound-offline.json");writeFileSync(copy,JSON.stringify(rebased));
  const oldRaw=run("tools/hero-dispatch/index.mjs",planArgs(pins.coord,fixture)),newRaw=run("tools/hero-dispatch/index.mjs",planArgs(newestCoord,copy)),a=JSON.parse(oldRaw),b=JSON.parse(newRaw);assert.equal(sha(oldRaw),"e92bbfc61123bde4a1ba81ae21ebbe4fca4444fba336af0803de087c6bf23b8d");
  assert.deepEqual(b.counts,a.counts);assert.equal(b.counts.candidates,47);assert.equal(b.counts.rejected,13);assert.equal(b.counts.dispatchable,0);assert.equal(b.occupancy.actualSendAllowed,false);assert.ok(b.selected.every(x=>!x.dispatchable&&x.formalAcceptance===false));
  const scopes=a.selected.map((old,i)=>{const fresh=b.selected[i];assert.equal(fresh.unitKey,old.unitKey);assert.deepEqual(fresh.atomic.versionKeys,old.atomic.versionKeys);const x=select(oldRaw,sha(oldRaw),old.claimId),y=select(newRaw,sha(newRaw),fresh.claimId);assert.equal(x.taskId,y.taskId);assert.notEqual(x.claimId,y.claimId);return {unitKey:old.unitKey,stableTaskId:x.taskId,oldClaimId:x.claimId,newClaimId:y.claimId};});
  assert.deepEqual(b.rejected.map(x=>[x.unitKey,x.reasons]),a.rejected.map(x=>[x.unitKey,x.reasons]));
  // Exact current handoff source only, previous stage-two driver remains pinned
  // to its own commit and is not re-labelled as current source proof.
  for(const path of ["tools/hero-production-handoff/index.mjs","tools/hero-production-handoff/discover.mjs"])assert.ok(readFileSync(join(root,path)).equals(read(newestHandoff,path)));
  const h67raw=run("tools/hero-production-handoff/index.mjs",["--root",root,"--manifest",join(root,"tools/hero-production-handoff/h4b-03.json")]);const h61raw=run("tools/hero-production-handoff/discover.mjs",["--root",root,"--production",p61,"--report","docs/tasks/hero-bundles/H4-02B.md"]),h68raw=run("tools/hero-production-handoff/discover.mjs",["--root",root,"--production",p68,"--report","docs/tasks/hero-bundles/Qingjian-compulsory.md","--slice"]);
  const h67=JSON.parse(h67raw),h61=JSON.parse(h61raw),h68=JSON.parse(h68raw);
  assert.equal(h67.rows.length,3);assert.equal(h61.rows.length,3);assert.equal(h68.rows.length,1);for(const h of [h67,h61,h68]){assert.equal(h.schema,"opensha-hero-production-handoff/1");assert.equal(h.formalComplete,0);assert.ok(h.rows.every(x=>x.accepted===false));}
  const held=h61.rows.filter(x=>x.disposition.startsWith("hold-source-unverified"));assert.equal(held.length,1);assert.equal(held[0].name,"郝昭");assert.equal(h68.rows[0].versionKey,"msgs-13676-classic");assert.equal(h68.rows[0].replay.moves,727);assert.equal(h68.rows[0].replay.matches,4);assert.equal(h68.rows[0].replay.negativeCases,7);assert.match(h68.purpose,/NOT entire hero receipt/);
  for(const raw of [h61raw,h68raw])forbidReceipt(raw,tmp);
  assert.ok(status().equals(before),"readonly increment modified repository");
  const out={schema:"opensha-production-latest-readonly/1",priorStage2:{commit:oldStage2,outputSha256:oldReceipt.outputSha256,preserved:true},coord:{old:pins.coord,new:newestCoord,queues,rosterUnchanged:true,priorAdmission:"blocked historical snapshot only",newActualAdmission:"not-queried",counts:b.counts,scopes},handoff:{source:newestHandoff,oldH4B:{sha256:sha(h67raw),formalComplete:0,rows:h67.rows.map(x=>({versionKey:x.versionKey,kind:x.replay.kind,accepted:x.accepted}))},patches61:{sha256:sha(h61raw),rows:h61.rows.map(x=>({versionKey:x.versionKey,name:x.name,disposition:x.disposition,accepted:x.accepted,reportedEvidence:x.reportedEvidence})),pending:h61.pending},slice68:{sha256:sha(h68raw),versionKey:h68.rows[0].versionKey,moves:727,matches:4,negativeCases:7,accepted:false,scope:"skill slice only"},producerOutputsDeniedByRework:true},service:{actualAdmission:"not-queried",actualSends:0,actualWrites:0,formalComplete:0}};
  console.log(JSON.stringify(out,null,2));return out;
 }finally{rmSync(tmp,{recursive:true,force:true});}}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.stack??String(e));process.exitCode=1;}}
