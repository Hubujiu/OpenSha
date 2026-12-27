// Separate host-only execution. Never used by the complete verification job.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
const pin="329da9288d3f150d1ba6f36c2c6b5c01da677dc0";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const p="tools/verify-h4a-pair.mjs",tmp="tools/.h4a-pair-host-only.mjs";
const input=readFileSync(p,"utf8");
const exact="  const r=spawnSync(runner,[\"verify\",path],{encoding:\"utf8\"});\n  if(r.error)throw r.error;\n  assert.equal(r.status,reject?1:0,r.stderr);\n  console.log((r.stderr+r.stdout).trim());";
assert.equal(input.split(exact).length,2,"expected exactly one Lean subprocess");
const output=input.replace(exact,`  console.log(JSON.stringify({path,expectedLeanReject:reject,lean:"not-run"}));`);
writeFileSync(tmp,output,{flag:"wx"});
const started=Date.now();
try{
  const r=spawnSync(process.execPath,["--experimental-strip-types",tmp],{stdio:"inherit"});
  if(r.error)throw r.error;
  assert.equal(r.status,0);
  console.log(JSON.stringify({candidate:pin,hostMilliseconds:Date.now()-started,lean:"not-run",status:"host-only"}));
}finally{unlinkSync(tmp)}
