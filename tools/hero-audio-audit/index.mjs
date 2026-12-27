import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {stripTypeScriptTypes} from "node:module";
import {parseArgs} from "node:util";
import {pcmDuration,sha256} from "./driver.mjs";
const full=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x),hash=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const digest=b=>createHash("sha256").update(b).digest("hex");
const akey=a=>JSON.stringify([a?.versionKey,a?.kind,a?.sourceId,a?.skillId??"",a?.branchId]);
function need(ok,message){if(!ok)throw Error(message);}
function safePath(p){return typeof p==="string"&&p.startsWith("art/voice/hero/")&&p.endsWith(".wav")&&!p.includes("\\")&&!p.includes(":")&&!/[\p{Cc}]/u.test(p)&&p.split("/").every(x=>x&&x!=="."&&x!=="..");}
export async function loadQueueSource(source,queueSha256){
  const b=Buffer.isBuffer(source)?source:Buffer.from(source,"utf8");
  need(hash(queueSha256)&&digest(b)===queueSha256,"candidate queue digest mismatch");
  // The production module has type-only imports; stripping leaves precisely
  // the runtime implementation, not an approximation of it.
  const js=stripTypeScriptTypes(b.toString("utf8"),{mode:"strip"});
  return import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
}
export function gitCandidate(root,candidate){
  need(full(candidate),"full candidate commit is required");
  const read=p=>execFileSync("git",["-C",root,"cat-file","blob",candidate+":"+p],{windowsHide:true,maxBuffer:8*1024*1024});
  const describe=p=>execFileSync("git",["-C",root,"rev-parse",candidate+":"+p],{encoding:"utf8",windowsHide:true}).trim();
  const actual=execFileSync("git",["-C",root,"rev-parse",candidate+"^{commit}"],{encoding:"utf8",windowsHide:true}).trim();
  need(actual===candidate,"candidate object does not exist");
  return {read,describe};
}
export function runtimeGaps(queueSource,mediaSource){
  const q=queueSource.toString("utf8"),m=mediaSource.toString("utf8"),g=[];
  if(/approvedPilotVoices[^=]*=\s*Object\.freeze\(\[\]\)/.test(q))g.push("production-catalog-empty");
  if(/sourceId!=="printed"/.test(q))g.push("derived-granted-source-filter");
  if(/event\.type!=="skill"/.test(q)&&/event\.type==="skill"/.test(q))g.push("non-skill-lifecycle-not-routed");
  if(!/\.on\(\s*["'](?:playing|start)["']/.test(m))g.push("host-start-receipt-not-found");
  if(!/ticket\.clip\.subtitle/.test(m))g.push("pilot-subtitle-sync-not-found");
  return g;
}
// Only read explicitly permitted candidate WAVs; do not use a live network,
// generic sound, raw reference recordings, or a planned path as authorization.
export async function approvedAssets({candidateCommit,manifestBytes,manifestSha256,permissionBytes,permissionSha256,read}){
  need(full(candidateCommit)&&hash(manifestSha256)&&digest(manifestBytes)===manifestSha256,"asset manifest digest mismatch");
  need(hash(permissionSha256)&&digest(permissionBytes)===permissionSha256,"playback permission digest mismatch");
  const manifest=JSON.parse(manifestBytes.toString("utf8")),permissions=JSON.parse(permissionBytes.toString("utf8"));
  need(manifest.schema==="opensha-approved-voice-audit/1"&&manifest.candidateCommit===candidateCommit&&Array.isArray(manifest.assets)&&manifest.assets.length&&Array.isArray(permissions),"invalid approval bundle");
  const assets=[];
  for(const a of manifest.assets){
    need(a.kind==="approved-recording"&&a.approved===true&&safePath(a.audio)&&hash(a.sha256)&&typeof a.subtitle==="string"&&a.subtitle.trim()&&Number.isSafeInteger(a.take)&&a.take>0,"unapproved recording or unsafe path");
    const subtitleSha256=await sha256(new TextEncoder().encode(a.subtitle));
    const p=permissions.find(p=>p.candidateCommit===candidateCommit&&akey(p.address)===akey(a.address)&&p.take===a.take&&p.audio===a.audio&&p.audioSha256===a.sha256&&p.subtitleSha256===subtitleSha256&&p.permitsPrivatePlayback===true&&hash(p.evidenceSha256)&&typeof p.reviewerId==="string"&&p.reviewerId.trim());
    need(p,"recording playback not independently authorized");
    // Authorization precedes any actual byte read.
    const bytes=read(a.audio);need(Buffer.isBuffer(bytes)&&digest(bytes)===a.sha256&&pcmDuration(bytes)!==null,"missing/wrong/non-PCM recording");
    assets.push({...a,bytes:new Uint8Array(bytes),permissionSha256});
  }
  return assets;
}
export async function main(args){
  const {values:v}=parseArgs({args,options:{root:{type:"string"},candidate:{type:"string"},manifest:{type:"string"},"manifest-sha":{type:"string"},permission:{type:"string"},"permission-sha":{type:"string"},help:{type:"boolean"}},strict:true});
  if(v.help){console.log("node tools/hero-audio-audit/index.mjs --root CHECKOUT --candidate GIT_SHA [--manifest APPROVED.json --manifest-sha SHA256 --permission INDEPENDENT.json --permission-sha SHA256]");return;}
  need(v.root&&full(v.candidate),"root and candidate are required");
  const repo=gitCandidate(v.root,v.candidate),queue=repo.read("ui/hero-voice.ts"),media=repo.read("ui/media.ts");
  const module=await loadQueueSource(queue,digest(queue));
  let assets=[];
  if(v.manifest||v.permission||v["manifest-sha"]||v["permission-sha"]){
    need(v.manifest&&v.permission&&v["manifest-sha"]&&v["permission-sha"],"all independent permission fields required");
    assets=await approvedAssets({candidateCommit:v.candidate,manifestBytes:readFileSync(v.manifest),manifestSha256:v["manifest-sha"],permissionBytes:readFileSync(v.permission),permissionSha256:v["permission-sha"],read:repo.read});
  }
  console.log(JSON.stringify({schema:"opensha-hero-audio-preflight/1",candidateCommit:v.candidate,queueSha256:digest(queue),queueBlob:repo.describe("ui/hero-voice.ts"),mediaSha256:digest(media),mediaBlob:repo.describe("ui/media.ts"),
    productionCatalogCount:module.approvedPilotVoices?.length??null,gaps:runtimeGaps(queue,media),approvedAssets:assets.map(a=>({address:a.address,take:a.take,audioSha256:a.sha256,durationMs:pcmDuration(a.bytes)})),
    actualHostPlayback:false,actualDevicePlaybackConfirmed:false,formalAcceptance:false},null,2));
}
if(import.meta.main){try{await main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}}
