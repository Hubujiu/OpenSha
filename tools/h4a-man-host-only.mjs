// Separate host-only run; no substitute for complete proof.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
const pin="903908be52a617ef15fe0532cf1d97cce89e268c";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const p="tools/verify-h4a-man.mjs",tmp="tools/.h4a-man-host-only.mjs";
const input=readFileSync(p,"utf8"),exact="  const r=spawnSync(runner,[\"verify\",path],{encoding:\"utf8\"});\n  if(r.error)throw r.error;\n  assert.equal(r.status,reject?1:0,r.stderr);\n  console.log((r.stderr+r.stdout).trim());";
assert.equal(input.split(exact).length,2,"expected one Lean subprocess");
writeFileSync(tmp,input.replace(exact,`  console.log(JSON.stringify({path,expectedLeanReject:reject,lean:"not-run"}));`),{flag:"wx"});
const started=Date.now();
try{
  const r=spawnSync(process.execPath,["--experimental-strip-types",tmp],{stdio:"inherit"});
  if(r.error)throw r.error;
  assert.equal(r.status,0);
  console.log(JSON.stringify({candidate:pin,hostMilliseconds:Date.now()-started,lean:"not-run",status:"host-only"}));
}finally{unlinkSync(tmp)}
