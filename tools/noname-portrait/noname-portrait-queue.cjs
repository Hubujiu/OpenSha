"use strict";
// SPDX-License-Identifier: GPL-3.0-only
// No assets read or written. An independent trusted journal is required.
const fs=require("node:fs"),{createHash,createPublicKey,verify}=require("node:crypto");
const stages=["reference-rights","reference-hash","artifact","geometry","visual-review","distribution-rights"];
const roles=["rights","reference","producer","geometry","reviewer","distribution"];
const visual=["subjectIdentity","pose","clothing","props","background","styleConsistency","composition","anatomy","visibleCrop"];
const commit=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=512&&!/[\u0000-\u001f]/.test(x);
const ck=(p,id)=>JSON.stringify([p,id]);
function canonical(v){
 if(v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(v&&typeof v==="object"&&Object.getPrototypeOf(v)===Object.prototype)return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
 throw Error("Noncanonical evidence data");
}
const sha=b=>createHash("sha256").update(b).digest("hex");
const idOf=v=>sha(canonical(v));
function pinned(bytes,expected){if(!digest(expected)||sha(bytes)!==expected)throw Error("External input digest mismatch");return JSON.parse(bytes);}
function requireThat(test,msg){if(!test)throw Error(msg);}
function taskInventory(index,registry,style){
 requireThat(index?.schema==="opensha-noname-portrait-metadata/1"&&registry?.schema==="opensha-noname-registry/1"&&commit(index.sourceCommit)&&index.sourceCommit===registry.upstream?.commit,"source/schema mismatch");
 requireThat(token(style?.version)&&digest(style?.specSha256)&&["opensha-studio-alpha-1024x1536-112x160","opensha-full-card-1024x1536-112x160"].includes(style.profileId),"invalid pinned style/version");
 requireThat(Array.isArray(registry.characters)&&Array.isArray(index.rows),"missing inventories");
 const ids=new Map(),keys=new Set();
 for(const r of registry.characters){const k=ck(r.package,r.internalId);requireThat(token(r.package)&&token(r.internalId)&&token(r.canonicalId)&&!ids.has(k)&&!keys.has(r.canonicalId),"duplicate or invalid canonical identity");ids.set(k,r.canonicalId);keys.add(r.canonicalId);}
 const seen=new Set(),tasks=[];
 for(const r of index.rows){
  const k=ck(r.characterPack,r.characterId),canonicalId=ids.get(k);
  requireThat(canonicalId&&!seen.has(k)&&r.sourceCommit===index.sourceCommit&&r.noSkin===true,"exact identity/source/no-skin mismatch");seen.add(k);
  const available=r.state==="static-reference-path"&&r.pathPresent===true&&typeof r.candidatePath==="string"&&/^apps\/core\/image\/character\/[^/\\]+\.(jpg|png)$/i.test(r.candidatePath)&&commit(r.assetBlobSha);
  requireThat(r.state!=="static-reference-path"||available,"invalid static reference row");
  const t={schema:"opensha-portrait-task/1",sourceCommit:index.sourceCommit,canonicalId,characterPack:r.characterPack,characterId:r.characterId,referencePath:available?r.candidatePath:null,referenceBlobSha:available?r.assetBlobSha:null,styleVersion:style.version,styleSpecSha256:style.specSha256,profileId:style.profileId,noSkin:true};
  tasks.push({...t,taskKey:idOf(t),sourceState:available?"reference-metadata-candidate":"hold-source-image-missing-or-unresolved"});
 }
 requireThat(seen.size===ids.size,"inventory missing canonical identity");
 return tasks.sort((a,b)=>a.taskKey<b.taskKey?-1:a.taskKey>b.taskKey?1:0);
}
function trustKeys(policy) {
 requireThat(policy?.schema==="opensha-portrait-trust/1"&&typeof policy.signers==="object"&&policy.signers!==null,"invalid external trust policy");
 const out=new Map(),fingerprints=new Set(),principals=new Set();
 for(const [name,v] of Object.entries(policy.signers)){
  requireThat(token(name)&&roles.includes(v.role)&&token(v.principal)&&typeof v.publicKey==="string"&&!principals.has(v.principal),"invalid/non-independent signer");
  const key=createPublicKey(v.publicKey),fp=sha(key.export({type:"spki",format:"der"}));
  requireThat(key.asymmetricKeyType==="ed25519"&&!fingerprints.has(fp),"role key reuse or invalid key");
  fingerprints.add(fp);principals.add(v.principal);out.set(name,{role:v.role,key});
 }
 return out;
}
function makeState(task){return {taskKey:task.taskKey,stageIndex:0,head:null,stageAttempt:0,status:task.sourceState.startsWith("hold")?"hold-missing-source":"hold-reference-rights",referenceSha256:null,candidateSha256:null,rightsGrant:null,outputGrant:null,producer:null,distributionGrant:null,geometryReceiptSha256:null,visualReceiptSha256:null,accepted:[],superseded:[],failures:[],artifactReworks:0};}
function validatePayload(task,s,p,stage){
 const strict=(b,m)=>requireThat(b,"evidence: "+m);
 if(stage===0){strict(token(p.grantId)&&p.scope==="local-reference-and-style-adaptation"&&digest(p.grantDocumentSha256),"reference grant/scope");s.rightsGrant=p.grantId;}
 if(stage===1){strict(p.referenceBlobSha===task.referenceBlobSha&&digest(p.referenceSha256)&&p.referenceGrantId===s.rightsGrant&&p.actualLocalReferenceVerified===true,"exact physical reference");s.referenceSha256=p.referenceSha256;}
 if(stage===2){strict(p.referenceSha256===s.referenceSha256&&digest(p.candidateSha256)&&p.candidateSha256!==s.referenceSha256&&p.styleSpecSha256===task.styleSpecSha256&&p.actualCandidateCreated===true,"artifact binding");s.candidateSha256=p.candidateSha256;}
 if(stage===3){const r=p.receipt;
  strict(r&&r.sourceCommit===task.sourceCommit&&r.characterPack===task.characterPack&&r.characterId===task.characterId&&r.referenceBlobSha===task.referenceBlobSha&&r.referencePath===task.referencePath&&r.referenceSha256===s.referenceSha256&&r.candidateSha256===s.candidateSha256&&r.profileId===task.profileId&&r.status==="geometry-pass-visual-pending"&&r.geometryAccepted===true&&r.formalAcceptance===false&&r.syntheticFixture===false&&r.localReferenceReviewAllowed===true&&r.localOutputReviewAllowed===true&&r.referenceAuthorizationId===s.rightsGrant&&token(r.outputAuthorizationId)&&r.outputAuthorizationId!==s.rightsGrant&&canonical(r.candidateDimensions)==="[1024,1536]"&&canonical(r.slot)==="[112,160]","actual #179 geometry receipt");
  s.outputGrant=r.outputAuthorizationId;s.geometryReceiptSha256=idOf(r);
 }
 if(stage===4){const r=p.receipt;
  strict(r&&r.sourceCommit===task.sourceCommit&&r.characterPack===task.characterPack&&r.characterId===task.characterId&&r.referenceBlobSha===task.referenceBlobSha&&r.referenceSha256===s.referenceSha256&&r.candidateSha256===s.candidateSha256&&r.profileId===task.profileId&&r.visualVerdict==="reviewed-pass"&&token(r.reviewerId)&&token(r.reviewedAt)&&canonical(r.slot)==="[112,160]"&&r.checks&&visual.every(k=>r.checks[k]==="pass")&&p.geometryReceiptSha256===s.geometryReceiptSha256,"independent visual checks");
  s.visualReceiptSha256=idOf(r);
 }
 if(stage===5){strict(p.scope==="distribute-derived-portrait"&&token(p.grantId)&&p.grantId!==s.rightsGrant&&p.grantId!==s.outputGrant&&digest(p.grantDocumentSha256)&&p.referenceSha256===s.referenceSha256&&p.candidateSha256===s.candidateSha256&&p.visualReceiptSha256===s.visualReceiptSha256&&p.referenceAdaptationRedistributionCovered===true,"separate final distribution grant");s.distributionGrant=p.grantId;}
}
function evaluate(tasks,journal,policy){
 requireThat(journal?.schema==="opensha-portrait-evidence-journal/1"&&Array.isArray(journal.events),"invalid journal");
 const trust=trustKeys(policy),map=new Map(),events=new Map();
 for(const t of tasks){map.set(t.taskKey,{task:t,state:makeState(t)});}
 for(const e of journal.events){
  requireThat(e&&typeof e==="object"&&digest(e.taskKey)&&map.has(e.taskKey),"unknown task");
  const {signature,...body}=e;
  const eventId=idOf(e),duplicate=events.get(eventId);if(duplicate)continue;
  const row=map.get(e.taskKey),s=row.state,t=row.task,signer=trust.get(e.signer);
  requireThat(s.stageIndex<stages.length&&!t.sourceState.startsWith("hold"),"completed or unavailable source");
  const stage=s.stageIndex;
  requireThat(signer?.role===roles[stage]&&typeof signature==="string"&&verify(null,Buffer.from(canonical(body)),signer.key,Buffer.from(signature,"base64")),"untrusted or invalid role signature");
  requireThat(e.schema==="opensha-portrait-event/1"&&e.predecessor===s.head&&e.stage===stages[stage]&&e.attempt===s.stageAttempt+1&&e.attempt<=3&&["pass","fail","rework-artifact"].includes(e.verdict)&&e.payload&&typeof e.payload==="object","stale, out-of-order, or attempt limit");
  // Only signed manual follow-up may reopen; no automatic generation/read or retry on failure.
  if(e.verdict==="rework-artifact"){requireThat((stage===3||stage===4)&&s.status==="hold-failed-"+e.stage&&s.artifactReworks<2&&e.payload.reasonCode==="replace-failed-candidate","invalid manual rework");s.superseded.push(...s.accepted.splice(2));s.artifactReworks++;s.candidateSha256=null;s.geometryReceiptSha256=null;s.visualReceiptSha256=null;s.outputGrant=null;s.producer=null;s.stageIndex=2;s.stageAttempt=0;s.status="hold-artifact";}
  else if(e.verdict==="fail"){requireThat(token(e.payload.reasonCode)&&/^[a-z0-9-]+$/.test(e.payload.reasonCode),"invalid failure code");s.failures.push({stage:e.stage,attempt:e.attempt,reasonCode:e.payload.reasonCode,eventId});s.status="hold-failed-"+e.stage;s.stageAttempt=e.attempt;}
  else{validatePayload(t,s,e.payload,stage);if(stage===2)s.producer=e.signer;if(stage===4)requireThat(e.payload.receipt.reviewerId===e.signer&&s.producer!==e.signer,"self review");s.accepted.push({stage:e.stage,eventId,signer:e.signer});s.stageIndex++;s.stageAttempt=0;s.status=s.stageIndex===stages.length?"portrait-evidence-ready":"hold-"+stages[s.stageIndex];}
  s.head=eventId;events.set(eventId,true);
 }
 const rows=[...map.values()].map(({task,state:s})=>({...task,...s,nextStage:stages[s.stageIndex]??null,manualAttemptRemaining:s.status.startsWith("hold-failed")?3-s.stageAttempt:null,automaticDispatchAllowed:false,portraitEvidenceReady:s.stageIndex===stages.length,formalHeroAcceptance:false}));
 const counts={};for(const r of rows)counts[r.status]=(counts[r.status]??0)+1;
 return {schema:"opensha-portrait-queue/1",counts,rows,uniqueEvidenceEvents:events.size,automaticDispatchAllowed:false,actualAssetReads:0,formalHeroAcceptances:0};
}
function buildQueue({indexBytes,indexSha256,registryBytes,registrySha256,policyBytes,policySha256,journalBytes,journalSha256}) {
 const index=pinned(indexBytes,indexSha256),registry=pinned(registryBytes,registrySha256),policy=pinned(policyBytes,policySha256),journal=pinned(journalBytes,journalSha256);
 return {...evaluate(taskInventory(index,registry,policy.style),journal,policy),inputs:{indexSha256,registrySha256,policySha256,journalSha256},logicalScope:"metadata and independently signed evidence only; not a dispatch ledger"};
}
module.exports={canonical,idOf,sha,taskInventory,evaluate,buildQueue,visual};
if(require.main===module){
 const [indexFile,indexSha256,registryFile,registrySha256,policyFile,policySha256,journalFile,journalSha256,out]=process.argv.slice(2);
 requireThat(out,"Usage: portrait-queue.cjs INDEX SHA REGISTRY SHA TRUST SHA JOURNAL SHA OUTPUT");
 const q=buildQueue({indexBytes:fs.readFileSync(indexFile),indexSha256,registryBytes:fs.readFileSync(registryFile),registrySha256,policyBytes:fs.readFileSync(policyFile),policySha256,journalBytes:fs.readFileSync(journalFile),journalSha256});
 fs.writeFileSync(out,canonical(q)+"\n",{flag:"wx"});console.log(JSON.stringify({counts:q.counts,rows:q.rows.length,actualAssetReads:q.actualAssetReads,formalHeroAcceptances:q.formalHeroAcceptances,queueSha256:sha(canonical(q)+"\n")}));
}
