import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runtimeWindows} from "./runtime-windows.mjs";
import {runtimeBus} from "./runtime-bus.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=resolve(root,".nsh/ci/reports/unified/tlc");
const directory=resolve(root,"formal/tla");
mkdirSync(work,{recursive:true});
rmSync(resolve(work,"summary.json"),{force:true});
const url="https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar";
const digest="660e7b331afbf57249801377f8352d12d953c838bf94e1dedd6b4c42bc6766c8";
const jar=resolve(process.env.TLA2TOOLS_JAR??resolve(root,".nsh/tools/tla2tools-1.8.0.jar"));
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
assert.ok(replay.corruptions.length>0);

function weaken(model,key){
  const checked=new RegExp("^\\s*"+key+" = TRUE\\s*$","gm");
  assert.equal([...model.config.matchAll(checked)].length,1,"Expected exactly one enabled "+key);
  const config=model.config.replace(checked,"  "+key+" = FALSE");
  // Only shorten the original abstract counterexample searches. Actual
  // trace replays require the crash that occurs in the captured input.
  return model===scheduler||model===resource?config.replace("MaxCrashes = 1","MaxCrashes = 0"):config;
}
function negative(model,name,key,failure){
  return {model,name,config:weaken(model,key),failure};
}
function reach(model,name,invariant){
  return {model,name,config:model.config+"\nINVARIANT "+invariant+"\n",failure:invariant,witness:true};
}
const cases=[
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
  negative(bus,"bus-active-reentry","CheckActive","RejectCorruptions"),
];
const results=[];
for(const test of cases){
  const cfg=resolve(work,test.name+".cfg");
  writeFileSync(cfg,test.config);
  const child=spawnSync(process.env.JAVA??"java",["-XX:ActiveProcessorCount=1","-XX:+UseParallelGC","-Xmx1024m","-cp",jar,
    "tlc2.TLC","-workers","1","-fp","0","-seed","1","-noGenerateSpecTE",
    "-config",cfg,"-metadir",resolve(work,test.name+"-states"),test.model.name+".tla"],
    {cwd:directory,encoding:"utf8",windowsHide:true,maxBuffer:16*1024*1024,timeout:180_000});
  if(child.error)throw child.error;
  const text=(child.stdout??"")+(child.stderr??"");
  writeFileSync(resolve(work,test.name+".log"),text);
  if(test.failure){
    assert.notEqual(child.status,0,"TLC accepted a deliberately weakened model");
    assert.ok(text.includes("Invariant "+test.failure+" is violated"),text);
  }else{
    assert.equal(child.status,0,text);
    assert.ok(text.includes("Model checking completed. No error has been found."),text);
    assert.ok(text.includes("Finished checking temporal properties"),"Liveness was not checked");
  }
  const metrics=[...text.matchAll(/([\d,]+) states generated, ([\d,]+) distinct states found/g)].at(-1);
  assert.ok(metrics&&Number(metrics[2].replaceAll(",",""))>1,"No nontrivial state exploration was reported");
  results.push({module:test.model.name,name:test.name,outcome:test.witness?"reachable":test.failure?"expected counterexample":"passed",
    invariant:test.failure??null,generated:metrics?Number(metrics[1].replaceAll(",","")):null,
    distinct:metrics?Number(metrics[2].replaceAll(",","")):null});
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
const digestOf=text=>createHash("sha256").update(text).digest("hex");
const bounds=new Map([
  [scheduler,{keys:2,seats:2,clients:2,physicalCards:2,maxCrashes:1,choicesPerKey:2}],
  [resource,{physicalCards:3,committedCards:2,competingDebits:1,maxCrashes:1,responseWindows:2}],
  [turn,{seats:5,clients:2,delayedProposals:1,turnChanges:1,delayedDebits:1,nestedOffers:2,marketRecipients:2}],
  [runtime,{games:traces.games.length,windows:traces.windows.length}],
  [bus,{paths:paths.length,keys:2,choicesPerKey:2,maxCrashes:1}],
]);
const report={schemaVersion:3,tool:{url,sha256:digest},
  models:[...bounds].map(([model,limits])=>({
    name:model.name,modelSha256:digestOf(model.source),configSha256:digestOf(model.config),
    ...([turn,runtime].includes(model)?{decisionWindowsSha256:digestOf(sharedSource)}:{}),
    ...(model===bus?{unifiedSchedulerSha256:digestOf(scheduler.source)}:{}),
    bounds:limits,
  })),
  observations:{sha256:digestOf(evidence),...samples},
  bus:{sha256:digestOf(busEvidence),...replay},
  assumption:"Weak fairness of valid progress, a valid owner response, and atomic durable commit.",
  claim:"Finite scheduling and payment models. RuntimeWindows and RuntimeBus check finite reducer traces only.",
  results};
for(const model of bounds.keys()){
  assert.deepEqual(input(model.name),model,"TLC input changed during checking");
}
assert.equal(readFileSync(shared,"utf8"),sharedSource,"Shared transition relation changed");
assert.equal(readFileSync(dataPath,"utf8"),evidence,"Runtime observations changed");
assert.equal(readFileSync(busFile,"utf8"),busEvidence,"Bus observations changed");
writeFileSync(resolve(work,"summary.json"),JSON.stringify(report,null,2)+"\n");
const searches=results.filter(t=>!t.invariant&&![runtime.name,bus.name].includes(t.module));
console.log("TLC explored "+searches.map(t=>t.module+"="+t.distinct).join(", ")+
  " distinct states, rejected "+cases.filter(t=>t.failure&&!t.witness).length+" weakened models and reached "+
  cases.filter(t=>t.witness).length+" witness states.");
console.log("TLC checked "+samples.decisions+" full-game decisions and "+commands.length+
  " focused attempts, rejecting "+corruptions.length+" corrupted observations.");
console.log("TLC checked "+replay.labels+" bus labels across "+replay.paths+
  " paths, rejecting "+replay.corruptions.length+" corrupted labels.");
