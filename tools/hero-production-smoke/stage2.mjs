import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync,execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {pins} from "./dispatch.mjs";
import {executorSmoke} from "./stage2-executor.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
const sha=b=>createHash("sha256").update(b).digest("hex");
const stageOne="fd76e013090642c164e1f168ccae94430c60368f",handoffRef="e52a80e8efdd6b08863b797d9cb1f53a7e0da6cb",executorRef="3cd994ee6aa68b71f190896e4f2c79fef9715b99";
const sourceProduction="256b495a24452823b34425c40dd9498a6971a438";
function run(file,args=[],want=0){const r=spawnSync(process.execPath,[resolve(root,file),...args],{cwd:root,timeout:300000,maxBuffer:64*1024*1024});if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,want,r.stderr.toString().slice(0,800));if(want===2){assert.equal(r.stdout.length,0);return {stderr:r.stderr.toString()};}return r.stdout;}
export function main(argv=[]){
 assert.equal(argv.length,0,"stage2 offline smoke accepts no real service or send arguments");
 const status=()=>execFileSync("git",["-C",root,"status","--porcelain=v1","--untracked-files=all"]),before=status();
 const tmp=mkdtempSync(join(tmpdir(),"opensha-production-stage2-"));
 try{
  // Re-run the existing stage-one integration, not a saved fabricated result.
  const report1raw=run("tools/hero-production-smoke/index.mjs"),receipt=JSON.parse(readFileSync(join(root,"tools/hero-production-smoke/receipt.json"),"utf8"));
  assert.equal(sha(report1raw),receipt.outputSha256,"stage-one output changed");const report1=JSON.parse(report1raw);assert.equal(report1.service.actualDispatch,0);assert.equal(report1.rework.summary.complete,0);
  const planRaw=run("tools/hero-dispatch/index.mjs",["--root",root,"--coord-ref",pins.coord,"--handoff-ref",pins.handoff,"--gate-ref",pins.gate,"--gate-root",root,"--occupancy",join(root,"tools/hero-dispatch/occupancy-20261227-2311.json"),"--replay-snapshot","--simulate"]);
  assert.equal(sha(planRaw),"e92bbfc61123bde4a1ba81ae21ebbe4fca4444fba336af0803de087c6bf23b8d");
  const executor=executorSmoke(root,tmp,planRaw);
  // Old stage-two proof always executes the exact old standalone reader bytes,
  // even if a later compatible integration imports new discovery components.
  const pinnedReader=join(tmp,"handoff-e52.mjs"),pinned=(path)=>execFileSync("git",["-C",root,"show",handoffRef+":"+path]);
  writeFileSync(pinnedReader,pinned("tools/hero-production-handoff/index.mjs"));
  const manifest=join(root,"tools/hero-production-handoff/h4b-03.json");assert.ok(readFileSync(manifest).equals(pinned("tools/hero-production-handoff/h4b-03.json")));
  const handoffRaw=run(pinnedReader,["--root",root,"--manifest",manifest]),handoff=JSON.parse(handoffRaw);
  assert.equal(handoff.schema,"opensha-hero-production-handoff/1");assert.equal(handoff.productionCommit,sourceProduction);assert.equal(handoff.formalComplete,0);assert.equal(handoff.rows.length,3);
  assert.ok(handoff.rows.every(r=>r.accepted===false&&r.disposition.includes("producer-candidate")));
  const distinct=handoff.rows.map(r=>({versionKey:r.versionKey,evidenceKind:r.replay.kind,matches:r.replay.matches??null,moves:r.replay.moves??null,accepted:r.accepted,followup:r.followup?.fullRecheckRequired??false}));
  // The producer handoff is a different schema and cannot be passed to #70
  // as if it were an independently authorized exact pilot receipt index.
  const forged=join(tmp,"not-an-acceptance-index.json");writeFileSync(forged,handoffRaw);
  const reject=run("tools/hero-rework/index.mjs",["--root",root,"--candidate","5ef88e2beca6aa18fc5aafda52b66f092a15cf87","--roster",join(root,"tools/hero-rework/fixtures/identity-roster.csv"),"--roster-sha","b86adc6f2050df4b306af989c194551f5b8fd9411d8dd41595470840a4298d42","--pilot-index",forged,"--pilot-index-sha",sha(handoffRaw)],2);assert.match(reject.stderr,/pilot index binding/);
  assert.ok(status().equals(before),"stage2 mutated repository status");
  const out={schema:"opensha-production-smoke-stage2/1",kind:"offline-only-no-real-writes-or-sends",sourceRefs:{...pins,stageOne,handoffAdapter:handoffRef,executor:executorRef},stageOne:{sha256:sha(report1raw),productionObservations:report1.rework.summary.evidenceObservations,formalComplete:0,actualSends:0},executor,handoff:{sha256:sha(handoffRaw),sourceCommit:sourceProduction,schema:handoff.schema,formalComplete:0,rows:distinct,producerHandoffCannotAuthorizeGate:true},service:{queried:false,actualAdmission:"not-called",actualWrites:0,actualSends:0,materialFetched:0,formalComplete:0}};
  console.log(JSON.stringify(out,null,2));return out;
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.stack??String(e));process.exitCode=1;}}
