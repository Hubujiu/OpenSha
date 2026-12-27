import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
const digest=b=>createHash("sha256").update(b).digest("hex");
const fixtures={
 identity:{candidate:"5ef88e2beca6aa18fc5aafda52b66f092a15cf87",rosterSha:"b86adc6f2050df4b306af989c194551f5b8fd9411d8dd41595470840a4298d42",indexSha:"d02192d29796bd28ef56894f5c63604b66d55bcec84b9000321047aedd33c6a1",total:34,hold:272},
 ranked:{candidate:"2cb5ddf92620842e34056e3e144a3e3e1fdb9c07",rosterSha:"bd07183a11ad5480c2b4ff060ac68bae40221aca96904cc87c861f58346c7b0b",indexSha:"787ce7b502a2e774ccdae431c021f8c939befb468f2357d853661ad46a9e1e85",total:15,hold:120},
};
function args(root,mode,overrides={}){
 const x=fixtures[mode],dir=join(root,"tools/hero-rework/fixtures");
 const o={roster:join(dir,`${mode}-roster.csv`),"roster-sha":x.rosterSha,candidate:x.candidate,root,"pilot-index":join(dir,`${mode}-index.json`),"pilot-index-sha":x.indexSha,...overrides};
 return Object.entries(o).flatMap(([k,v])=>["--"+k,String(v)]);
}
function requireHeld(output,mode){
 const x=fixtures[mode];assert.equal(output.schema,"opensha-hero-rework/1");assert.equal(output.candidate,x.candidate);assert.equal(output.rosterSha256,x.rosterSha);assert.equal(output.pilotOnly,true);
 assert.deepEqual(output.summary,{total:x.total,complete:0,pending:x.total,deferred:0,ready:0,hold:x.hold,exhausted:0});
 assert.equal(new Set(output.rows.map(r=>r.versionKey)).size,x.total);
 assert.ok(output.rows.every(r=>r.status==="pending"&&r.gateStatus==="pending"&&/^[0-9a-f]{64}$/.test(r.pilotReceiptSha256)));
 assert.ok(output.queue.every(q=>q.state==="hold"&&q.maxAttempts===0));assert.equal(new Set(output.queue.map(q=>q.id)).size,x.hold);
 for(const r of output.rows){const jobs=output.queue.filter(q=>q.versionKey===r.versionKey);assert.deepEqual(jobs.map(q=>q.id).sort(),r.workIds.slice().sort());
  for(const gate of ["portrait-rights","voice-rights","review",mode+"-playback"])assert.ok(jobs.some(q=>q.gate===gate),`missing ${gate} for ${r.versionKey}`);}
}
/** Subprocess callback is provided by the isolated smoke coordinator. All
 * positive and negative inputs call the actual existing #70 CLI. */
export function reworkSmoke(root,temp,invoke){
 const outcomes={},negatives=[];
 for(const mode of ["identity","ranked"]){
  const output=invoke("tools/hero-rework/index.mjs",args(root,mode),0).json;requireHeld(output,mode);outcomes[mode]=output;
  const denied=invoke("tools/hero-rework/index.mjs",[...args(root,mode),"--require-complete"],1).json;requireHeld(denied,mode);negatives.push({name:mode+"-require-complete",status:1});
 }
 function reject(name,mode,overrides,expected){const r=invoke("tools/hero-rework/index.mjs",args(root,mode,overrides),2);assert.match(r.stderr,expected);negatives.push({name,status:2});}
 reject("wrong-candidate","identity",{candidate:fixtures.ranked.candidate},/pilot index binding/);
 reject("changed-roster-pin","identity",{"roster-sha":"0".repeat(64)},/pinned input mismatch/);
 const manifest=JSON.parse(readFileSync(join(root,"tools/hero-rework/fixtures/identity-index.json"),"utf8"));
 function changed(name,mutate,expected){const copy=structuredClone(manifest);mutate(copy);const path=join(temp,name+".json"),raw=JSON.stringify(copy);writeFileSync(path,raw);reject(name,"identity",{"pilot-index":path,"pilot-index-sha":digest(raw)},expected);}
 changed("duplicate-receipt",m=>m.records.push(m.records[0]),/duplicate\/cross-candidate/);
 changed("wrong-version-path",m=>{m.records[0].versionKey="msgs-999999-classic";},/invalid pilot index path/);
 changed("changed-receipt-bytes",m=>{m.records[0].receiptSha256="0".repeat(64);},/invalid pilot receipt binding/);
 const r=outcomes.identity.queue[0],raw=JSON.stringify({[r.id]:99}),path=join(temp,"attempts.json");writeFileSync(path,raw);
 const held=invoke("tools/hero-rework/index.mjs",args(root,"identity",{attempts:path,"attempts-sha":digest(raw)}),0).json;requireHeld(held,"identity");assert.equal(held.queue.find(q=>q.id===r.id).attempts,99);negatives.push({name:"attempt-count-cannot-authorize-pilot",status:0,result:"hold"});
 const uniqueKeys=new Set([...outcomes.identity.rows,...outcomes.ranked.rows].map(r=>r.versionKey));
 const summary={uniqueVersionKeys:uniqueKeys.size,evidenceObservations:49,complete:0,ready:0,modes:{}};
 for(const mode of ["identity","ranked"]){const out=outcomes[mode],byGate={};for(const q of out.queue)byGate[q.gate]=(byGate[q.gate]??0)+1;
  summary.modes[mode]={candidate:out.candidate,summary:out.summary,byGate};}
 return {summary,negatives,rows:Object.fromEntries(Object.entries(outcomes).map(([mode,r])=>[mode,r.rows.map(x=>({versionKey:x.versionKey,status:x.status,workIds:x.workIds,pilotReceiptSha256:x.pilotReceiptSha256}))])),queue:Object.fromEntries(Object.entries(outcomes).map(([mode,r])=>[mode,r.queue]))};
}
