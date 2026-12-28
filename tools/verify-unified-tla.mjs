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
const config=readFileSync(resolve(directory,"UnifiedScheduler.cfg"),"utf8");
const source=readFileSync(resolve(directory,"UnifiedScheduler.tla"),"utf8");
function weaken(key){
  const checked=new RegExp("^\\s*"+key+" = TRUE\\s*$","gm");
  assert.equal([...config.matchAll(checked)].length,1,"Expected exactly one enabled "+key);
  return config.replace(checked,"  "+key+" = FALSE").replace("MaxCrashes = 1","MaxCrashes = 0");
}
const cases=[
  {name:"scheduler",config},
  {name:"missing-serial",config:weaken("CheckSerial"),failure:"CurrentRevision"},
  {name:"missing-active-key",config:weaken("CheckActive"),failure:"NoReentry"},
];
const results=[];
for(const test of cases){
  const cfg=resolve(work,test.name+".cfg");
  writeFileSync(cfg,test.config);
  const child=spawnSync(process.env.JAVA??"java",["-XX:+UseParallelGC","-Xmx1536m","-cp",jar,
    "tlc2.TLC","-workers","2","-fp","0","-seed","1","-noGenerateSpecTE",
    "-config",cfg,"-metadir",resolve(work,test.name+"-states"),"UnifiedScheduler.tla"],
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
  results.push({name:test.name,outcome:test.failure?"expected counterexample":"passed",
    invariant:test.failure??null,generated:metrics?Number(metrics[1].replaceAll(",","")):null,
    distinct:metrics?Number(metrics[2].replaceAll(",","")):null});
  console.log("TLC "+test.name+": "+results.at(-1).outcome);
}
const report={schemaVersion:1,tool:{url,sha256:digest},
  modelSha256:createHash("sha256").update(source).digest("hex"),
  configSha256:createHash("sha256").update(config).digest("hex"),
  bounds:{keys:2,seats:2,clients:2,physicalCards:2,maxCrashes:1,choicesPerKey:2},
  assumption:"Weak fairness of valid progress, a valid owner response, and atomic durable commit.",
  claim:"Complete reachable-state check of this finite abstraction; not a proof of the whole host engine.",
  results};
assert.equal(readFileSync(resolve(directory,"UnifiedScheduler.tla"),"utf8"),source,"Model changed during checking");
assert.equal(readFileSync(resolve(directory,"UnifiedScheduler.cfg"),"utf8"),config,"Configuration changed during checking");
writeFileSync(resolve(work,"summary.json"),JSON.stringify(report,null,2)+"\n");
console.log("TLC explored "+results[0].distinct+" distinct scheduler states and rejected both weakened models.");
