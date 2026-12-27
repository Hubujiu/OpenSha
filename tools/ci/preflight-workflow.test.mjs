import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {validateWorkflow,gitReader} from "./preflight-workflow.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url)),reader=gitReader(root);
const trusted={"baiyi-old":"9bd5936271cf510462250d607ab6596f3756780f1e5f9db90632d9a6047692c2","baiyi-green":"a810dd5e542a1cc18bb524b214cb7278b4dd84252ec6c16e5f65e01b56e92346","yang":"bdf0ccc96cde7dffd9c7743358df2c5af09a5ed354f632997b3e0a57703d958d"};
const configPath=name=>fileURLToPath(new URL("./preflight-contracts/"+name+".json",import.meta.url));
function contract(name){
 const bytes=readFileSync(configPath(name));assert.equal(createHash("sha256").update(bytes).digest("hex"),trusted[name]);
 return JSON.parse(bytes);
}
const cases=[["62a1a7ba67dab675987ae8c03f67889292dffb6f",".github/workflows/baiyi-mandatory-wire-preflight.yml","80a407c922c79dda4e525d4ac29184daa05e0a4f","baiyi-old",false,["SPARSE_HOST_RECEIPT_REQUIRED","SPARSE_CODE_REQUIRED"],52175811009],["84d2a4bf498cffffeaa372579e17b9bdcb5784d5",".github/workflows/baiyi-mandatory-wire-preflight.yml","a7421499b9da0466cdf6a7e58a66f01b4d3ad6f1","baiyi-old",false,["SPARSE_CODE_REQUIRED"],52175963089],["181b21c9dfeab624473b6f28b73b9e7f4148b23e",".github/workflows/baiyi-mandatory-wire-preflight.yml","e766a058c13ff223f4be81a3177c11b021d6e632","baiyi-old",true,[],null],["f8bc2708aac809db685b6446ce3c0c0d7f963541",".github/workflows/baiyi-mandatory-wire-preflight.yml","cf539cc4e2de0811007c8608fe265145a610b61b","baiyi-green",true,[],52176845592],["2307dfbeae20c94163da9485637664ae41e31b86",".github/workflows/private-compare-lean-readonly.yml","4dd623b8983959faf863479c6e213a88ab0b4889","yang",false,["NSH_TEST_MULTIPLE_PATHS"],52176832474],["8016c3920e05de9adac7e22c514a9a26ecba233d",".github/workflows/private-compare-lean-readonly.yml","090e0375313faceb702fb9dcc4284227199d7299","yang",true,[],52177501628]];
test("actual immutable workflow configs with observed three historical failures and good controls",()=>{
 for(const [ref,path,blob,name,ok,codes,run] of cases){
   const f=reader(ref,path);assert.equal(f.blob,blob);
   const c=contract(name),r=validateWorkflow(f.content,c,reader);
   assert.equal(r.passed,ok,JSON.stringify(r));
   for(const e of codes)assert.ok(r.errors.some(x=>x.code===e),JSON.stringify(r));
   if(ref.startsWith("84d2"))assert.ok(!r.errors.some(e=>e.code==="SPARSE_HOST_RECEIPT_REQUIRED"));
   if(ref.startsWith("62a1"))assert.ok(r.errors.some(e=>e.detail==="docs/tasks/baiyi-nonlord-host-receipt.json")&&r.errors.some(e=>e.detail==="docs/tasks/baiyi-nonlord-actor-receipt.json"));
   if(ref.startsWith("84d2"))assert.ok(r.errors.some(e=>e.detail==="art")&&r.errors.some(e=>e.detail==="style-review"));
   const cli=spawnSync(process.execPath,[fileURLToPath(new URL("./preflight-workflow.mjs",import.meta.url)),root,ref,path,configPath(name),trusted[name]],{encoding:"utf8"});
   assert.equal(cli.status,ok?0:2,cli.stderr);
   console.log("CI_PREFLIGHT_REAL "+JSON.stringify({ref,path,blob,contract:name,contractSha:trusted[name],actualHistoricalRun:run,passed:r.passed,codes:[...new Set(r.errors.map(e=>e.code))],errors:r.errors}));
 }
});
test("reject changed source pin, unknown step condition, omitted exit check and hidden test scope; no workflow execution",()=>{
 const [ref,path,,name]=cases.at(-1),f=reader(ref,path),c=contract(name);
 const bad=[
   ["CHECKOUT_PIN",s=>s.replace("ref: "+c.checkout,"ref: main")],
   ["ACTION_PIN",s=>s.replace("actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1","actions/checkout@main")],
   ["WORKFLOW_FORMAT",s=>s.replace("        run: |","        continue-on-error: true\n        run: |")],
   ["FAILURE_PROPAGATION",s=>s.replace("          nsh.exe check\n          if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }","          nsh.exe check")],
   ["TEST_SCOPE_MISMATCH",s=>s.replace(',"tests/hero-pilot.test.ts"',"")],
   ["FAILURE_BYPASS",s=>s.replace("          node tools/compare-preflight/real-action.mjs","          node tools/compare-preflight/real-action.mjs || true")],
   ["REVIEWED_SCOPE",s=>s.replace("          lake.exe env lean Audit.lean","          lake.exe build other")],
 ];
 for(const [code,mutate] of bad){
   const r=validateWorkflow(mutate(f.content),c,reader);assert.equal(r.passed,false,JSON.stringify(r));
   assert.ok(r.errors.some(e=>e.code===(code==="REVIEWED_SCOPE"?"MISSING_COMMAND":code)),JSON.stringify(r));
 }
 const cli=spawnSync(process.execPath,[fileURLToPath(new URL("./preflight-workflow.mjs",import.meta.url)),root,ref,path,configPath(name),"0".repeat(64)],{encoding:"utf8"});
 assert.equal(cli.status,2);
});
