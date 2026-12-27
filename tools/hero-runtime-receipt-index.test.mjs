import test from "node:test";
import assert from "node:assert/strict";
import {digest,indexCoverage,parseRouteOnly} from "./hero-runtime-receipt-index.mjs";
const bytes=x=>Buffer.from(JSON.stringify(x)),commit="a".repeat(40),tree="f".repeat(40),key="msgs-1-classic",id="sk-2",mode="identity-pilot-1-5-"+key;
const registry=[{versionKey:key,mode,name:"fixture",faction:"魏",revision:1,skills:[id]}];
const declaration={versionKey:key,mode,skills:[id],verification:{moves:4},acceptance:{skills:{[id]:{source:"printed",branches:["first"],unobserved:["later"]}},subtitles:[{address:"printed/skill/sk-2/first",line:"private-test-caption-do-not-output"},{address:"printed/skill/sk-2/later"},{address:"hero/intro/-/base"}]}};
const fixture={versionKey:key,displayName:"fixture",faction:"魏",mode,commit,accepted:false,playback:"unverified",lean:"accepted",restore:"equal",branches:[{id,actual:["first"],count:1,silentQuery:false}],games:[{seed:1,policy:0,moves:4,result:"fixture",saveSha256:"b".repeat(64),traceSha256:"c".repeat(64),resumeAt:{revision:3,sequence:2},events:[{skill:id,source:"printed",branch:"first",clip:"missing",seq:2,at:3}]}],missingClips:1,review:declaration.acceptance};
const delivery=new Map([[key,bytes({versionKey:key,skills:[{skillId:id,revision:7}],voice:[{subtitle:"private-test-caption-do-not-output"}]})]]);
const opt=()=>({candidate:commit,candidateTree:tree,registry,integration:new Map([[key,bytes(declaration)]]),delivery,receipts:new Map()});
const pinned=(r=fixture)=>{
 const raw=bytes(r),manifestBytes=bytes({schema:"opensha-runtime-report-manifest/1",candidateCommit:commit,candidateTree:tree,executionCommit:commit,executionTree:tree,runId:"123",entries:[{versionKey:key,sha256:digest(raw)}]});
 return {...opt(),receipts:new Map([[key,raw]]),manifestBytes,manifestSha256:digest(manifestBytes)};
};
test("missing retained artifacts do not imply no work and never pass",()=>{
 const o=indexCoverage(opt());assert.equal(o.rows[0].runtime.state,"missing");assert.equal(o.rows[0].integration.state,"declared-only");assert.equal(o.summary.formalAccepted,0);assert.equal(o.rows[0].delivery.state,"exact-candidate-file");
 assert.ok(!JSON.stringify(o).includes("private-test-caption-do-not-output"));
});
test("structural digest-bound fixture only indexes accurate current scope, not actual audio or formal approval",()=>{
 const o=indexCoverage(pinned());assert.equal(o.rows[0].runtime.state,"digest-bound-report");
 assert.equal(o.rows[0].runtime.publicEvents,1);assert.deepEqual(o.rows[0].runtime.coverage[0].missingDeclaredBranches,["later"]);
 assert.equal(o.rows[0].runtime.missingCatalog,1);assert.equal(o.rows[0].actualPlayback,"unverified");assert.equal(o.rows[0].formalAcceptance,false);
});
test("unpinned, stale, wrong digest, missing, reused or wrong-source branch proof cannot fill coverage",()=>{
 const o=opt();o.receipts.set(key,bytes(fixture));assert.equal(indexCoverage(o).rows[0].runtime.state,"unpinned");
 assert.equal(indexCoverage(pinned({...fixture,commit:"d".repeat(40)})).rows[0].runtime.state,"stale");
 const mismatch=pinned();mismatch.receipts.set(key,bytes({...fixture,missingClips:0}));assert.equal(indexCoverage(mismatch).rows[0].runtime.state,"invalid");
 const missing=pinned();missing.receipts.clear();assert.equal(indexCoverage(missing).rows[0].runtime.state,"missing");
 for(const mutate of [r=>r.games[0].events[0].source="wrong",r=>r.games[0].events[0].branch="later",r=>r.games[0].events.push({...r.games[0].events[0]}),r=>r.branches[0].actual=["wrong"],r=>r.playback="played",r=>r.games[0].traceSha256="wrong"]){
   const r=structuredClone(fixture);mutate(r);const x=indexCoverage(pinned(r));assert.equal(x.rows[0].runtime.state,"invalid");assert.equal(x.summary.runtimeDigestBound,0);
 }
});
test("route-only mock metadata does not promote missing runtime receipt; other-candidate remains explicit",()=>{
 const raw=bytes({actualAudio:false,productionApproved:0,rows:[{key,skill:id,origin:"printed",branch:"first",seq:2,step:3,hostTickets:1,prefixSha:"1".repeat(64),resultSha:"2".repeat(64),actualAudio:false}]});
 const routeOnly=parseRouteOnly(raw,{expectedSha:digest(raw),candidateCommit:"e".repeat(40)});
 const o=indexCoverage({...opt(),routeOnly});assert.equal(o.rows[0].routeOnly.scope,"other-candidate-route-only");assert.equal(o.rows[0].runtime.state,"missing");assert.equal(o.rows[0].routeOnly.anchors[0].declaredCue,true);assert.equal(o.summary.formalAccepted,0);
 assert.throws(()=>parseRouteOnly(raw,{expectedSha:"0".repeat(64),candidateCommit:commit}),/digest/);
});

test("execution SHA alias requires same actual tree in separately pinned manifest; structural only",()=>{
 const alias="d".repeat(40),raw=bytes({...fixture,commit:alias}),manifest={schema:"opensha-runtime-report-manifest/1",candidateCommit:commit,candidateTree:tree,executionCommit:alias,executionTree:tree,runId:"123",entries:[{versionKey:key,sha256:digest(raw)}]};
 const m=bytes(manifest),base={...opt(),receipts:new Map([[key,raw]]),manifestBytes:m,manifestSha256:digest(m)};
 const x=indexCoverage(base);assert.equal(x.rows[0].runtime.state,"digest-bound-report");assert.equal(x.execution.commit,alias);assert.equal(x.summary.formalAccepted,0);
 const wrong=bytes({...manifest,executionTree:"3".repeat(40)});assert.throws(()=>indexCoverage({...base,manifestBytes:wrong,manifestSha256:digest(wrong)}),/scope\/tree/);
 const r=bytes({...fixture,commit:undefined}),mp=bytes({...manifest,entries:[{versionKey:key,sha256:digest(r)}]});
 assert.equal(indexCoverage({...base,receipts:new Map([[key,r]]),manifestBytes:mp,manifestSha256:digest(mp)}).rows[0].runtime.state,"invalid");
});

test("historical integration schema remains exact version summary, not fabricated branch evidence",()=>{
 const a={...declaration,sourceRevision:7,verification:{executedCommit:"d".repeat(40),runs:[{}]},acceptance:{voice:{playback:"unverified",approvedRecording:null}}};
 const x=indexCoverage({...opt(),integration:new Map([[key,bytes(a)]])});
 assert.equal(x.rows[0].integration.state,"historical-summary-only");assert.equal(x.rows[0].integration.historicalSummary.sourceRevision,"7");
 assert.equal(x.rows[0].runtime.state,"missing");assert.equal(x.rows[0].integration.publicCueAddresses.length,0);assert.equal(x.summary.historicalSummaryOnly,1);
});
