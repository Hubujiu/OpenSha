import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {parseArgs} from "node:util";
import {parseRoster} from "../hero-acceptance/index.mjs";

const digest=b=>createHash("sha256").update(b).digest("hex");
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const commit=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const unique=a=>[...new Set(a)].sort();
const validKey=x=>typeof x==="string"&&/^msgs-\d+-[a-z0-9-]+$/.test(x);
function demand(ok,msg){if(!ok)throw Error(msg);}
const shape=(gate,target,category,action)=>({gate,target,category,action});
function classify(issue){
  const [a,b,...tail]=issue.split(":"), rest=tail.join(":");
  const normalized=rest.replace(/:(reference|missing|digest|format-or-silent|format)$/,"");
  const target=normalized||b||"all";
  if(a==="review")return shape("review","all",b==="untrusted-or-stale"?"stale":"not-tested","independent-review");
  if(a==="delivery")return shape("delivery","all","not-tested","complete-delivery");
  if(a==="scope")return shape("scope",b||"all","unknown-eligibility","confirm-eligibility");
  if(a==="source"||a==="profile"||a==="skills")
    return shape("source",issue,b==="roster-mismatch"?"stale":"data-error","repair-source");
  if(a==="portrait"&&b==="rights")return shape("portrait-rights","all","authorization","obtain-rights");
  if(a==="voice"&&b==="rights")return shape("voice-rights",normalized||"all","authorization","obtain-rights");
  if(a==="portrait")return shape("portrait",b||"all","not-tested","await-rights-and-review");
  if(a==="voice")return shape("voice",target,"not-tested","await-rights-and-review");
  if(a==="identity"||a==="ranked"){
    if(b?.startsWith("playback"))return shape(a+"-playback",normalized||"inventory","not-tested","await-rights-and-playback");
    const explicitFailure=b==="restore"||b==="lean"||b==="real-match"||b?.startsWith("skill");
    // The gate can report either missing or contradictory evidence for these labels.
    // Never claim a code bug just from a missing receipt or filename.
    return shape(a+"-rules",issue.replace(/:(reference|missing|digest)$/,""),explicitFailure?"rule-or-test-gap":"not-tested","retest-or-repair");
  }
  return shape("unclassified",issue,"unknown","independent-review");
}
// A failed test is not automatically a proven software root cause. Only an
// independently accepted same-candidate receipt with an actual explicit false
// result and intact referenced log justifies the more actionable test-failed.
function confirmedFailure(row,reason,record,candidate){
  if(!record||row.issues.includes("review:untrusted-or-stale")||row.issues.includes("review:missing")||digest(record)!==row.receiptSha256)return false;
  const r=JSON.parse(record.toString());
  if(r?.schema!=="opensha-hero-acceptance/1"||r.evidenceKind!=="real"||r.candidateCommit!==candidate||r.versionKey!==row.versionKey)return false;
  const [mode,kind,id,branch]=reason.split(":");
  if(!["identity","ranked"].includes(mode))return false;
  const m=r.modes?.[mode];
  if(m?.kind!=="actual-game"||m.candidateCommit!==candidate||m.versionKey!==row.versionKey||m.mode!==mode)return false;
  const intact=label=>!row.issues.some(i=>[":reference",":missing",":digest"].some(ext=>i===label+ext));
  if(kind==="lean"&&reason===mode+":lean")return m.lean?.passed===false&&intact(reason);
  if(kind==="restore"&&reason===mode+":restore")return m.restore?.passed===false&&intact(mode+":trace")&&intact(mode+":application");
  if(kind==="skill"&&branch&&reason===mode+":skill:"+id+":"+branch){
    const b=m.skillCases?.find(c=>c.skillId===id&&c.kind==="actual-rule")?.branches?.find(x=>x.branchId===branch);
    return !!b&&(b.positive===false||b.negative===false)&&intact(reason);
  }
  return false;
}
const blockedActions=new Set(["independent-review","confirm-eligibility","obtain-rights","await-rights-and-review","await-rights-and-playback"]);
function workId(candidate,versionKey,gate,target){
  return "rw-"+digest(JSON.stringify([candidate,versionKey,gate,target]));
}
function issueList(row){
  demand(validKey(row?.versionKey)&&["pass","pending","deferred"].includes(row.status)&&Array.isArray(row.issues)&&row.issues.every(x=>typeof x==="string"&&x.length>0),"invalid gate row");
  demand(row.status==="pending"||row.issues.length===0,"contradictory gate row");
  demand(row.status==="pending"||(sha(row.deliverySha256)&&sha(row.receiptSha256)),"positive gate needs delivery and receipt digests");
  demand(row.status!=="pending"||row.issues.length>0,"pending without reason");
  return row.issues;
}
/** Trusted input boundary: gate is the actual #41 CLI result, not a producer-authored claim.
 * CLI invokes it itself. This pure function is exported for deterministic tests and schedulers. */
export function planGate(gate,expected,{attempts={},pilot=false,observations=[],receiptRecords=new Map()}={}){
  demand(commit(expected?.candidate)&&sha(expected?.rosterSha256), "invalid candidate/inventory binding");
  demand(gate?.candidate===expected.candidate&&gate?.rosterSha256===expected.rosterSha256,"stale gate binding");
  demand(Array.isArray(expected.keys)&&expected.keys.length>0&&expected.keys.every(validKey)&&unique(expected.keys).length===expected.keys.length,"invalid scope");
  demand(Array.isArray(gate.rows)&&gate.rows.length===expected.keys.length&&unique(gate.rows.map(r=>r.versionKey)).join(",")===unique(expected.keys).join(","),"gate scope mismatch");
  demand(Array.isArray(observations),"invalid observations");
  const observed=new Map();
  for(const o of observations){
    demand(pilot&&o.candidate===expected.candidate&&expected.keys.includes(o.versionKey)&&sha(o.receiptSha256)&&!observed.has(o.versionKey),"duplicate/cross-candidate pilot receipt");
    observed.set(o.versionKey,o);
  }
  demand(attempts&&typeof attempts==="object"&&!Array.isArray(attempts)&&Object.entries(attempts).every(([id,n])=>/^rw-[a-f0-9]{64}$/.test(id)&&Number.isSafeInteger(n)&&n>=0),"invalid attempt journal");
  const rows=[],queue=[];
  for(const row of [...gate.rows].sort((a,b)=>a.versionKey.localeCompare(b.versionKey))){
    const issues=issueList(row);
    demand(!pilot||row.status==="pending","pilot cannot authorize a pass/deferred");
    const status=row.status==="pass"?"complete":row.status==="deferred"?"deferred":"pending";
    const groups=new Map();
    const add=(spec,reason)=>{
      const id=workId(expected.candidate,row.versionKey,spec.gate,spec.target);
      if(groups.has(id))groups.get(id).issues.push(reason);
      else groups.set(id,{id,versionKey:row.versionKey,candidate:expected.candidate,...spec,issues:[reason]});
    };
    for(const reason of issues){const spec=classify(reason);if(!pilot&&confirmedFailure(row,reason,receiptRecords.get(row.versionKey),expected.candidate))spec.category="code-test-failed";add(spec,reason);}
    if(pilot&&observed.has(row.versionKey)){
      const o=observed.get(row.versionKey);
      // Advisory, only negative observations. Historical pilot never substitutes for #41.
      for(const reason of o.issues)add(classify(reason),reason);
    }
    const tasks=[...groups.values()].sort((a,b)=>a.id.localeCompare(b.id));
    for(const job of tasks){
      const count=attempts[job.id]??0;
      const maxAttempts=blockedActions.has(job.action)||pilot?0:2;
      queue.push({...job,issues:unique(job.issues),attempts:count,maxAttempts,state:maxAttempts===0?"hold":count>=maxAttempts?"exhausted":"ready"});
    }
    rows.push({versionKey:row.versionKey,status,gateStatus:row.status,deliverySha256:row.deliverySha256??null,receiptSha256:row.receiptSha256??null,pilotReceiptSha256:observed.get(row.versionKey)?.receiptSha256??null,workIds:tasks.map(t=>t.id)});
  }
  return {schema:"opensha-hero-rework/1",candidate:expected.candidate,rosterSha256:expected.rosterSha256,pilotOnly:pilot,summary:{total:rows.length,complete:rows.filter(r=>r.status==="complete").length,pending:rows.filter(r=>r.status==="pending").length,deferred:rows.filter(r=>r.status==="deferred").length,ready:queue.filter(t=>t.state==="ready").length,hold:queue.filter(t=>t.state==="hold").length,exhausted:queue.filter(t=>t.state==="exhausted").length},rows,queue};
}
/** Only non-authorizing diagnostics, bound to exact public receipt bytes and path.
 * Earlier integration receipts often omit revision; that remains a missing gate. */
export function pilotObservation({versionKey,candidate,receiptSha256,path},raw){
  demand(validKey(versionKey)&&commit(candidate)&&sha(receiptSha256)&&digest(raw)===receiptSha256,"invalid pilot receipt binding");
  const m=path.match(/^docs\/tasks\/hero-bundles\/(integration|ranked)\/(msgs-\d+-[a-z0-9-]+)\.json$/);
  demand(m&&m[2]===versionKey,"wrong pilot receipt path");
  const d=JSON.parse(raw.toString());
  demand(d.versionKey===versionKey&&d.accepted===false,"wrong/non-pilot receipt");
  const issues=["review:missing","scope:identity","scope:ranked"];
  // Legacy pilot explicit absence, not a claim of illegality. No approved rights
  // objects are inferred from draft strings or local file references.
  const art=d.acceptance?.portrait??d.portrait,voice=d.acceptance?.voice??d.acceptance?.audio??d.voice;
  if(art?.permission!=="已获授权"||!art?.assetSha256||art?.accepted===false)issues.push("portrait:rights","portrait:visual-review");
  if(voice?.accepted!==true||!voice?.approvedRecording)issues.push("voice:rights","voice:listening");
  if(m[1]==="ranked")issues.push("ranked:playback-inventory");
  else issues.push("identity:playback-inventory");
  return {versionKey,candidate,receiptSha256,issues:unique(issues)};
}
function pinned(path,hash){const b=readFileSync(path);demand(sha(hash)&&digest(b)===hash,"pinned input mismatch");return b;}
function journal(path,hash){return path||hash?JSON.parse(pinned(path,hash)):{};}
const git=(root,args)=>execFileSync("git",["-C",root,...args],{maxBuffer:64*1024*1024});
function pilotFromGit(values,roster,expected){
  const manifest=JSON.parse(pinned(values["pilot-index"],values["pilot-index-sha"]));
  demand(manifest?.candidate===expected.candidate&&manifest?.rosterSha256===expected.rosterSha256&&commit(manifest.receiptCommit)&&Array.isArray(manifest.records),"pilot index binding");
  git(values.root,["merge-base","--is-ancestor",expected.candidate,manifest.receiptCommit]);
  const observations=manifest.records.map(r=>{demand(validKey(r.versionKey)&&["integration","ranked"].some(m=>r.path==="docs/tasks/hero-bundles/"+m+"/"+r.versionKey+".json"),"invalid pilot index path");return pilotObservation({...r,candidate:expected.candidate},git(values.root,["cat-file","blob",manifest.receiptCommit+":"+r.path]));});
  return planGate({candidate:expected.candidate,rosterSha256:expected.rosterSha256,rows:roster.map(r=>({versionKey:r.version_key,status:"pending",issues:["review:missing"]}))},expected,{pilot:true,observations,attempts:journal(values.attempts,values["attempts-sha"])});
}
export function main(argv){
  const {values}=parseArgs({args:argv,options:{roster:{type:"string"},"roster-sha":{type:"string"},candidate:{type:"string"},root:{type:"string"},deliveries:{type:"string"},receipts:{type:"string"},"evidence-root":{type:"string"},trust:{type:"string"},"trust-sha":{type:"string"},"pilot-index":{type:"string"},"pilot-index-sha":{type:"string"},attempts:{type:"string"},"attempts-sha":{type:"string"},"require-complete":{type:"boolean"}},strict:true});
  const roster=parseRoster(pinned(values.roster,values["roster-sha"]).toString()),expected={candidate:values.candidate,rosterSha256:values["roster-sha"],keys:roster.map(r=>r.version_key)};
  demand(commit(expected.candidate)&&values.root,"invalid candidate/root");
  let result;
  if(values["pilot-index"]||values["pilot-index-sha"]){
    result=pilotFromGit(values,roster,expected);
  }else{
    const args=["roster","roster-sha","candidate","root","deliveries","receipts","evidence-root","trust","trust-sha"].flatMap(k=>{demand(typeof values[k]==="string"&&values[k],"missing --"+k);return ["--"+k,values[k]]});
    // No externally supplied gate JSON can cause completion. Re-run #41 in its
    // normal trusted environment against the exact clean checkout and byte pins.
    const out=execFileSync(process.execPath,[fileURLToPath(new URL("../hero-acceptance/index.mjs",import.meta.url)),...args],{maxBuffer:64*1024*1024});
    const receiptRecords=new Map();
    for(const file of readdirSync(values.receipts,{withFileTypes:true})){
      if(!file.isFile()||!file.name.endsWith(".json"))continue;
      const raw=readFileSync(join(values.receipts,file.name)),r=JSON.parse(raw.toString());
      const key=r.versionKey??r.version_key;
      demand(!receiptRecords.has(key),"duplicate receipt");
      receiptRecords.set(key,raw);
    }
    result=planGate(JSON.parse(out),expected,{attempts:journal(values.attempts,values["attempts-sha"]),receiptRecords});
  }
  console.log(JSON.stringify(result,null,2));
  if(values["require-complete"]&&(result.summary.pending||!result.summary.complete))process.exitCode=1;
}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}}
