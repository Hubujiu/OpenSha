// Exact combined host-only preflight of the three explicitly bound identities.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
const pin="51d3e6624b331b6d195935b35f23657c9b4cf69e";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const exact="  const r=spawnSync(runner,[\"verify\",path],{encoding:\"utf8\"});\n  if(r.error)throw r.error;\n  assert.equal(r.status,reject?1:0,r.stderr);\n  console.log((r.stderr+r.stdout).trim());";
const started=Date.now();
for(const name of ["h4a-pair","h4a-man"]){
  const p="tools/verify-"+name+".mjs",tmp="tools/."+name+"-host-only.mjs";
  const input=readFileSync(p,"utf8");
  assert.equal(input.split(exact).length,2,"expected exactly one external Lean subprocess");
  writeFileSync(tmp,input.replace(exact,`  console.log(JSON.stringify({path,expectedLeanReject:reject,lean:"not-run"}));`),{flag:"wx"});
  const at=Date.now();
  try{
    const r=spawnSync(process.execPath,["--experimental-strip-types",tmp],{stdio:"inherit"});
    if(r.error)throw r.error;
    assert.equal(r.status,0);
    console.log(JSON.stringify({driver:name,hostMilliseconds:Date.now()-at,lean:"not-run"}));
  }finally{unlinkSync(tmp)}
}
console.log(JSON.stringify({candidate:pin,hostMilliseconds:Date.now()-started,lean:"not-run",status:"host-only"}));
