"use strict";
const test=require("node:test"),a=require("node:assert/strict"),{generateKeyPairSync,sign}=require("node:crypto"),fs=require("node:fs");
const {canonical,idOf,sha,taskInventory,evaluate,buildQueue,visual}=require("./noname-portrait-queue.cjs");
const commit="1".repeat(40),blob="2".repeat(40),ref="a".repeat(64),candidate="b".repeat(64),doc="c".repeat(64),style={version:"studio-2026-v1",specSha256:"d".repeat(64),profileId:"opensha-studio-alpha-1024x1536-112x160"};
const roles=["rights","reference","producer","geometry","reviewer","distribution"],stages=["reference-rights","reference-hash","artifact","geometry","visual-review","distribution-rights"];
const policy={schema:"opensha-portrait-trust/1",style,signers:{}},privateKeys={};
for(const role of roles){const {publicKey,privateKey}=generateKeyPairSync("ed25519");privateKeys[role]=privateKey;policy.signers[role]={role,principal:"independent-"+role,publicKey:publicKey.export({format:"pem",type:"spki"})};}
const journal=events=>({schema:"opensha-portrait-evidence-journal/1",events});
function inventories(n,missing=0){
 const characters=[],rows=[];
 for(let i=0;i<n;i++){const characterId="id"+i,characterPack="pack"+i%7,canonicalId=characterPack+"/"+characterId;characters.push({package:characterPack,internalId:characterId,canonicalId});const present=i>=missing;rows.push({characterPack,characterId,sourceCommit:commit,noSkin:true,state:present?"static-reference-path":"missing-base-image",candidatePath:"apps/core/image/character/shared.jpg",pathPresent:present,assetBlobSha:present?blob:null});}
 return [{schema:"opensha-noname-portrait-metadata/1",sourceCommit:commit,rows},{schema:"opensha-noname-registry/1",upstream:{commit},characters}];
}
function event(t,stage,predecessor,payload,attempt=1,verdict="pass",signer=roles[stage]){
 const body={schema:"opensha-portrait-event/1",taskKey:t.taskKey,stage:stages[stage],attempt,verdict,signer,predecessor,payload};
 return {...body,signature:sign(null,Buffer.from(canonical(body)),privateKeys[signer]).toString("base64")};
}
function evidence(t){
 const geometry={sourceCommit:t.sourceCommit,characterPack:t.characterPack,characterId:t.characterId,referencePath:t.referencePath,referenceBlobSha:t.referenceBlobSha,referenceSha256:ref,candidateSha256:candidate,profileId:t.profileId,status:"geometry-pass-visual-pending",geometryAccepted:true,formalAcceptance:false,syntheticFixture:false,localReferenceReviewAllowed:true,localOutputReviewAllowed:true,referenceAuthorizationId:"ref-grant",outputAuthorizationId:"out-grant",candidateDimensions:[1024,1536],slot:[112,160]};
 const review={sourceCommit:t.sourceCommit,characterPack:t.characterPack,characterId:t.characterId,referenceBlobSha:t.referenceBlobSha,referenceSha256:ref,candidateSha256:candidate,profileId:t.profileId,slot:[112,160],visualVerdict:"reviewed-pass",reviewerId:"reviewer",reviewedAt:"2026-12-28T00:00:00Z",checks:Object.fromEntries(visual.map(k=>[k,"pass"]))};
 const p=[{grantId:"ref-grant",scope:"local-reference-and-style-adaptation",grantDocumentSha256:doc},{referenceBlobSha:t.referenceBlobSha,referenceSha256:ref,referenceGrantId:"ref-grant",actualLocalReferenceVerified:true},{referenceSha256:ref,candidateSha256:candidate,styleSpecSha256:t.styleSpecSha256,actualCandidateCreated:true},{receipt:geometry},{receipt:review,geometryReceiptSha256:idOf(geometry)},{scope:"distribute-derived-portrait",grantId:"dist-grant",grantDocumentSha256:doc,referenceSha256:ref,candidateSha256:candidate,visualReceiptSha256:idOf(review),referenceAdaptationRedistributionCovered:true}];
 let prior=null;return p.map((payload,i)=>{const e=event(t,i,prior,payload);prior=idOf(e);return e;});
}
test("700+ and 2589 tasks, deterministic input reordering, shared path isolation, no default approval",()=>{
 for(const n of [701,2589]){
 const [index,registry]=inventories(n,31),tasks=taskInventory(index,registry,style);a.equal(new Set(tasks.map(t=>t.taskKey)).size,n);
 a.deepEqual(tasks,taskInventory({...index,rows:index.rows.slice().reverse()},{...registry,characters:registry.characters.slice().reverse()},style));
 const result=evaluate(tasks,journal([]),policy);a.equal(result.counts["hold-missing-source"],31);a.equal(result.counts["hold-reference-rights"],n-31);a.equal(result.formalHeroAcceptances,0);
 }
});
test("distinct identity, pinned source and style; exact ID rejects duplicates",()=>{
 const [i,r]=inventories(4),t=taskInventory(i,r,style);
 a.equal(t[0].referencePath,t[1].referencePath);a.notEqual(t[0].taskKey,t[1].taskKey);
 a.notEqual(t[0].taskKey,taskInventory(i,r,{...style,version:"v2"})[0].taskKey);
 a.throws(()=>taskInventory({...i,rows:[...i.rows,i.rows[0]]},r,style),/identity/);
 a.throws(()=>taskInventory(i,{...r,characters:r.characters.slice(1)},style),/identity/);
});
test("independently signed synthetic structure fixtures complete only their own row, resume and dedup stable",()=>{
 const tasks=taskInventory(...inventories(3),style),events=evidence(tasks[0]),p=evaluate(tasks,journal(events.slice(0,3)),policy);
 a.equal(p.rows[0].status,"hold-geometry");a.equal(p.rows[0].candidateSha256,candidate);
 const result=evaluate(tasks,journal(events),policy);a.equal(result.rows[0].portraitEvidenceReady,true);a.equal(result.formalHeroAcceptances,0);a.equal(result.rows[1].portraitEvidenceReady,false);
 a.deepEqual(result,evaluate(tasks,journal([events[0],...events,events[5]]),policy));
});
test("forged signature, cross-hero, skipped stage, wrong hash, self reviewer, synthetic geometry rejected",()=>{
 const tasks=taskInventory(...inventories(2),style),es=evidence(tasks[0]),evalEvents=events=>evaluate(tasks,journal(events),policy);
 a.throws(()=>evalEvents([{...es[0],signature:"Zm9yZ2Vk"}]),/signature/);
 a.throws(()=>evalEvents([{...es[0],taskKey:tasks[1].taskKey}]),/signature/);
 a.throws(()=>evalEvents([es[1]]),/role signature|out-of-order/);
 const stage4=event(tasks[0],3,idOf(es[2]),{receipt:{...es[3].payload.receipt,candidateSha256:"f".repeat(64)}});
 a.throws(()=>evalEvents([...es.slice(0,3),stage4]),/geometry/);
 const synth=event(tasks[0],3,idOf(es[2]),{receipt:{...es[3].payload.receipt,syntheticFixture:true}});
 a.throws(()=>evalEvents([...es.slice(0,3),synth]),/geometry/);
 const self=event(tasks[0],4,idOf(es[3]),{...es[4].payload,receipt:{...es[4].payload.receipt,reviewerId:"producer"}});
 a.throws(()=>evalEvents([...es.slice(0,4),self]),/self review/);
 const bad=event(tasks[0],4,idOf(es[3]),{...es[4].payload,receipt:{...es[4].payload.receipt,checks:{...es[4].payload.receipt.checks,pose:"unverified"}}});
 a.throws(()=>evalEvents([...es.slice(0,4),bad]),/visual checks/);
 const scope=event(tasks[0],5,idOf(es[4]),{...es[5].payload,referenceAdaptationRedistributionCovered:false});
 a.throws(()=>evalEvents([...es.slice(0,5),scope]),/distribution grant/);
 a.throws(()=>evaluate(tasks,journal(es),{...policy,signers:{...policy.signers,reviewer:{...policy.signers.reviewer,publicKey:policy.signers.producer.publicKey}}}),/key reuse/);
});
test("manual failure bounded, signed rework archives old artifact evidence, stale suffix not accepted",()=>{
 const tasks=taskInventory(...inventories(2),style),t=tasks[0],es=evidence(t),failed=event(t,3,idOf(es[2]),{reasonCode:"crop-failed"},1,"fail");
 const prefix=[...es.slice(0,3),failed];const hold=evaluate(tasks,journal(prefix),policy).rows[0];
 a.equal(hold.status,"hold-failed-geometry");a.equal(hold.automaticDispatchAllowed,false);a.equal(hold.manualAttemptRemaining,2);
 const rework=event(t,3,idOf(failed),{reasonCode:"replace-failed-candidate"},2,"rework-artifact");
 const resumed=evaluate(tasks,journal([...prefix,rework]),policy).rows[0];a.equal(resumed.nextStage,"artifact");a.equal(resumed.candidateSha256,null);a.equal(resumed.superseded.length,1);a.equal(resumed.failures.length,1);
 a.throws(()=>evaluate(tasks,journal([...prefix,rework,es[3]]),policy),/role signature|out-of-order/);
 const retries=[failed];for(let n=2;n<=4;n++)retries.push(event(t,3,idOf(retries.at(-1)),{reasonCode:"crop-failed"},n,"fail"));
 a.throws(()=>evaluate(tasks,journal([...es.slice(0,3),...retries]),policy),/attempt limit/);
});
test("separate caller digests protect inventory, trust policy and journal against replacement",()=>{
 const [i,r]=inventories(1),raw=v=>Buffer.from(JSON.stringify(v));const e={};
 for(const [name,v] of [["index",i],["registry",r],["policy",policy],["journal",journal([])]]){e[name+"Bytes"]=raw(v);e[name+"Sha256"]=sha(e[name+"Bytes"]);}
 a.equal(buildQueue(e).rows.length,1);a.throws(()=>buildQueue({...e,journalBytes:raw(journal([{bad:true}]))}),/digest mismatch/);
 a.throws(()=>buildQueue({...e,policyBytes:raw({...policy,signers:{}})}),/digest mismatch/);
});
if(process.env.ACTUAL_PORTRAIT_INDEX&&process.env.ACTUAL_CANONICAL_REGISTRY){
 test("actual full 2589 metadata inventory and deterministic 701 subset",()=>{
 const i=JSON.parse(fs.readFileSync(process.env.ACTUAL_PORTRAIT_INDEX)),r=JSON.parse(fs.readFileSync(process.env.ACTUAL_CANONICAL_REGISTRY));
 const before=performance.now(),tasks=taskInventory(i,r,style),empty=journal([]),q=evaluate(tasks,empty,{...policy,signers:{}});
 a.equal(tasks.length,2589);a.equal(new Set(tasks.map(t=>t.taskKey)).size,2589);a.equal(q.counts["hold-missing-source"],31);a.equal(q.counts["hold-reference-rights"],2558);
 const t2=taskInventory({...i,rows:i.rows.slice().reverse()},{...r,characters:r.characters.slice().reverse()},style);a.deepEqual(q,evaluate(t2,empty,{...policy,signers:{}}));
 const selected=i.rows.slice(0,701),selectedIds=new Set(selected.map(x=>JSON.stringify([x.characterPack,x.characterId]))),part=r.characters.filter(x=>selectedIds.has(JSON.stringify([x.package,x.internalId])));
 const subset=taskInventory({...i,rows:selected},{...r,characters:part},style);a.equal(subset.length,701);a.equal(new Set(subset.map(t=>t.taskKey)).size,701);
 console.log(JSON.stringify({actual:tasks.length,subset:701,counts:q.counts,sourceCommit:i.sourceCommit,queueDigest:idOf(q),durationMs:Math.round(performance.now()-before),assetReads:q.actualAssetReads,formalHeroAcceptances:q.formalHeroAcceptances}));
 });
}
