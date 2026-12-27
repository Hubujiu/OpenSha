// One-shot host-only compatibility test of exact QA candidate.
// The real Xiahou driver is copied unchanged apart from external Lean calls
// and their output. Also execute the old Cao Ren's actual code-4 window.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,existsSync,rmSync} from "node:fs";
const expected="d7ceb79c4c2495775541b7b79dfc40db3e87330c";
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
const binding=blob("engine/abilities/h4b-xia-binding.ts","f006ebe91df8ed79a7a1845b9970ccef545dc712");
assert(binding.includes('versionKey:"msgs-14396-classic"')&&binding.includes("revision:40986")&&binding.includes('id:"sk-14402"')&&binding.includes('id:"sk-14401"'));
const status=blob("engine/status.ts","7d96a6627ff1164b546dc96e165597eb433cff02");
assert(status.includes("jushou:4, xiaFlip:5, xiaRestore:6"));
blob("engine/abilities/h4b-ren.ts","b84396b5c17ad67463e1c837876dd1171c13a244");
blob("tests/h4b-ren-policy.ts","8bb08a31e3d44656cb1b1a819b74cb28757a279d");
const temporary="tools/.xia-host-only-run.mjs",scratch=".nsh/verify/xia-host-only",start=Date.now();
assert(!existsSync(temporary)&&!existsSync(scratch),"host-only scratch exists");
function replaceOnce(s,old,next){
 const i=s.indexOf(old);assert(i>=0&&!s.includes(old,i+old.length),"missing/ambiguous driver source anchor");
 return s.slice(0,i)+next+s.slice(i+old.length);
}
try{
 let s=blob("tools/verify-h4b-xia.mjs","e938e1b66f02f80893a2d67e07ded79ea9c4b140");
 s=replaceOnce(s,'import {spawnSync} from "node:child_process";',"");
 s=replaceOnce(s,'const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");',"");
 s=replaceOnce(s,'.nsh/verify/xia',scratch);
 s=replaceOnce(s,'const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);',"");
 s=replaceOnce(s,'console.log(r.stdout.trim(),JSON.stringify(result))','console.log("HOST-only completed",JSON.stringify(result))');
 s=replaceOnce(s,'const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());','console.log("HOST-only rejected",name);');
 assert(!/spawnSync|r\.stdout|r\.stderr|r\.status|runner/.test(s),"external Lean invocation remains");
 writeFileSync(temporary,s,{flag:"wx"});
 const r=spawnSync(process.execPath,["--experimental-strip-types",temporary],{encoding:"utf8",timeout:180000,maxBuffer:16*1024*1024});
 assert.equal(r.signal,null,r.stderr);assert.equal(r.status,0,r.stderr);
 const results=[],negatives=[];
 for(const line of r.stdout.split(/\r?\n/)){
  if(line.startsWith("HOST-only completed "))results.push(JSON.parse(line.slice("HOST-only completed ".length)));
  if(line.startsWith("HOST-only rejected "))negatives.push(line.slice("HOST-only rejected ".length));
 }
 assert.deepEqual(results.map(r=>r.mask),[7,5,1,0]);
 assert(results.every(r=>r.steps>0&&r.result));
 assert.deepEqual(negatives,["missing-flip","forged-ren-status-code","wrong-slash-target","forged-damage","missing-restore"]);
 assert(results.some(r=>r.flips>0&&r.recovered>0)&&results.some(r=>r.recDeclined>0)&&results.some(r=>r.restores>0));
 assert(results.some(r=>r.unanswerable>0)&&results.some(r=>r.normal>0)&&results.some(r=>r.far>0));
 const decline=results.find(r=>r.mask===0);assert(decline.offers>0&&decline.plans===0&&decline.shensu===0);
 // Independent real Cao Ren seed0 prefix. Do not simulate an edit manually:
 // choose the authentic offer, exercise both accept and decline from it.
 const {newMatch,submit,restore,encode,trySubmit,checkState,perspective}=await import("../engine/index.ts");
 const {project,command,certify}=await import("../engine/kernel.ts");
 const {pilotIdentity}=await import("../standard/hero-pilot.ts");
 const {renHero,renSkill}=await import("../engine/abilities/h4b-ren.ts");
 const {renDecision}=await import("../tests/h4b-ren-policy.ts");
 const mode=pilotIdentity(5,renHero.versionKey);
 let m=newMatch(mode,0);
 while(m.state.prompt&&m.state.revision<200&&!(m.state.prompt.kind==="pick"&&m.state.prompt.title==="据守 · 摸三张并翻面"))m=submit(m,renDecision(m.state,true));
 const g=m.state,q=g.prompt;assert(q?.kind==="pick"&&q.title==="据守 · 摸三张并翻面");
 assert.equal(g.players[q.actor].general?.versionKey,renHero.versionKey);
 assert.equal(perspective(g,(q.actor+1)%5).actions.length,0);
 assert.deepEqual(restore(mode,encode(m)).state,g);
 const a=renDecision(g,true),no=renDecision(g,false),done=submit(m,a),refused=submit(m,no);checkState(done.state);checkState(refused.state);
 const before=project(g),after=project(done.state),declined=project(refused.state),edits=after.people[q.actor].edits;
 assert.equal(edits.filter(e=>e.kind===4).length,1);
 assert.equal(after.people.flatMap(p=>p.edits).filter(e=>e.kind===5||e.kind===6).length,0);
 assert.equal(declined.people.flatMap(p=>p.edits).filter(e=>[4,5,6].includes(e.kind)).length,0);
 const origin=done.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===renHero.versionKey);
 assert.deepEqual(origin.map(e=>e.origin),[{versionKey:renHero.versionKey,skillId:renSkill.id,sourceId:"printed",branchId:"base"}]);
 assert.equal(refused.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===renHero.versionKey).length,0);
 assert.deepEqual(restore(mode,encode(done)).state,done.state);assert.deepEqual(restore(mode,encode(refused)).state,refused.state);
 assert.equal(trySubmit(done,a).accepted,false);
 for(const kind of [5,6]){
  const forged=structuredClone(after);forged.people[q.actor].edits.find(e=>e.kind===4).kind=kind;
  assert.throws(()=>certify(before,forged,command(a)));
 }
 console.log(JSON.stringify({candidate:expected,evidenceKind:"actual-host-only",lean:"not-run",terminalMatches:results.length,moves:results.reduce((n,r)=>n+r.steps,0),hostRejected:negatives,oldCaoRen:{seed:0,offerRevision:g.revision,actor:q.actor,acceptStatusCode:4,declineStatusCodes:[],noXiaStatusCodes:true,restored:true,staleRejected:true,forgedStatusCodesRejected:[5,6],publicConfirmedOrigins:1,declinedOrigins:0},elapsedMs:Date.now()-start,results},null,2));
}finally{
 rmSync(temporary,{force:true});rmSync(scratch,{recursive:true,force:true});
}
