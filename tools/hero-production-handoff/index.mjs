import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
export const sha=(s)=>createHash("sha256").update(s).digest("hex");
export const full=s=>typeof s==="string"&&/^[0-9a-f]{40}$/.test(s);
export const digest=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
export const prefix="docs/tasks/hero-bundles/";
export function git(root,args){
 const r=spawnSync("git",["-C",root,...args],{maxBuffer:16*1024*1024});
 assert.equal(r.status,0,String(r.stderr||r.error));return r.stdout;
}
function file(root,ref,path,expected){
 assert(full(ref)&&digest(expected));
 assert(/^docs\/tasks\/hero-bundles\/[\w.-]+(?:\/[\w.-]+)*$/.test(path)&&!path.split("/").includes(".."),"unsafe path");
 const body=git(root,["cat-file","blob",ref+":"+path]);
 const blob=git(root,["rev-parse",ref+":"+path]).toString().trim();
 assert.equal(sha(body),expected,"sha mismatch: "+path);
 assert.equal(createHash("sha1").update("blob "+body.length+"\0").update(body).digest("hex"),blob);
 return {path,blob,sha256:expected,body};
}
export const publicRef=({body,...ref})=>ref;
function patchInfo(root,ref,rel,expected,test){
 assert(/^\.\.\/patches\/[\w.-]+\.patch$/.test(rel));
 const x=file(root,ref,prefix+rel.slice(3),expected),s=x.body.toString();
 assert(s.startsWith("diff --git a/")&&s.includes(`diff --git a/${test} b/${test}`),"missing actual test diff");
 return publicRef(x);
}
export function handoff(root,m){
 assert.equal(m.schema,"opensha-hero-production-handoff-input/1");
 assert(full(m.productionCommit)&&full(m.baseline));
 assert.equal(git(root,["cat-file","-t",m.baseline]).toString().trim(),"commit");
 const report=file(root,m.productionCommit,prefix+"H4-03B.md",m.reportSha256);
 const seen=new Set();assert(Array.isArray(m.rows)&&m.rows.length>0);
 const rows=m.rows.map(row=>{
  const key=row.versionKey;assert(/^msgs-\d+-classic$/.test(key)&&!seen.has(key));seen.add(key);
  assert(/^tests\/h4b-[\w-]+\.test\.ts$/.test(row.test));
  assert(/^node tools\/verify-h4b-[\w-]+\.mjs$/.test(row.replayCommand));
  const delivery=file(root,m.productionCommit,prefix+"deliveries/"+key+".json",row.deliverySha256),d=JSON.parse(delivery.body);
  assert.equal(d.versionKey,key);assert.equal(d.approved,false);assert.equal(d.integrated,"待I接入");
  const c=d.integration_candidate;assert.equal(c.baseline,m.baseline);assert(full(c.tree));
  const patch=patchInfo(root,m.productionCommit,c.patch,row.patchSha256,row.test);
  assert.equal(d.voice.every(v=>v.approved===false),true,"unexpected approved voice; cannot classify");
  const media={portrait:d.portrait_accepted,voice:d.voice_accepted,recording:d.recording,profile:d.profile_accepted,lines:d.lines_accepted,independentReview:d.independent_review};
  let replay;
  if(c.replay){
   assert(/^\.\.\/patches\/[\w.-]+\.json$/.test(c.replay));
   const x=file(root,m.productionCommit,prefix+c.replay.slice(3),row.replaySha256),games=JSON.parse(x.body);
   assert(Array.isArray(games)&&games.length>0);
   for(const g of games)assert(Number.isInteger(g.steps)&&g.steps>0&&typeof g.result==="string"&&digest(g.traceSHA)&&digest(g.saveSHA));
   replay={kind:"producer-reported-real-replay-summary",...publicRef(x),matches:games.length,moves:games.reduce((n,g)=>n+g.steps,0),games:games.map(g=>({seed:g.seed,steps:g.steps,result:g.result,traceSHA:g.traceSHA,saveSHA:g.saveSHA}))};
  }else {assert.equal(row.replaySummary,"report-only");replay={kind:"producer-report-only",report:publicRef(report),note:"No separately pinned JSON; do not invent one."};}
  let followup;
  if(c.privacyFollowup){assert(full(c.privacyTree));followup={patch:patchInfo(root,m.productionCommit,c.privacyFollowup,row.followupSha256,row.test),tree:c.privacyTree,status:c.privacyStatus,fullRecheckRequired:true};}
  return {versionKey:key,name:d.name,revision:d.revision,source:d.source,skills:d.skills.map(s=>({skillId:s.skillId,title:s.title,source:s.source,revision:s.revision})),delivery:publicRef(delivery),baseline:m.baseline,patch,reportedTree:c.tree,reportedStatus:c.status,followup,replay,media,targetModes:d.targetModes,reproduce:{test:`nsh test ${row.test}`,replay:row.replayCommand,full:"node tools/ci.mjs code proof"},accepted:false,disposition:"isolated-producer-candidate; migrate and rerun on exact I target"};
 });
 return {schema:"opensha-hero-production-handoff/1",productionCommit:m.productionCommit,baseline:m.baseline,report:publicRef(report),purpose:"read-only producer handoff, NOT hero-acceptance receipt or hero-rework pilot index",formalComplete:0,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const {values}=parseArgs({options:{root:{type:"string"},manifest:{type:"string"}},strict:true});assert(values.root&&values.manifest);console.log(JSON.stringify(handoff(values.root,JSON.parse(readFileSync(values.manifest,"utf8"))),null,2));}
 catch(e){console.error(e.message);process.exitCode=2;}
}
