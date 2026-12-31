// Drivers sharing a workspace (e.g. both hand-order policies) stay in one
// lane. The second lane owns separate directories. Never relink the Lean
// executable while any of these writers/readers is running.
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";

const root=fileURLToPath(new URL("../",import.meta.url)),execute=promisify(execFile);
const lanes=[
  ["hero-pilot","atlas","rong","loyalty","windows","guo","h207","h3","h3-third","h109",
    "yizan","sun","deng","gifts","h4","kuai","voice-life","h110-cohort","caoang",
    "zhou-classic","h4b-mou-cao","h4b-ren","h4b-zhen","lou","qingjian-migration-host",
    "h2-yang","h2-qian","h2-jie-dai","h3-yue","guan","qingjian-closing"],
  ["h4b-chun","h4b-hao","h4b-hao-high","h4b-xia","h4a-pair","h4a-man","h4b-cao-xiu",
    "h4b-han","h4c-sun-liu","h4b-chen","counters","discard-budget"]
];

export async function verifyReplays(reports){
  const completed=new Set(),expected=lanes.flat();
  assert.equal(new Set(expected).size,expected.length,"duplicate replay driver");
  const failures=[];
  async function run(names){
    for(const name of names){
      const path="tools/verify-"+name+".mjs";
      const args=["qingjian-closing","discard-budget"].includes(name)?["--experimental-strip-types",path]:[path];
      console.log("> node "+args.join(" "));
      const start=Date.now();
      let output;
      try{
        const {stdout,stderr}=await execute(process.execPath,args,{
          cwd:root,windowsHide:true,encoding:"utf8",timeout:20*60_000,maxBuffer:48*1024*1024,
        });
        output=stdout+stderr;
        completed.add(name);
      }catch(error){
        output=(error.stdout??"")+(error.stderr??"");
        console.error(path,output.slice(-3500));
        failures.push(Error(path+" failed ("+(error.code??error.signal)+")"));
      }
      if(reports)writeFileSync(join(reports,"replay-"+name+".log"),output);
      else process.stdout.write(output);
      console.log(name,completed.has(name)?"passed":"failed",Date.now()-start,"ms");
    }
  }
  await Promise.all(lanes.map(run));
  if(failures.length)throw new AggregateError(failures,"Replay verification failed");
  assert.deepEqual(completed,new Set(expected));
  console.log("Verified all "+completed.size+" replay drivers.");
}
