// Exact host-only preflight of the classic Cao Xiu pilot.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
const pin="de60d4117991b2e42c372804862fd2826cbba928";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const p="tools/verify-h4b-cao-xiu.mjs",tmp="tools/.h4b-cao-xiu-host-only.mjs";
const input=readFileSync(p,"utf8"),exact="  const r=spawnSync(runner,[\"verify\",path],{encoding:\"utf8\"});\n  if(r.error)throw r.error;\n  assert.equal(r.status,reject?1:0,r.stderr);\n  console.log((r.stderr+r.stdout).trim());";
assert.equal(input.split(exact).length,2);
writeFileSync(tmp,input.replace(exact,`  console.log(JSON.stringify({path,expectedLeanReject:reject,lean:"not-run"}));`),{flag:"wx"});
const started=Date.now();
try{
  const r=spawnSync(process.execPath,["--experimental-strip-types",tmp],{stdio:"inherit"});
  if(r.error)throw r.error;
  assert.equal(r.status,0);
  console.log(JSON.stringify({candidate:pin,hostMilliseconds:Date.now()-started,lean:"not-run",status:"host-only"}));
}finally{unlinkSync(tmp)}
