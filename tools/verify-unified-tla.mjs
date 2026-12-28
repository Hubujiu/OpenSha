import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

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
function weaken(model,key){
  const checked=new RegExp("^\\s*"+key+" = TRUE\\s*$","gm");
  assert.equal([...model.config.matchAll(checked)].length,1,"Expected exactly one enabled "+key);
  return model.config.replace(checked,"  "+key+" = FALSE").replace("MaxCrashes = 1","MaxCrashes = 0");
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
];
const results=[];
for(const test of cases){
  const cfg=resolve(work,test.name+".cfg");
  writeFileSync(cfg,test.config);
  const child=spawnSync(process.env.JAVA??"java",["-XX:+UseParallelGC","-Xmx1536m","-cp",jar,
    "tlc2.TLC","-workers","2","-fp","0","-seed","1","-noGenerateSpecTE",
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
  console.log("TLC "+test.name+": "+results.at(-1).outcome);
}
const digestOf=text=>createHash("sha256").update(text).digest("hex");
const report={schemaVersion:2,tool:{url,sha256:digest},
  models:[scheduler,resource].map(model=>({
    name:model.name,modelSha256:digestOf(model.source),configSha256:digestOf(model.config),
    bounds:model===scheduler?{keys:2,seats:2,clients:2,physicalCards:2,maxCrashes:1,choicesPerKey:2}:
      {physicalCards:3,committedCards:2,competingDebits:1,maxCrashes:1,responseWindows:2},
  })),
  assumption:"Weak fairness of valid progress, a valid owner response, and atomic durable commit.",
  claim:"Finite-state scheduler and private payment abstractions.",
  results};
for(const model of [scheduler,resource]){
  assert.deepEqual(input(model.name),model,"TLC input changed during checking");
}
writeFileSync(resolve(work,"summary.json"),JSON.stringify(report,null,2)+"\n");
console.log("TLC explored "+results.filter(t=>!t.invariant).map(t=>t.module+"="+t.distinct).join(", ")+
  " distinct states, rejected six weakened models and reached both witness states.");
