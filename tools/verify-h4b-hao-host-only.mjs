// One-shot host-only compatibility check. No Lean claim: this executes the
// fixed real Game drivers with only the external Lean subprocess calls omitted.
// Run on exact ed33f9a checkout; the wrapper itself may be copied as an untracked file.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,existsSync,rmSync} from "node:fs";
const expected="66483afd53f14998693e4fb0d88c675da39413c7";
function git(args){
 const r=spawnSync("git",args,{encoding:"utf8"});
 assert.equal(r.status,0,r.stderr);return r.stdout.trim();
}
assert.equal(git(["rev-parse","HEAD"]),expected,"exact candidate checkout required");
git(["diff","--quiet","HEAD","--"]);
function blob(path,sha){
 const bytes=readFileSync(path);
 assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),sha,"fixed blob changed: "+path);
 return bytes.toString("utf8");
}
const binding=blob("engine/abilities/h4b-hao-binding.ts","9ecdf87441b28c51473f4f7aff38c035d2c06285");
assert(binding.includes('versionKey:"msgs-2611-classic"')&&binding.includes("revision:31304,sourceVerified:true")&&binding.includes('id:"sk-2649"'));
const drivers=[
 ["tools/verify-h4b-hao.mjs","a80c8ca09af55677b295bead57774adec4175005","tools/.hao-host-only-run.mjs"],
 ["tools/verify-h4b-hao-high.mjs","31a5c2afac1c91dc275781df14466d2891f367a2","tools/.hao-high-host-only-run.mjs"]
];
const scratch=".nsh/verify/hao-host-only",created=[],results=[],negatives=[],start=Date.now();
assert(!existsSync(scratch),"host-only scratch already exists");
function replaceOnce(s,old,next){
 const i=s.indexOf(old);assert(i>=0&&!s.includes(old,i+old.length),"missing/ambiguous driver source anchor");
 return s.slice(0,i)+next+s.slice(i+old.length);
}
try{
 for(const [path,sha,temporary] of drivers){
  assert(!existsSync(temporary),"temporary driver already exists");
  let s=blob(path,sha);
  s=replaceOnce(s,'import {spawnSync} from "node:child_process";',"");
  s=replaceOnce(s,'const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");',"");
  s=replaceOnce(s,'.nsh/verify/hao',scratch);
  // All host actions, checkState, actual terminal/restore, per-receipt
  // arithmetic, stale-command checks, and certify tamper rejections remain.
  s=replaceOnce(s,'const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);',"");
  s=replaceOnce(s,'console.log(r.stdout.trim(),JSON.stringify(evidence))','console.log("HOST-only completed",JSON.stringify(evidence))');
  if(path.endsWith("h4b-hao.mjs")){
   s=replaceOnce(s,'const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());','console.log("HOST-only rejected",name);');
  }
  assert(!/spawnSync|r\.stdout|r\.stderr|r\.status|runner/.test(s),"external Lean invocation remains");
  writeFileSync(temporary,s,{flag:"wx"});created.push(temporary);
  const r=spawnSync(process.execPath,["--experimental-strip-types",temporary],{encoding:"utf8",timeout:120000,maxBuffer:16*1024*1024});
  assert.equal(r.signal,null,r.stderr);assert.equal(r.status,0,r.stderr);
  for(const line of r.stdout.split(/\r?\n/)){
   if(line.startsWith("HOST-only completed "))results.push(JSON.parse(line.slice("HOST-only completed ".length)));
   if(line.startsWith("HOST-only rejected "))negatives.push(line.slice("HOST-only rejected ".length));
  }
 }
 assert.deepEqual(results.filter(r=>r.policy).map(r=>r.policy),["draw","discard","zero","decline"]);
 assert.equal(results.length,5);assert(results.every(r=>r.steps>0&&r.result));
 assert.deepEqual(negatives,["wrong-owner-count","wrong-boundary","missing-order","forged-private-debt"]);
 const high=results.find(r=>r.hit);assert(high?.hit.some(h=>h.owner>5&&h.target>5&&h.delta!==h.old));
 assert(results.some(r=>r.draw>0)&&results.some(r=>r.discard>0)&&results.some(r=>r.restores>0));
 console.log(JSON.stringify({candidate:expected,evidenceKind:"actual-host-only",lean:"not-run",terminalMatches:results.length,moves:results.reduce((n,r)=>n+r.steps,0),hostRejected:negatives,elapsedMs:Date.now()-start,results},null,2));
}finally{
 for(const p of created)rmSync(p);
 rmSync(scratch,{recursive:true,force:true});
}
