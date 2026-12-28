// Read-only coverage index for existing exact reportPilot records. Not a producer,
// proof engine, media verifier, or independent hero acceptance gate.
import {createHash,randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync,readdirSync,lstatSync,writeFileSync,existsSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const commit=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const token=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(x);
const keyOK=x=>typeof x==="string"&&/^msgs-[1-9][0-9]*-[a-z0-9][a-z0-9-]*$/.test(x);
const list=x=>Array.isArray(x)?x:[];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const distinct=x=>[...new Set(x)].sort();
const need=(ok,msg)=>{if(!ok)throw Error(msg);};
export const digest=b=>createHash("sha256").update(b).digest("hex");
function obj(bytes){return JSON.parse(Buffer.from(bytes).toString("utf8"));}
const digits=x=>typeof x==="string"&&/^[1-9]\d*$/.test(x);
const stampKeys=["candidateCommit","candidateTree","executionCommit","executionTree","runId","runAttempt","jobKey"];
const markerName=".opensha-report-attempt";
export function startFreshAttempt(dir,stamp){
 need(stampKeys.slice(0,4).every(k=>commit(stamp[k]))&&stamp.candidateTree===stamp.executionTree&&digits(stamp.runId)&&digits(stamp.runAttempt)&&token(stamp.jobKey),"invalid attempt identity");
 mkdirSync(dir); // Never reuse an existing directory, even if empty.
 const marker={schema:"opensha-report-attempt-start/1",...stamp,nonce:randomUUID()};
 writeFileSync(join(dir,markerName),JSON.stringify(marker)+"\n",{flag:"wx"});return marker;
}
export function freshAttemptMarker(dir,stamp){
 const p=join(dir,markerName);need(lstatSync(dir).isDirectory()&&lstatSync(p).isFile(),"attempt marker missing or unsafe");
 const raw=readFileSync(p),m=obj(raw),st=lstatSync(p);
 need(m.schema==="opensha-report-attempt-start/1"&&typeof m.nonce==="string"&&/^[0-9a-f-]{36}$/.test(m.nonce)&&stampKeys.every(k=>m[k]===stamp[k]),"attempt directory identity mismatch");
 for(const n of readdirSync(dir).filter(n=>n.endsWith(".json"))){
   const report=lstatSync(join(dir,n));need(report.isFile()&&report.mtimeMs>=st.mtimeMs,"report predates attempt start");
 }
 return digest(raw);
}
// Proof receipt is separately pinned by the coordinator from the exact GitHub
// attempt/job and that job's manifest-digest log. This validates identity,
// not the authenticity of a caller-created proof receipt.
export function matchProofAttempt(manifest,manifestSha256,proofBytes,proofSha256){
 if(!proofBytes)return {state:manifest?.schema==="opensha-runtime-report-manifest/2"?"attempt-unverified":"legacy-coverage-only"};
 need(manifest?.schema==="opensha-runtime-report-manifest/2","legacy manifest has no proof-attempt binding");
 need(hash(proofSha256)&&digest(proofBytes)===proofSha256,"proof receipt digest mismatch");
 const p=obj(proofBytes);
 need(p.schema==="opensha-observed-proof-job/1"&&digits(p.jobId)&&hash(p.proofLogSha256)&&p.conclusion==="success"&&p.proofStep==="success"&&p.manifestSha256===manifestSha256&&stampKeys.every(k=>p[k]===manifest[k]),"proof job/attempt/manifest mismatch");
 return {state:"proof-attempt-matched",runId:p.runId,runAttempt:p.runAttempt,jobId:p.jobId,proofReceiptSha256:proofSha256,proofLogSha256:p.proofLogSha256};
}

function safeAddress(key,address){
 const [sourceId,kind,skillId,branchId,...extra]=String(address??"").split("/");
 if(extra.length||!token(sourceId)||!token(branchId))return null;
 if(kind==="skill"&&token(skillId))return {versionKey:key,kind,sourceId,skillId,branchId};
 if(["intro","death","win","loss","draw"].includes(kind)&&sourceId==="hero"&&skillId==="-")return {versionKey:key,kind,sourceId,branchId};
 return null;
}
const addressKey=a=>JSON.stringify([a?.versionKey,a?.sourceId,a?.kind,a?.skillId??"",a?.branchId]);
function declared(reg,record,candidate){
 const gaps=[],a=record?.acceptance,ids=reg.skills;
 if(!record)return {state:"not-in-candidate",publicCues:[],skills:ids.map(id=>({skillId:id,sourceId:null,reportedBranches:[],unobserved:[],cueAddresses:[]})),gaps:["integration-record-not-in-candidate"]};
 if(record.versionKey!==reg.versionKey||record.mode!==reg.mode||!same(record.skills,ids))gaps.push("integration-registry-mismatch");
 const cueRows=list(a?.subtitles).map(s=>safeAddress(reg.versionKey,s.address));
 if(cueRows.some(x=>!x)||new Set(cueRows.map(addressKey)).size!==cueRows.length)gaps.push("invalid-or-duplicate-candidate-cue-address");
 const publicCues=cueRows.filter(Boolean),derived=list(record.derived);
 if(derived.some(x=>!token(x)))gaps.push("invalid-derived-skill-id");
 const skillIds=distinct([...ids,...derived.filter(token)]);
 const skills=skillIds.map(id=>{
  const s=a?.skills?.[id],sourceId=s?.source??(s?"printed":null);
  const branches=list(s?.branches),unobserved=list(s?.unobserved);
  if(!s||!token(sourceId)||branches.some(x=>!token(x))||unobserved.some(x=>!token(x))||distinct(branches).length!==branches.length||distinct(unobserved).length!==unobserved.length||branches.some(x=>unobserved.includes(x)))gaps.push("missing-or-invalid-branch-declaration:"+id);
  const cueAddresses=publicCues.filter(x=>x.kind==="skill"&&x.skillId===id&&x.sourceId===sourceId);
  for(const branch of branches)if(!cueAddresses.some(c=>c.branchId===branch))gaps.push("declared-branch-cue-missing:"+id+"/"+branch);
  for(const c of publicCues.filter(x=>x.kind==="skill"&&x.skillId===id))
   if(c.sourceId!==sourceId||![...branches,...unobserved].includes(c.branchId))gaps.push("cue-source-or-branch-mismatch:"+id);
  return {skillId:id,sourceId:token(sourceId)?sourceId:null,reportedBranches:distinct(branches.filter(token)),unobserved:distinct(unobserved.filter(token)),cueAddresses};
 });
 if(publicCues.some(c=>c.kind==="skill"&&!skillIds.includes(c.skillId)))gaps.push("cue-unknown-skill");
 const sourceExecution=record.verification?.executedCommit??record.verification?.sourceVerifiedCommit;
 const historical=!!a&&!a.skills&&!Array.isArray(a.subtitles)&&commit(sourceExecution)&&!gaps.includes("integration-registry-mismatch");
 const historicalSummary=historical?{executionCommit:sourceExecution,sourceRevision:/^\d+$/.test(String(record.sourceRevision))?String(record.sourceRevision):null,reportedRuns:list(record.verification?.runs).length}:null;
 return {state:historical?(sourceExecution===candidate?"current-summary-only":"historical-summary-only"):gaps.length?"invalid-declaration":"declared-only",publicCues,skills,gaps:distinct(gaps),historicalSummary};
}
function validateRuntime(reg,d,record,report,executionCommit){
 const gaps=[],bad=(ok,label)=>{if(!ok)gaps.push(label);};
 if(!commit(report?.commit))return {state:"invalid",gaps:["runtime-report-commit-missing-or-invalid"]};
 if(report.commit!==executionCommit)return {state:"stale",gaps:["execution-commit-mismatch"]};
 bad(report?.versionKey===reg.versionKey&&report?.mode===reg.mode&&report?.displayName===reg.name&&report?.faction===reg.faction,"runtime-registry-mismatch");
 bad(report?.accepted===false&&report?.playback==="unverified"&&report?.lean==="accepted"&&report?.restore==="equal","runtime-not-reportPilot");
 bad(d.state==="declared-only"&&same(report?.review,record?.acceptance),"runtime-declaration-mismatch");
 const games=list(report?.games),events=[],traces=new Set(),runs=new Set();
 bad(games.length>0,"missing-real-games");
 for(const g of games){
  bad(Number.isSafeInteger(g.seed)&&Number.isSafeInteger(g.moves)&&g.moves>0&&typeof g.result==="string"&&!!g.result&&hash(g.traceSha256)&&hash(g.saveSha256),"invalid-game-metadata");
  const run=JSON.stringify([g.seed,g.policy]);
  bad(!runs.has(run)&&!traces.has(g.traceSha256),"duplicate-game");runs.add(run);traces.add(g.traceSha256);
  bad(Array.isArray(g.events),"missing-public-events-array");let last=0;
  for(const e of list(g.events)){
   bad(Number.isSafeInteger(e.seq)&&e.seq>last&&Number.isSafeInteger(e.at)&&e.at>0&&e.at<=g.moves&&["registered","missing"].includes(e.clip),"invalid-event-seq-step-or-catalog");
   last=e.seq;
   const s=d.skills.find(s=>s.skillId===e.skill),a={versionKey:reg.versionKey,kind:"skill",sourceId:e.source,skillId:e.skill,branchId:e.branch};
   bad(s&&s.sourceId===e.source&&s.reportedBranches.includes(e.branch)&&s.cueAddresses.some(c=>addressKey(c)===addressKey(a)),"event-source-branch-cue-mismatch");
   events.push({...a,clip:e.clip,traceSha256:g.traceSha256,seq:e.seq,step:e.at});
  }
 }
 bad(games.some(g=>Number.isSafeInteger(g.resumeAt?.revision)&&Number.isSafeInteger(g.resumeAt?.sequence)),"missing-runtime-restore");
 bad(games.reduce((n,g)=>n+g.moves,0)===record?.verification?.moves,"game-move-total-mismatch");
 bad(events.filter(e=>e.clip==="missing").length===report?.missingClips,"missing-clip-count-mismatch");
 const branches=list(report?.branches);
 bad(branches.length===d.skills.length&&new Set(branches.map(b=>b.id)).size===branches.length,"runtime-skill-inventory-mismatch");
 const coverage=d.skills.map(s=>{
  const seen=events.filter(e=>e.skillId===s.skillId),actual=distinct(seen.map(e=>e.branchId));
  const b=branches.find(x=>x.id===s.skillId),silent=games.some(g=>g.silentQuery?.skill===s.skillId);
  bad(b&&same(b.actual,actual)&&b.count===seen.length&&Boolean(b.silentQuery)===silent&&same(actual,s.reportedBranches),"runtime-branch-summary-mismatch:"+s.skillId);
  bad(seen.length>0||silent,"missing-runtime-trigger-or-silent-query:"+s.skillId);
  return {skillId:s.skillId,sourceId:s.sourceId,observedBranches:actual,counts:actual.map(branch=>({branch,count:seen.filter(e=>e.branchId===branch).length})),
   missingDeclaredBranches:s.unobserved,events:seen.length,missingCatalog:seen.filter(e=>e.clip==="missing").length,silentQuery:silent};
 });
 if(gaps.length)return {state:"invalid",gaps:distinct(gaps)};
 return {state:"digest-bound-report",gaps:[],games:games.length,moves:games.reduce((n,g)=>n+g.moves,0),coverage,publicEvents:events.length,missingCatalog:report.missingClips,
   eventAnchors:events.map(e=>({skillId:e.skillId,sourceId:e.sourceId,branchId:e.branchId,traceSha256:e.traceSha256,seq:e.seq,step:e.step,clip:e.clip}))};
}
// A digest-pinned report is provenance-bound data, not proof that the test
// really ran. The independent coordinator still validates the run/manifest.
export function indexCoverage({candidate,candidateTree,registry,integration,delivery,receipts,manifestBytes,manifestSha256,routeOnly,proofBytes,proofSha256}){
 need(commit(candidate)&&commit(candidateTree),"full candidate and tree required");
 need(Array.isArray(registry)&&registry.length&&new Set(registry.map(x=>x.versionKey)).size===registry.length&&registry.every(x=>keyOK(x.versionKey)&&list(x.skills).every(token)),"invalid registry");
 const known=new Set(registry.map(r=>r.versionKey)),pins=new Map();let execution=null,proofAttempt={state:"no-manifest"};
 if(manifestBytes){
  need(hash(manifestSha256)&&digest(manifestBytes)===manifestSha256,"receipt manifest digest mismatch");
  const m=obj(manifestBytes);need(["opensha-runtime-report-manifest/1","opensha-runtime-report-manifest/2"].includes(m.schema)&&m.candidateCommit===candidate&&m.candidateTree===candidateTree&&m.executionTree===candidateTree&&commit(m.executionCommit)&&/^\d+$/.test(String(m.runId))&&Array.isArray(m.entries),"receipt manifest scope/tree mismatch");
 if(m.schema.endsWith("/2"))need(digits(m.runId)&&digits(m.runAttempt)&&token(m.jobKey)&&hash(m.attemptMarkerSha256)&&m.directoryPresent===true,"manifest attempt identity missing");
 execution={commit:m.executionCommit,tree:m.executionTree,runId:String(m.runId),runAttempt:m.runAttempt??null,jobKey:m.jobKey??null};
 proofAttempt=matchProofAttempt(m,manifestSha256,proofBytes,proofSha256);
  for(const e of m.entries){need(known.has(e.versionKey)&&hash(e.sha256)&&!pins.has(e.versionKey),"unknown or duplicate receipt pin");pins.set(e.versionKey,e.sha256);}
 }
 need(!proofBytes||manifestBytes,"proof receipt requires exact manifest");
 for(const k of receipts.keys())need(known.has(k),"unexpected runtime receipt key");
 const rows=registry.map(reg=>{
  const key=reg.versionKey,reviewBytes=integration.get(key),record=reviewBytes?obj(reviewBytes):null,d=declared(reg,record,candidate),deliveryBytes=delivery.get(key);
  const deliveryRecord=deliveryBytes?obj(deliveryBytes):null,exactDelivery=(deliveryRecord?.versionKey??deliveryRecord?.version_key)===key;
  const sourceSkills=exactDelivery?list(deliveryRecord.skills).filter(s=>token(s.skillId)).map(s=>({skillId:s.skillId,revision:/^\d+$/.test(String(s.revision))?String(s.revision):null})):[],raw=receipts.get(key);
  let runtime;
  if(!raw)runtime={state:"missing",gaps:[pins.has(key)?"pinned-runtime-file-missing":"runtime-report-not-provided"]};
  else if(!pins.has(key))runtime={state:"unpinned",gaps:["runtime-report-unpinned"]};
  else if(digest(raw)!==pins.get(key))runtime={state:"invalid",gaps:["runtime-report-digest-mismatch"]};
  else{try{runtime=validateRuntime(reg,d,record,obj(raw),execution.commit)}catch{runtime={state:"invalid",gaps:["runtime-report-malformed"]}}}
  if(raw)runtime.sha256=digest(raw);
  const routeRows=list(routeOnly?.rows).filter(x=>x.key===key&&x.actualAudio===false&&x.hostTickets===1&&hash(x.prefixSha)&&hash(x.resultSha)&&Number.isSafeInteger(x.seq)&&x.seq>0&&Number.isSafeInteger(x.step)&&x.step>0&&token(x.skill)&&token(x.origin)&&token(x.branch));
  const routeAnchors=routeRows.map(x=>({skillId:x.skill,sourceId:x.origin,branchId:x.branch,seq:x.seq,step:x.step,prefixSha:x.prefixSha,resultSha:x.resultSha,
   declaredCue:d.publicCues.some(c=>addressKey(c)===addressKey({versionKey:key,kind:"skill",skillId:x.skill,sourceId:x.origin,branchId:x.branch}))}));
  return {versionKey:key,heroRevision:reg.revision??null,registrySkills:reg.skills,
   delivery:{state:exactDelivery?"exact-candidate-file":deliveryBytes?"different-version-file":"not-in-candidate",sha256:deliveryBytes?digest(deliveryBytes):null,skillRevisions:sourceSkills},
   integration:{state:d.state,sha256:reviewBytes?digest(reviewBytes):null,declaredSkills:d.skills,publicCueAddresses:d.publicCues,gaps:d.gaps,historicalSummary:d.historicalSummary??null},runtime,
   routeOnly:routeAnchors.length?{scope:routeOnly.candidateCommit===candidate?"candidate-route-only":"other-candidate-route-only",candidateCommit:routeOnly.candidateCommit,sha256:routeOnly.sha256,anchors:routeAnchors}:null,
   actualPlayback:"unverified",rights:"unverified",formalAcceptance:false};
 });
 const count=f=>rows.filter(f).length;
 return {schema:"opensha-runtime-coverage-index/1",candidateCommit:candidate,candidateTree,execution,proofAttempt,manifestSha256:manifestBytes?manifestSha256:null,
   scope:"registered identity candidates; current artifact coverage only",summary:{versions:rows.length,deliveryFiles:count(r=>r.delivery.state==="exact-candidate-file"),integrationFiles:count(r=>r.integration.state!=="not-in-candidate"),
   declaredIntegrationValid:count(r=>r.integration.state==="declared-only"),historicalSummaryOnly:count(r=>r.integration.state==="historical-summary-only"),currentSummaryOnly:count(r=>r.integration.state==="current-summary-only"),runtimeDigestBound:count(r=>r.runtime.state==="digest-bound-report"),
   runtimeMissing:count(r=>r.runtime.state==="missing"),runtimeStale:count(r=>r.runtime.state==="stale"),runtimeInvalid:count(r=>r.runtime.state==="invalid"),runtimeUnpinned:count(r=>r.runtime.state==="unpinned"),
   routeOnlyVersions:count(r=>r.routeOnly!==null),routeOnlyAnchors:rows.reduce((n,r)=>n+list(r.routeOnly?.anchors).length,0),formalAccepted:0},rows};
}
export function parseRouteOnly(bytes,{expectedSha,candidateCommit}){
 need(hash(expectedSha)&&digest(bytes)===expectedSha&&commit(candidateCommit),"route-only digest/commit mismatch");
 const m=Buffer.from(bytes).toString("utf8").match(/```json\s*([\s\S]*?)\s*```/);
 const r=obj(m?Buffer.from(m[1]):bytes);need(r.actualAudio===false&&r.productionApproved===0&&Array.isArray(r.rows),"not a non-audio route report");
 return {candidateCommit,sha256:expectedSha,rows:r.rows};
}
async function main(args){
 const {values:v}=parseArgs({args,options:{candidate:{type:"string"},"receipt-dir":{type:"string"},"write-manifest":{type:"string"},"begin-attempt":{type:"boolean"},"proof-receipt":{type:"string"},"proof-receipt-sha":{type:"string"},"require-proof-attempt":{type:"boolean"},"run-id":{type:"string"},manifest:{type:"string"},"manifest-sha":{type:"string"},"route-only":{type:"string"},"route-sha":{type:"string"},"route-candidate":{type:"string"},"require-runtime-complete":{type:"boolean"}},strict:true});
 need(commit(v.candidate),"--candidate full commit required");
 const git=(...args)=>execFileSync("git",args,{windowsHide:true,maxBuffer:8*1024*1024});
 need(git("rev-parse",v.candidate+"^{commit}").toString().trim()===v.candidate,"candidate object mismatch");
 git("diff","--exit-code",v.candidate,"HEAD","--","engine","standard","formal","docs/tasks/hero-bundles");
 git("diff","--exit-code","HEAD","--","engine","standard","formal","docs/tasks/hero-bundles");
 const candidateTree=git("rev-parse",v.candidate+"^{tree}").toString().trim();
 const {pilotKeys,pilotIdentity}=await import(pathToFileURL(resolve("standard/hero-pilot.ts")).href);
 const registry=pilotKeys.map(versionKey=>{const m=pilotIdentity(5,versionKey),h=m.identity.generals.at(-1);return {versionKey,mode:m.id,name:h.name,faction:h.faction,revision:h.revision,skills:h.skills.map(s=>s.split("/")[1])};});
 const paths=new Set(git("ls-tree","-r","--name-only",v.candidate,"docs/tasks/hero-bundles/integration","docs/tasks/hero-bundles/deliveries").toString().trim().split("\n"));
 const read=p=>paths.has(p)?git("cat-file","blob",v.candidate+":"+p):null;
 const integration=new Map(),delivery=new Map(),receipts=new Map();
 for(const r of registry){
  const b=read("docs/tasks/hero-bundles/integration/"+r.versionKey+".json");if(b)integration.set(r.versionKey,b);
  const path="docs/tasks/hero-bundles/deliveries/",unit=r.versionKey.split("-").slice(0,2).join("-");
  const d=read(path+r.versionKey+".json")??read(path+unit+".json");if(d)delivery.set(r.versionKey,d);
 }
 const executionCommit=git("rev-parse","HEAD").toString().trim(),executionTree=git("rev-parse","HEAD^{tree}").toString().trim();
 const runId=process.env.GITHUB_RUN_ID,runAttempt=process.env.GITHUB_RUN_ATTEMPT,jobKey=process.env.GITHUB_JOB;
 const stamp={candidateCommit:v.candidate,candidateTree,executionCommit,executionTree,runId,runAttempt,jobKey};
 if(v["begin-attempt"]){
   need(v["receipt-dir"]&&!v.manifest&&!v["write-manifest"]&&!v["run-id"]&&!v["proof-receipt"]&&!v["require-proof-attempt"],"begin-attempt requires fresh report directory only");
   startFreshAttempt(v["receipt-dir"],stamp);console.log(JSON.stringify({attemptStarted:true,runId,runAttempt,jobKey,executionCommit,executionTree}));return;
 }
 let attemptMarkerSha256;
 if(v["write-manifest"]){need(v["receipt-dir"]&&commit(executionCommit)&&executionTree===candidateTree&&digits(runId)&&digits(runAttempt)&&token(jobKey),"manifest requires exact tested tree and CI run attempt/job");attemptMarkerSha256=freshAttemptMarker(v["receipt-dir"],stamp);}
 if(v["receipt-dir"]&&existsSync(v["receipt-dir"]))for(const n of readdirSync(v["receipt-dir"]).filter(n=>n.endsWith(".json")).sort()){
  const p=join(v["receipt-dir"],n),st=lstatSync(p);need(keyOK(n.slice(0,-5))&&st.isFile()&&st.size<=8*1024*1024,"invalid bounded receipt file");
  receipts.set(n.slice(0,-5),readFileSync(p));
 }
 if(v["write-manifest"]){
  need(v["receipt-dir"]&&!v.manifest&&!v["manifest-sha"]&&!v["route-only"]&&!v["require-runtime-complete"],"manifest write mode needs receipt directory only");
  need(commit(executionCommit)&&executionTree===candidateTree&&digits(runId)&&digits(runAttempt)&&token(jobKey)&&!v["run-id"]&&!v["proof-receipt"]&&!v["require-proof-attempt"],"manifest requires exact tested tree and CI run attempt/job");
  git("diff","--exit-code","HEAD","--",".");
  const known=new Set(registry.map(r=>r.versionKey));for(const k of receipts.keys())need(known.has(k),"unexpected report key");
  const manifest={schema:"opensha-runtime-report-manifest/2",...stamp,attemptMarkerSha256,directoryPresent:true,entries:[...receipts].map(([versionKey,b])=>({versionKey,sha256:digest(b)})).sort((a,b)=>a.versionKey.localeCompare(b.versionKey))};
  const raw=Buffer.from(JSON.stringify(manifest,null,2)+"\n");
  // Snapshot existing report bytes only; this does not attest proof success.
  writeFileSync(v["write-manifest"],raw,{flag:"wx"});console.log(JSON.stringify({manifestSha256:digest(raw),candidateCommit:v.candidate,executionCommit,executionTree,runId,runAttempt,jobKey,reportCount:manifest.entries.length}));return;
 }
 need(!v["run-id"],"run-id override no longer supported; CI environment identity required");
 need(Boolean(v["proof-receipt"])===Boolean(v["proof-receipt-sha"]),"proof receipt requires separate digest");
 need(Boolean(v.manifest)===Boolean(v["manifest-sha"]),"manifest requires separate digest");
 const manifestBytes=v.manifest?readFileSync(v.manifest):null;
 if(manifestBytes){
  need(hash(v["manifest-sha"])&&digest(manifestBytes)===v["manifest-sha"],"receipt manifest digest mismatch");
  const p=obj(manifestBytes);
  need(commit(p.executionCommit)&&p.executionTree===candidateTree&&git("rev-parse",p.executionCommit+"^{tree}").toString().trim()===candidateTree,"manifest actual execution tree not bound");
 }
 need(Boolean(v["route-only"])===Boolean(v["route-sha"])&&Boolean(v["route-only"])===Boolean(v["route-candidate"]),"route-only requires digest and exact source candidate");
 const out=indexCoverage({candidate:v.candidate,candidateTree,registry,integration,delivery,receipts,manifestBytes,manifestSha256:v["manifest-sha"],proofBytes:v["proof-receipt"]?readFileSync(v["proof-receipt"]):null,proofSha256:v["proof-receipt-sha"],
 routeOnly:v["route-only"]?parseRouteOnly(readFileSync(v["route-only"]),{expectedSha:v["route-sha"],candidateCommit:v["route-candidate"]}):null});
 console.log(JSON.stringify(out));
 if(v["require-proof-attempt"]&&out.proofAttempt.state!=="proof-attempt-matched")process.exitCode=1;
 if(v["require-runtime-complete"]&&out.rows.some(r=>r.runtime.state!=="digest-bound-report"||r.runtime.coverage.some(s=>s.missingDeclaredBranches.length)))process.exitCode=1;
}
if(import.meta.main)try{await main(process.argv.slice(2));}catch(e){console.error("runtime evidence index failed: "+e.message);process.exitCode=2;}
