// Observational timing only. All child commands keep their arguments, stdio,
 // throw/return behavior and required exit checks. Stage intervals overlap children.
import child from "node:child_process";
import {syncBuiltinESMExports} from "node:module";
import {performance} from "node:perf_hooks";
import {writeSync} from "node:fs";

const start=performance.now(),children=new Map(),stages=new Map();
let depth=0;
const basename=value=>String(value).split(/[\\/]/).pop();
const known=/^[a-z][a-z0-9-]*$/i;
function category(exe,args){
  const name=basename(exe).toLowerCase().replace(/\.exe$/,"");
  const words=Array.isArray(args)?args:[];
  if(name==="lake"){
    if(words[0]==="build")return "lake:build";
    if(words[0]==="env"&&words[1]==="lean")return words[2]==="--version"?"lake:version":
      words[2]==="Audit.lean"?"lake:audit":"lake:lean";
    return "lake:other";
  }
  if(name==="rules")return "rules:"+(known.test(words[0]??"")?words[0]:"other");
  if(name==="node"){
    const script=basename(words[0]??"");
    return /^verify-[a-z0-9-]+\.mjs$/i.test(script)?"node:"+script:"node:other";
  }
  if(name==="git")return "git";
  return "other";
}
function record(map,key,ms,outcome){
  const row=map.get(key)??{calls:0,ok:0,nonzero:0,error:0,ms:0};
  row.calls++;row[outcome]++;row.ms+=ms;map.set(key,row);
}
for(const name of ["execFileSync","spawnSync"]){
  const original=child[name];
  child[name]=function(...args){
    const outer=depth++===0,t=performance.now();
    let outcome="error";
    try{
      const result=Reflect.apply(original,this,args);
      outcome=name==="spawnSync"?(result.error?"error":result.status===0?"ok":result.status===null?"error":"nonzero"):"ok";
      return result;
    }catch(error){
      outcome=Number.isInteger(error?.status)&&error.status!==0?"nonzero":"error";
      throw error;
    }finally{
      depth--;
      if(outer)record(children,category(args[0],args[1]),performance.now()-t,outcome);
    }
  };
}
syncBuiltinESMExports();

export function timedProofStage(name,fn){
  const t=performance.now();let outcome="error";
  try{const result=fn();outcome="ok";return result}
  finally{record(stages,name,performance.now()-t,outcome)}
}

const rounded=n=>Math.round(n);
const rows=map=>Object.fromEntries([...map.entries()].sort(([a],[b])=>a.localeCompare(b))
  .map(([key,row])=>[key,{...row,ms:rounded(row.ms)}]));
process.once("exit",code=>{
  const total=performance.now()-start;
  const childTotal=[...children.values()].reduce((sum,row)=>sum+row.ms,0);
  const report={schema:"OpenSha-proof-timing/1",exit:code,platform:process.platform,
    node:process.versions.node,checkout:process.env.GITHUB_SHA??null,
    totalMs:rounded(total),childWallMs:rounded(childTotal),
    hostAndOtherMs:rounded(Math.max(0,total-childTotal)),children:rows(children),stages:rows(stages)};
  // Best-effort diagnostic: an unavailable stdout must not replace the proof result.
  try{writeSync(1,"PROOF_TIMES "+JSON.stringify(report)+"\n")}catch{}
});
