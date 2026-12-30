// Play full identity, laboratory and contest games, compare each intermediate stack
// and every delivery with EffectTrace, then export a coverage sample for
// RuntimeEffects.tla. Keep all engine imports after loadObservedHost.
import {captureGames} from "./effect-runtime/games.mjs";
import {saveSamples} from "./effect-runtime/samples.mjs";
import {joinCoverage,requireLiveShapes} from "./effect-runtime/coverage.mjs";
import {html} from "./capability-map/report.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync,rmSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=resolve(root,".nsh/verify/effect-runtime"),out=resolve(root,".nsh/ci/reports/unified/effect-runtime.json");
const lean=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
mkdirSync(resolve(out,".."),{recursive:true});
rmSync(out,{force:true});
rmSync(resolve(out,"../effect-map.html"),{force:true});
rmSync(resolve(out,"../skill-execution.json"),{force:true});

function replay(label,history,reject=false,domain="identity"){
  const file=resolve(work,label+".ndjson");
  writeFileSync(file,JSON.stringify(history)+"\n");
  const mode=reject?"prefix":domain==="identity"?"verify":domain;
  const result=spawnSync(lean,[mode,file],{encoding:"utf8",windowsHide:true,timeout:90_000});
  if(result.error)throw result.error;
  assert.equal(result.status,reject?1:0,label+" "+result.stdout+" "+result.stderr);
  if(reject)assert.match(result.stderr,/invalid reaction choice or history/);
  else assert(result.stdout.includes((history.moves??history.steps).length+" submitted moves."),result.stdout);
  rmSync(file);
}

// The reducer used to record the follow-up attack triggered by a weapon
// while both checkers counted only direct plays and responses. Do not
// drop the interrupted use or let the repeated suit mint another offer.
let controlled;
const real=await captureGames((seed,history,domain,game)=>{
  replay(domain+"-"+game+"-"+seed,history,false,domain);
  if(domain==="identity"&&seed===41025)controlled=history;
});
const {certify}=await import("../engine/kernel.ts");
const {checkEffectInputs}=await import("./verify-effect-port.mjs");
const {probeVariants}=await import("./effect-runtime/probes.mjs");
const {moves,initial}=controlled;
const index=12,before=moves[index-1].next,{next,action}=moves[index];
assert.equal(action.kind,0);
assert(before.followUps.includes(action.choice));
assert.deepEqual(next.transfers,[{id:36,src:19,dst:2,bottom:false}]);
assert.deepEqual(next.pilot.suitTrack,{...before.pilot.suitTrack,last:3});
assert.deepEqual(next.pilot.suitTrack.pending,[2]);
const changes={omitSerial:{last:2},extraSerial:{last:4},mint:{pending:[2,3]},
  eraseParent:{pending:[]},fictitiousSuit:{suits:[0,1,3,2]}};
for(const [label,change] of Object.entries(changes)){
  const altered=structuredClone(next);
  Object.assign(altered.pilot.suitTrack,change);
  assert.throws(()=>certify(before,altered,action),/Reaction choice or history/,label);
  replay(label,{initial,moves:[...moves.slice(0,index),{action,next:altered}]},true);
}

const synthetic=probeVariants(real.host,real.contractFor,real.identify);
const map=joinCoverage(real.map,real,synthetic.probes);
const witnessed=new Map(real.execution.programs.map(p=>[p.id,p]));
for(const profile of map.profiles.filter(p=>p.product))for(const id of profile.ruleIds){
  const program=witnessed.get(id);
  assert(program,"Absent or reused program witness "+id);
  assert.equal(program.versionKey,profile.version);
  assert.equal(program.key,profile.key);
  assert.equal(program.material,profile.product.material);
  witnessed.delete(id);
}
assert.equal(witnessed.size,0,"Witnesses without an installed skill profile");
const {fixtures,...coverage}=map.runtime;
requireLiveShapes(map);
assert.equal(coverage.shapes,312);
assert.equal(coverage.kinds,map.effects.length,
  "Missing live delivery "+map.effects.filter(e=>!e.liveDeliveries).map(e=>e.kind));
function rows(run){
  return [...run.paths.map(({context,pending,steps},i)=>({
    domain:"trace",label:"segment "+i,input:{context,pending,edits:steps.map(x=>x.edit)},
    expected:steps.map(x=>x.expected),
  })),...run.admissions,...run.mutations];
}

const cases=[...rows(real),...rows(synthetic)];
const results=checkEffectInputs(cases);
const digest=createHash("sha256");
for(let i=0;i<cases.length;i++){
  const {domain,input,label,expected}=cases[i];
  assert.deepEqual(results[i],expected,"Effect differential "+i+" "+label);
  digest.update(JSON.stringify({domain,input,expected})+"\n");
}
function summarize(run){
  const {paths,kinds,counts,mutations,admissions}=run;
  return {kinds:kinds.length,segments:paths.length,
    edits:paths.reduce((n,path)=>n+path.steps.length,0),counts,
    admissions:admissions.length,rejections:mutations.length};
}
const games=summarize(real),variants=summarize(synthetic);
const continuity=Object.fromEntries(Object.keys(real.games[0].continuity)
  .map(key=>[key,real.games.reduce((n,g)=>n+g.continuity[key],0)]));
assert.ok(continuity.noEdits>0&&continuity.carried>=continuity.restoredJobs);
assert.equal(real.versions,79);
assert.ok(games.kinds>=90&&games.edits>=80000&&games.rejections>=700);
assert.ok(variants.rejections>=700&&variants.kinds===149&&variants.segments===312);
for(const op of ["push","insert","replace","erase","retain","pop","peek","immediate"])
  assert(games.counts[op]>0,"Missing operation "+op);
const summary={versions:real.versions,games:real.games.length,
  moves:real.games.reduce((n,g)=>n+g.moves,0),restores:real.games.filter(g=>g.cold).length,
  historyRejections:Object.keys(changes).length,runtime:games,synthetic:variants,coverage,continuity,execution:real.execution.stats,
  sample:saveSamples(real),sha256:digest.digest("hex"),mismatches:0};
writeFileSync(out,JSON.stringify({...summary,fixtures,observedKinds:real.kinds,
  delivered:map.effects.flatMap(e=>e.shapes.filter(s=>s.delivery).map(s=>s.delivery)),
  mutations:real.mutations.map(x=>x.label),variants:synthetic.labels,
  claim:"Admission and scheduler projection only. The shape probes execute no game mechanics."},null,2)+"\n");
writeFileSync(resolve(out,"../skill-execution.json"),JSON.stringify(real.execution,null,2)+"\n");
writeFileSync(resolve(out,"../effect-map.html"),html({...map,execution:real.execution}));
console.log("EFFECT_RUNTIME "+JSON.stringify(summary));
