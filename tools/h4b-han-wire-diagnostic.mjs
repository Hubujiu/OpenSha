// Read-only host wire diagnostic. Positive raw traces stay untouched.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const pin="31ab24bdf821793fc44c4b56759669fdca729547",historical={"accept":{"version":"msgs-2731-classic","revision":5013,"seed":0,"decline":false,"steps":166,"result":"反贼","branches":{"sk-2747/slash":2,"sk-2747/miss":1,"sk-2746/base":1},"midRestores":7,"offers":3,"refusals":0,"supplies":1,"hostRejects":4,"saveSHA":"46651536d83433391c63f427893993fd641c8b41716d3567b0ae2705c426a443","traceSHA":"b88df6667652f5e8a429ea1f1321541e766dc9c1ea9e9220a56817b25eac92d0"},"decline":{"version":"msgs-2731-classic","revision":5013,"seed":0,"decline":true,"steps":351,"result":"主忠","branches":{},"midRestores":2,"offers":2,"refusals":2,"supplies":0,"hostRejects":0,"saveSHA":"d3766a04ce6c75360ab4f6182a7830712950496eac9e1df573f8ef3a80770dd5","traceSHA":"568030375dec1735fb72f3a14a21a414b08a6ebd73bf8977cd54f0f6d091de7a"}};
const sha=x=>createHash("sha256").update(x).digest("hex");
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
function normalizeFrame(frame){
  const p=frame.pilot;
  for(const [key,value] of [["louSpent",false],["louPending",[]],["louMenu",[]],["louResponse",false]]){
    assert.ok(Object.hasOwn(p,key),"missing Lou "+key);assert.deepEqual(p[key],value,"nondefault Lou "+key);delete p[key];
  }
  for(const key of ["supplyCard","supplyTargets","hanSupplies"])assert.ok(Object.hasOwn(p,key),"missing Han "+key);
  assert.ok(Number.isSafeInteger(p.supplyCard)&&p.supplyCard>=0);assert.ok(Array.isArray(p.supplyTargets));assert.ok(Array.isArray(p.hanSupplies));
  if(p.supplyCard===0){assert.deepEqual(p.supplyTargets,[]);delete p.supplyCard;delete p.supplyTargets;}
  else {assert.equal(p.tag,"shenduan");assert.ok(p.supplyTargets.length>0&&p.supplyTargets.every(Number.isSafeInteger));}
  if(p.hanSupplies.length===0)delete p.hanSupplies;
  else for(const r of p.hanSupplies){assert.ok(Number.isSafeInteger(r.card)&&r.card>=0);assert.ok(Number.isSafeInteger(r.target)&&r.target>=0);}
}
const dir=".nsh/verify/h4b-han";
let missingRejects=0;
for(const name of ["accept","decline"]){
  const base=historical[name],raw=readFileSync(dir+"/"+name+".ndjson","utf8"),report=JSON.parse(readFileSync(dir+"/"+name+".json","utf8")),trace=JSON.parse(raw);
  assert.equal(raw,JSON.stringify(trace)+"\n");assert.equal(sha(raw),report.traceSHA);
  const {traceSHA,...observed}=report,{traceSHA:oldTraceSHA,...expected}=base;
  assert.deepEqual(observed,expected,"game behavior/save changed");
  const frames=[trace.initial,...trace.moves.map(m=>m.next)];
  // Each omitted field is rejected by this independent exact-wire diagnostic.
  // Actual Lean FromJson negatives remain a separate binary verification.
  for(const key of ["louSpent","louPending","louMenu","louResponse","supplyCard","supplyTargets","hanSupplies"]){
    const bad=structuredClone(trace.initial);delete bad.pilot[key];
    assert.throws(()=>normalizeFrame(bad),/missing/);missingRejects++;
  }
  let supplyFrames=0,pendingFrames=0;
  for(const f of frames){if(f.pilot.supplyCard>0)supplyFrames++;if(f.pilot.hanSupplies?.length)pendingFrames++;normalizeFrame(f)}
  const normalizedSHA=sha(JSON.stringify(trace)+"\n");
  assert.equal(normalizedSHA,oldTraceSHA,"wire or gameplay beyond explicit defaults changed");
  assert.notEqual(traceSHA,normalizedSHA);
  console.log(JSON.stringify({candidate:pin,name,frames:frames.length,supplyFrames,pendingFrames,rawSHA:traceSHA,normalizedSHA,historicalTraceSHA:oldTraceSHA,saveSHA:report.saveSHA,normalizedIdentical:true,wireDiagnostic:"host-only",lean:"not-run"}));
}
console.log(JSON.stringify({candidate:pin,missingWireFieldHostRejects:missingRejects,lean:"not-run"}));
