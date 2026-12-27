import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
import {git,sha,full,digest,prefix,publicRef} from "./index.mjs";
export function object(root,ref,path){
 assert(full(ref));
 assert(/^(docs\/tasks\/hero-bundles|engine\/abilities|tests|tools)\/[\w.-]+(?:\/[\w.-]+)*$/.test(path)&&!path.split("/").includes(".."));
 const body=git(root,["cat-file","blob",ref+":"+path]),blob=git(root,["rev-parse",ref+":"+path]).toString().trim();
 assert.equal(createHash("sha1").update("blob "+body.length+"\0").update(body).digest("hex"),blob);
 return {path,blob,sha256:sha(body),body};
}
const sections=s=>s.split(/(?=^## )/m).filter(s=>s.startsWith("## "));
const matches=(s,re)=>[...s.matchAll(re)].map(m=>m[1]);
const one=(a,message)=>{assert.equal(new Set(a).size,1,message);return a[0];};
const declared=/^\+export const \w+=\{versionKey:"(msgs-\d+-classic)"/gm;
const testDiff=/^diff --git a\/(tests\/[\w-]+\.test\.ts) b\/\1$/gm;
const scriptDiff=/^diff --git a\/(tools\/verify-[\w-]+\.mjs) b\/\1$/gm;
export function sourceFollowup(root,ref,d,tree,baseline,read=object,run=git){
 const o=d.sourceRecheck;if(!o)return undefined;
 const f=o.candidateMetadataFollowup,commit=f?.candidateCommit;
 assert(d.source_verified==="通过"&&o.producerVerified===true&&full(o.ref)&&full(commit)&&full(f?.candidateTree)&&f.baseCandidateTree===tree,"unbound source followup");
 assert.equal(o.path,"../source-rechecks/"+d.versionKey+".json");
 run(root,["merge-base","--is-ancestor",o.ref,ref]);
 const receipt=read(root,o.ref,prefix+o.path.slice(3)),v=JSON.parse(receipt.body);
 assert(v.versionKey===d.versionKey&&v.sourceRevision===d.revision&&v.priorCandidateTree===tree&&v.sourceVerifiedByProducer===true&&v.independentApproval===false&&v.accepted===false,"source receipt binding");
 assert.equal(run(root,["rev-parse",commit+"^{tree}"]).toString().trim(),f.candidateTree,"source candidate tree mismatch");
 const parent=run(root,["show","-s","--format=%P",commit]).toString().trim();
 assert(full(parent),"source candidate parent must be unique");
 assert.equal(run(root,["rev-parse",parent+"^{tree}"]).toString().trim(),tree,"source candidate parent tree mismatch");
 assert.equal(run(root,["show","-s","--format=%P",parent]).toString().trim(),baseline,"original candidate baseline mismatch");
 const paths=run(root,["diff","--name-only",parent,commit]).toString().trim().split("\n");
 const binding=paths.filter(p=>/^engine\/abilities\/[\w-]+-binding\.ts$/.test(p)),tests=paths.filter(p=>/^tests\/[\w-]+\.test\.ts$/.test(p));
 assert(paths.length===2&&binding.length===1&&tests.length===1,"unexpected source followup code scope");
 const before=read(root,parent,binding[0]).body.toString(),after=read(root,commit,binding[0]).body.toString();
 assert(before.includes("sourceVerified:false")&&after.includes("sourceVerified:true")&&before.replace(/^\/\/[^\n]*\n/,"").replace("sourceVerified:false","sourceVerified:true")===after.replace(/^\/\/[^\n]*\n/,""),"source marker change must preserve behavior");
 const a=read(root,parent,tests[0]).body.toString(),b=read(root,commit,tests[0]).body.toString();
 assert(a.includes(".sourceVerified).toBe(false)")&&a.replace(".sourceVerified).toBe(false)",".sourceVerified).toBe(true)")===b,"source marker assertion mismatch");
 const ci=f.ci;assert(ci?.conclusion==="success"&&Number.isSafeInteger(ci.runId)&&ci.runId>0&&Number.isSafeInteger(ci.jobId)&&ci.jobId>0&&ci.url==="https://github.com/Hubujiu/OpenSha/actions/runs/"+ci.runId,"source followup CI receipt missing or invalid");
 return {sourceReceipt:publicRef(receipt),originalCandidateCommit:parent,candidateCommit:commit,candidateTree:f.candidateTree,changedPaths:paths,ci:{...ci,kind:"producer-reported exact candidate CI; not independently queried by this CLI"},status:f.status,accepted:false};
}
function patchRow(root,ref,report,d,delivery,patches,read){
 assert(d.approved===false&&d.integrated==="待I接入"&&d.voice.every(v=>v.approved===false),"non-candidate record");
 const candidates=patches.filter(p=>matches(p.body.toString(),declared).includes(d.versionKey));
 assert.equal(candidates.length,1,candidates.length?"multiple exact candidate patches":"no exact candidate patch binding");
 const patch=candidates[0],name=patch.path.split("/").at(-1),parts=sections(report.body.toString()).filter(s=>s.includes("](patches/"+name+")"));
 assert.equal(parts.length,1,"missing/multiple report sections for patch");
 const part=parts[0],baseline=one(matches(part,/(?:固定|基线)\s*\x60([0-9a-f]{40})\x60/g),"missing/conflicting report baseline");
 assert.equal(git(root,["cat-file","-t",baseline]).toString().trim(),"commit");
 const expected=one(matches(part.split(/(?:候选树|实测候选树)/)[0],/SHA256\s*\x60([0-9a-f]{64})\x60/g),"missing/conflicting patch SHA256");
 assert.equal(patch.sha256,expected,"patch SHA256 differs from report");
 const tree=one(matches(part,/(?:候选树|实测候选树)\s*\x60([0-9a-f]{40})\x60/g),"missing/conflicting report tree");
 const tests=matches(patch.body.toString(),testDiff).filter(p=>part.includes("nsh test "+p)||p.startsWith("tests/h4b-"));
 const scripts=matches(patch.body.toString(),scriptDiff).filter(p=>part.includes("node "+p));
 assert(tests.length&&scripts.length,"missing exact focused tests or replay script");
 const sourceRecheck=sourceFollowup(root,ref,d,tree,baseline,read);
 const individualEvidence=part.split("\n").filter(l=>/合计\d+步|共\d+步|五局共\d+实际步数|上述\d+步|隔离集成 code lane|全量 .*隔离候选|proof lane \d+\.\d+s PASS/.test(l)&&!l.startsWith("本 PR"));
 return {versionKey:d.versionKey,name:d.name,revision:d.revision,source:d.source,sourceStatus:d.source_verified,skills:d.skills.map(s=>({skillId:s.skillId,title:s.title,source:s.source,revision:s.revision})),delivery:publicRef(delivery),baseline,patch:publicRef(patch),reportedTree:tree,sourceRecheck,reportedStatus:"producer-reported individual isolated candidate; exact report section, not production PR CI",reportSection:part.split("\n")[0],reportedEvidence:individualEvidence,replay:{kind:"producer-report-only",report:publicRef(report),note:"No separate JSON; exact report contains individual game counts, hashes and code/proof results."},media:{portrait:d.portrait_accepted,voice:d.voice_accepted,recording:d.recording,profile:d.profile_accepted,lines:d.lines_accepted,independentReview:d.independent_review},targetModes:d.targetModes,reproduce:{tests:tests.map(p=>"nsh test "+p),replays:scripts.map(p=>"node "+p),full:"node tools/ci.mjs code proof"},accepted:false,disposition:d.source_verified==="通过"?"isolated-producer-candidate; migrate and rerun on exact I target":"hold-source-unverified; isolated experimental candidate only"};
}
export function discoverPatches(root,ref,reportPath,{patchFiles,read=object}={}){
 assert(full(ref));assert.equal(git(root,["cat-file","-t",ref]).toString().trim(),"commit");
 const report=read(root,ref,reportPath),listed=git(root,["ls-tree","-r","--name-only",ref,"--",prefix+"deliveries",prefix+"patches"]).toString().split("\n").filter(Boolean);
 const patches=(patchFiles??listed.filter(p=>p.startsWith(prefix+"patches/")&&p.endsWith(".patch"))).map(p=>read(root,ref,p));
 const rows=[],pending=[],seen=new Set();
 for(const path of listed.filter(p=>p.startsWith(prefix+"deliveries/")&&p.endsWith(".json"))){
  const delivery=read(root,ref,path);let d;
  try{d=JSON.parse(delivery.body);}catch(e){pending.push({path,reason:"invalid delivery JSON",disposition:"hold-unbound-producer-evidence"});continue;}
  if(d.evidence!=="../"+reportPath.split("/").at(-1))continue;
  try{assert(/^msgs-\d+-classic$/.test(d.versionKey));assert(!seen.has(d.versionKey),"duplicate delivery version");seen.add(d.versionKey);rows.push(patchRow(root,ref,report,d,delivery,patches,read));}
  catch(e){pending.push({versionKey:d.versionKey,reason:e.message,disposition:"hold-unbound-producer-evidence"});}
 }
 const held=new Set(pending.map(x=>x.versionKey));
 return {schema:"opensha-hero-production-handoff/1",productionCommit:ref,report:publicRef(report),purpose:"read-only producer handoff; NOT hero-acceptance receipt or hero-rework pilot index",formalComplete:0,rows:rows.filter(x=>!held.has(x.versionKey)),pending};
}
export function discoverSlice(root,ref,reportPath,{read=object}={}){
 assert(full(ref));assert.equal(git(root,["cat-file","-t",ref]).toString().trim(),"commit");
 const report=read(root,ref,reportPath),s=report.body.toString();
 try{
  const refLine=s.match(/^- Exact reference: (.+?) \x60(msgs-\d+-classic)\x60, revision (\d+), \x60(sk-\d+)\x60 /m);assert(refLine,"missing exact source reference");
  const [,name,versionKey,rev,skillId]=refLine;
  const baseline=one(matches(s,/^Base: [^\n]*?\x60([0-9a-f]{40})\x60/gm),"missing/conflicting base");
  assert.deepEqual(git(root,["show","-s","--format=%P",ref]).toString().trim().split(" "),[baseline],"candidate parent does not match report");
  const tree=git(root,["rev-parse",ref+"^{tree}"]).toString().trim();assert(full(tree));
  const changed=git(root,["diff","--name-only",baseline,ref]).toString().split("\n");
  const bindings=changed.filter(p=>p.startsWith("engine/abilities/")&&p.endsWith(".ts")).map(p=>read(root,ref,p)).filter(p=>p.body.toString().includes('"'+versionKey+'"')&&p.body.toString().includes('"/'+skillId+'"')&&p.body.toString().includes("revision:"+rev));
  assert.equal(bindings.length,1,"missing or multiple version/skill/revision code bindings");
  const evidence=read(root,ref,reportPath.replace(/\.md$/,"-evidence.json")),j=JSON.parse(evidence.body);
  assert(Array.isArray(j.results)&&j.results.length>0&&Array.isArray(j.negatives));
  for(const g of j.results)assert(Number.isInteger(g.steps)&&g.steps>0&&typeof g.winner==="string"&&digest(g.sha)&&digest(g.saveSHA)&&g.lean==="Lean accepted 1 complete match, "+g.steps+" submitted moves.","invalid replay evidence");
  assert(j.negatives.every(n=>digest(n.sha)&&n.lean.startsWith("OpenSha: game 1: rejected after revision ")),"invalid negative evidence");
  const uses=p=>read(root,ref,p).body.toString().includes('pilotIdentity(5,"'+versionKey+'")');
  const tests=changed.filter(p=>/^tests\/[\w-]+\.test\.ts$/.test(p)&&uses(p));
  const replay=changed.filter(p=>/^tools\/verify-[\w-]+\.mjs$/.test(p)&&uses(p));
  assert(tests.length&&replay.length,"missing exact focused test/replay bindings");
  return {schema:"opensha-hero-production-handoff/1",productionCommit:ref,report:publicRef(report),formalComplete:0,purpose:"read-only skill slice; NOT entire hero receipt or pilot index",rows:[{versionKey,name,revision:Number(rev),skills:[{skillId}],sourceStatus:"exact source reported; full version source and eligibility not independently certified",baseline,candidateCommit:ref,candidateTree:tree,implementation:publicRef(bindings[0]),reportedStatus:"producer-reported compulsory-discard slice only; full code/proof transcript not found in this pinned Git report; no per-head gate imported",replay:{kind:"producer-reported-real-replay-summary",...publicRef(evidence),matches:j.results.length,moves:j.results.reduce((n,g)=>n+g.steps,0),negativeCases:j.negatives.length,games:j.results.map(g=>({seed:g.seed,steps:g.steps,result:g.winner,traceSHA:g.sha,saveSHA:g.saveSHA}))},media:{status:"no full delivery, independent art/voice/permission/playback evidence"},targetModes:{identity:"unknown-version-eligibility",ranked:"unknown-current-eligibility",enabled:[]},reproduce:{tests:tests.map(p=>"nsh test "+p),replays:replay.map(p=>"node "+p),full:"node tools/ci.mjs code proof"},accepted:false,disposition:"isolated-producer-skill-slice; migrate and rerun on exact I target; other variants and skills not certified"}],pending:[]};
 }catch(e){return {schema:"opensha-hero-production-handoff/1",productionCommit:ref,report:publicRef(report),purpose:"unbound slice",formalComplete:0,rows:[],pending:[{reason:e.message,disposition:"hold-unbound-producer-evidence"}]};}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const {values:v}=parseArgs({options:{root:{type:"string"},production:{type:"string"},report:{type:"string"},slice:{type:"boolean"}},strict:true});assert(v.root&&v.production&&v.report);console.log(JSON.stringify((v.slice?discoverSlice:discoverPatches)(v.root,v.production,v.report),null,2));}
 catch(e){console.error(e.message);process.exitCode=2;}
}
