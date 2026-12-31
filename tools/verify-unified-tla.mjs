import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runtimeWindows} from "./runtime-windows.mjs";
import {summarizeTlc} from "./tlc-results.mjs";
import {runtimeFile} from "./effect-runtime/samples.mjs";
import {runtimeBus} from "./runtime-bus.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=resolve(root,".nsh/ci/reports/unified/tlc");
const directory=resolve(root,"formal/tla");
mkdirSync(work,{recursive:true});
rmSync(resolve(work,"summary.json"),{force:true});
const url="https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar";
// v1.8.0 release asset 978605354, built from tlaplus@76957193632d.
const digest="31fe0a81bb10c68f42b1a3fbfb9b3134122e866bfe6191869291b4d41a55191c";
const jar=resolve(process.env.TLA2TOOLS_JAR??resolve(root,".nsh/tools/tla2tools-1.8.0-"+digest.slice(0,12)+".jar"));
if(!existsSync(jar)){
  assert.ok(!process.env.TLA2TOOLS_JAR,"TLA2TOOLS_JAR does not exist");
  mkdirSync(resolve(root,".nsh/tools"),{recursive:true});
  const response=await fetch(url,{signal:AbortSignal.timeout(120_000)});
  assert.ok(response.ok,"TLC download failed: "+response.status);
  const data=Buffer.from(await response.arrayBuffer());
  assert.equal(createHash("sha256").update(data).digest("hex"),digest,"TLC release digest mismatch");
  writeFileSync(jar,data);
}
assert.equal(createHash("sha256").update(readFileSync(jar)).digest("hex"),digest,"Unexpected TLC release");
const input=(name)=>({
  name,config:readFileSync(resolve(directory,name+".cfg"),"utf8"),
  source:readFileSync(resolve(directory,name+".tla"),"utf8"),
});
const actual=input("RuntimeEffects");
const effect=input("EffectScheduler"),settlement=input("EffectSettlement");
const stack=resolve(directory,"EffectStack.tla"),stackSource=readFileSync(stack,"utf8");
const scheduler=input("UnifiedScheduler"),resource=input("ResourceWindows");
const turn=input("TurnWindows"),runtime=input("RuntimeWindows"),bus=input("RuntimeBus");
const shared=resolve(directory,"DecisionWindows.tla"),sharedSource=readFileSync(shared,"utf8");
const traces=runtimeWindows(),evidence=JSON.stringify(traces)+"\n";
const dataPath=resolve(work,"runtime-windows.json");
writeFileSync(dataPath,evidence);
const lengths=paths=>paths.reduce((sum,p)=>sum+p.rows.length,0);
const commands=traces.windows.flatMap(w=>w.rows);
const corruptions=[...traces.games,...traces.windows].flatMap(path=>
  path.rows.flatMap(r=>r.negative.map(n=>n.name)));
const collisions=traces.windows.flatMap(w=>w.rows.filter(r=>r.retimed).map(r=>w.name));
assert.deepEqual(collisions,["closing","rescue"],"Missing a same-seat, same-payload race");
assert.equal(new Set(corruptions).size,corruptions.length);
const samples={games:traces.games.map(g=>({seed:g.seed,decisions:g.rows.length})),
  windows:traces.windows.map(({name,game,start,stop,restores})=>({name,game,start,stop,restores})),
  decisions:lengths(traces.games),accepted:commands.filter(r=>r.accepted).length,
  rejected:commands.filter(r=>!r.accepted).length,collisions,corruptions};
assert.ok(samples.rejected>0&&corruptions.length>0);
assert.equal(samples.accepted,traces.windows.reduce((n,w)=>n+w.stop-w.start,0));

const paths=runtimeBus(),busSteps=paths.flatMap(p=>p.steps);
const busFile=resolve(work,"runtime-bus.json"),busEvidence=JSON.stringify(paths)+"\n";
writeFileSync(busFile,busEvidence);
const countBus=op=>busSteps.filter(s=>s.op===op).length;
const replay={paths:paths.length,labels:busSteps.length,replies:countBus("reply"),
  rejections:countBus("reject"),restores:countBus("recover"),commitments:countBus("pay"),
  suppressed:busSteps.filter(s=>s.op==="signal"&&s.key===2&&s.child===0).length,
  corruptions:busSteps.flatMap(s=>s.negative.map(n=>n.name))};
assert.equal(replay.paths,4+16,"Missing binary choice paths");
assert.equal(replay.suppressed,16,"Missing active child recursion checks");
assert.equal(replay.restores,replay.paths);
for(const name of ["active-reentry","foreign-client","foreign-seat","nonboolean-answer"])
  assert.ok(replay.corruptions.includes(name),"Missing bus control "+name);

// In a full proof run Lean has just checked the entire corpus. Bind this
// sample to that exact process output. Standalone TLC runs recapture the
// games in a clean Node module graph, without requiring a Lean installation.
const digestOf=text=>createHash("sha256").update(text).digest("hex");
assert.ok(process.argv.length<=3);
let expected=process.argv[2];
if(expected===undefined){
  const result=spawnSync(process.execPath,["tools/effect-runtime/samples.mjs"],
    {cwd:root,encoding:"utf8",windowsHide:true,timeout:180_000});
  if(result.error)throw result.error;
  assert.equal(result.status,0,result.stderr);
  expected=JSON.parse(result.stdout.match(/^STACK_SAMPLES (.+)$/m)[1]).sha256;
}
assert.match(expected,/^[a-f0-9]{64}$/);
const collected=readFileSync(runtimeFile,"utf8");
assert.equal(digestOf(collected),expected,"Wrong stack sample");
const sampled=JSON.parse(collected);
const stackReplay={versions:sampled.versions,byGame:sampled.byGame,paths:sampled.paths.length,
  edits:sampled.paths.reduce((n,p)=>n+p.steps.length,0),features:sampled.features};
assert.equal(stackReplay.versions,79);
for(const [domain,count] of [["identity",21],["laboratory",11],["contest",5]])
  assert.ok(stackReplay.byGame.filter(g=>g.domain===domain).length>=count,"Missing "+domain+" games");
assert.equal(new Set(stackReplay.features.filter(x=>x.startsWith("pop."))).size,149);
assert(stackReplay.features.some(x=>x.startsWith("unwind.")));
assert.equal(stackReplay.paths,stackReplay.byGame.reduce((n,g)=>n+g.segments,0));
assert(sampled.paths.every(p=>p.steps.length>0&&p.steps.length<=48));
assert(stackReplay.edits>=1000);
for(const key of ["push","insert","erase","retain","pop","replace","interrupt","batch","order"])
  assert(stackReplay.features.includes(key),"Missing edit "+key);

function weaken(model,key){
  const checked=new RegExp("^\\s*"+key+" = TRUE\\s*$","gm");
  assert.equal([...model.config.matchAll(checked)].length,1,"Expected exactly one enabled "+key);
  const config=model.config.replace(checked,"  "+key+" = FALSE");
  // Only shorten the original abstract counterexample searches. Actual
  // trace replays require the crash that occurs in the captured input.
  const omitCrash=model===scheduler||(model===resource&&key!=="CheckRecovery");
  return omitCrash?config.replace("MaxCrashes = 1","MaxCrashes = 0"):config;
}
function negative(model,name,key,failure){
  return {model,name,config:weaken(model,key),failure};
}
function reach(model,name,invariant){
  return {model,name,config:model.config+"\nINVARIANT "+invariant+"\n",failure:invariant,witness:true};
}
function temporal(model,name,config,property){
  // Isolate the temporal target so an unrelated branch cannot explain failure.
  const start=config.indexOf("PROPERTIES");
  assert.ok(start>0&&config.slice(start).split(/\s+/).includes(property));
  return {model,name,config:config.slice(0,start)+"PROPERTY "+property+"\n",temporal:property};
}
const cases=[
  {model:actual,name:"runtime-effects",config:actual.config},
  negative(actual,"trace-allow-zero","CheckAdmission","RejectBadEdit"),
  negative(actual,"trace-append-at-depth","CheckDepth","ExactEdit"),
  negative(actual,"trace-reverse-kept","CheckOrder","ExactEdit"),
  negative(actual,"trace-duplicate-delivery","CheckRemoval","ExactEdit"),
  {model:effect,name:"effect-scheduler",config:effect.config},
  negative(effect,"partial-batch","CheckAdmit","Admitted"),
  negative(effect,"wrong-depth","CheckDepth","DispatchOrder"),
  negative(effect,"reversed-filter","CheckOrder","DispatchOrder"),
  negative(effect,"double-delivery","CheckRemoval","NoMint"),
  negative(effect,"exposed-prefix","CheckRollback","ExactRollback"),
  negative(effect,"lost-snapshot","CheckRestore","Restored"),
  reach(effect,"late-abort","NoLateAbort"),
  reach(effect,"committed-after-crash","NoRecoveredCommit"),
  reach(effect,"restart-candidate","NoRetry"),
  {model:settlement,name:"effect-settlement",config:settlement.config},
  negative(settlement,"stale-claim","CheckSource","FreshAcquisition"),
  negative(settlement,"stale-payment","CheckDebit","OwnedDebit"),
  negative(settlement,"dead-recipient","CheckLife","LiveCommit"),
  negative(settlement,"missing-material","CheckRequired","OptionalExpiry"),
  negative(settlement,"partial-transfer","CheckRollback","ExactRollback"),
  reach(settlement,"processing-race","NoProcessingRace"),
  reach(settlement,"discard-race","NoDiscardRace"),
  reach(settlement,"rollback-after-recovery","NoSpentRollback"),
  temporal(scheduler,"undelivered-request",weaken(scheduler,"CheckReject"),"EventuallyDrained"),
  {model:resource,name:"reset-on-restore",config:weaken(resource,"CheckRecovery"),action:"RecoverExact"},
  temporal(resource,"no-progress",resource.config.replace("SPECIFICATION Spec","SPECIFICATION Unfair"),"Finished"),
  {model:scheduler,name:"scheduler",config:scheduler.config},
  negative(scheduler,"missing-serial","CheckSerial","CurrentRevision"),
  negative(scheduler,"missing-active-key","CheckActive","NoReentry"),
  {model:resource,name:"resource-windows",config:resource.config},
  negative(resource,"conflicting-debit","CheckAvailable","ExclusiveDebit"),
  negative(resource,"early-settlement","CheckBarrier","NestedBarrier"),
  negative(resource,"public-preview","CheckVisibility","PrivateChoice"),
  negative(resource,"lost-commit","CheckCommit","SavedExactly"),
  reach(resource,"recover-and-finish","NoRecoveredSettlement"),
  reach(resource,"competing-material","NoConflictingChoice"),
  {model:turn,name:"turn-windows",config:turn.config},
  negative(turn,"foreign-seat","CheckOwner","OwnerOnly"),
  negative(turn,"stale-window","CheckSerial","CurrentAnswer"),
  negative(turn,"repeat-opening","CheckQuota","Quota"),
  negative(turn,"early-parent","CheckTop","Lifo"),
  negative(turn,"early-expiry","CheckLifetime","TurnLifetime"),
  negative(turn,"unexpired-terminal","CheckExpiry","TerminalExpiry"),
  reach(turn,"same-seat-collision","NoStaleCollision"),
  reach(turn,"late-terminal-reply","NoLateDelivery"),
  {model:runtime,name:"runtime-windows",config:runtime.config},
  {model:bus,name:"runtime-bus",config:bus.config},
  negative(bus,"bus-stale-reply","CheckSerial","CanConsume"),
  negative(bus,"bus-active-reentry","CheckActive","RejectActiveReentry"),
];
const results=[];
assert.equal(new Set(cases.map(t=>t.name)).size,cases.length,"Duplicate TLC report name");
for(const test of cases){
  const cfg=resolve(work,test.name+".cfg");
  writeFileSync(cfg,test.config);
  const child=spawnSync(process.env.JAVA??"java",["-XX:ActiveProcessorCount=1","-XX:+UseParallelGC","-Xmx1024m","-cp",jar,
    "tlc2.TLC","-workers","1","-fp","0","-seed","1","-noGenerateSpecTE",
    "-config",cfg,"-metadir",resolve(work,test.name+"-states"),test.model.name+".tla"],
    {cwd:directory,encoding:"utf8",windowsHide:true,maxBuffer:16*1024*1024,timeout:test.model===scheduler?420_000:180_000});
  if(child.error)throw child.error;
  const text=(child.stdout??"")+(child.stderr??"");
  writeFileSync(resolve(work,test.name+".log"),text);
  assert.equal(readFileSync(cfg,"utf8"),test.config,"TLC configuration changed");
  results.push({...summarizeTlc(test,child.status,text),configSha256:digestOf(test.config)});
  if(!test.failure&&!test.temporal&&!test.action){
    if(test.model===actual)assert.equal(results.at(-1).distinct,
      stackReplay.paths+stackReplay.edits,"Incomplete effect traversal");
    if(test.model===scheduler)assert.equal(results.at(-1).distinct,319275,"Scheduler exploration changed");
    if(test.model===turn)assert.equal(results.at(-1).distinct,278,"Window exploration changed");
    if(test.model===resource)assert.equal(results.at(-1).distinct,389,"Resource exploration changed");
    if(test.model===effect)assert.equal(results.at(-1).distinct,3103,"Stack exploration changed");
    if(test.model===settlement)assert.equal(results.at(-1).distinct,6020,"Settlement exploration changed");
  }
  if(test.model===runtime){
    // One state for each initial observation and every subsequent attempt.
    assert.equal(results.at(-1).distinct,samples.decisions+commands.length+
      traces.games.length+traces.windows.length,"Incomplete runtime trace traversal");
  }
  if(test.model===bus&&!test.failure){
    assert.equal(results.at(-1).distinct,paths.length+busSteps.length,"Incomplete bus traversal");
  }
  console.log("TLC "+test.name+": "+results.at(-1).outcome);
}
const bounds=new Map([
  [actual,{versions:stackReplay.versions,games:stackReplay.byGame.length,paths:stackReplay.paths,maxEdits:48}],
  [effect,{parents:2,reactions:2,inserted:2,edits:1,maxPending:6,maxCrashes:1}],
  [settlement,{seats:2,physicalCards:2,parentJobs:2,initialBoards:8,interruptBatches:8,
    maxInterrupts:1,maxChildJobs:2,maxPending:4,maxLifeChanges:1}],
  [scheduler,{keys:2,seats:2,clients:2,physicalCards:2,maxCrashes:1,choicesPerKey:2}],
  [resource,{physicalCards:3,committedCards:2,competingDebits:1,maxCrashes:1,responseWindows:2}],
  [turn,{seats:5,clients:2,delayedProposals:1,turnChanges:1,delayedDebits:1,nestedOffers:2,marketRecipients:2}],
  [runtime,{games:traces.games.length,windows:traces.windows.length}],
  [bus,{paths:paths.length,keys:2,choicesPerKey:2,maxCrashes:1}],
]);
const report={schemaVersion:5,tool:{url,sha256:digest},
  models:[...bounds].map(([model,limits])=>({
    name:model.name,modelSha256:digestOf(model.source),configSha256:digestOf(model.config),
    ...([turn,runtime].includes(model)?{decisionWindowsSha256:digestOf(sharedSource)}:{}),
    ...([effect,actual].includes(model)?{effectStackSha256:digestOf(stackSource)}:{}),
    ...(model===bus?{unifiedSchedulerSha256:digestOf(scheduler.source)}:{}),
    bounds:limits,
  })),
  observations:{sha256:digestOf(evidence),...samples},
  effects:{sha256:expected,...stackReplay},
  bus:{sha256:digestOf(busEvidence),...replay},
  assumption:"Weak fairness of valid progress, a valid owner response, and atomic durable commit.",
  claim:"Finite scheduling and payment models. RuntimeEffects, RuntimeWindows and RuntimeBus check finite reducer traces only.",
  results};
for(const model of bounds.keys()){
  assert.deepEqual(input(model.name),model,"TLC input changed during checking");
}
assert.equal(readFileSync(stack,"utf8"),stackSource,"Effect relation changed");
assert.equal(readFileSync(shared,"utf8"),sharedSource,"Shared transition relation changed");
assert.equal(readFileSync(runtimeFile,"utf8"),collected,"Stack observations changed");
assert.equal(readFileSync(dataPath,"utf8"),evidence,"Runtime observations changed");
assert.equal(readFileSync(busFile,"utf8"),busEvidence,"Bus observations changed");
writeFileSync(resolve(work,"summary.json"),JSON.stringify(report,null,2)+"\n");
const searches=results.filter(t=>!t.invariant&&!t.temporal&&!t.action&&![runtime.name,bus.name,actual.name].includes(t.module));
console.log("TLC explored "+searches.map(t=>t.module+"="+t.distinct).join(", ")+
  " distinct states, rejected "+cases.filter(t=>(t.failure||t.temporal||t.action)&&!t.witness).length+" weakened models and reached "+
  cases.filter(t=>t.witness).length+" witness states.");
console.log("TLC checked "+samples.decisions+" full-game decisions and "+commands.length+
  " focused attempts, rejecting "+corruptions.length+" corrupted observations.");
console.log("TLC checked "+replay.labels+" bus labels across "+replay.paths+
  " paths, rejecting "+replay.corruptions.length+" corrupted labels.");
console.log("TLC checked "+stackReplay.edits+" edits across "+stackReplay.paths+
  " segments, checking one malformed edit and one false result per step.");
