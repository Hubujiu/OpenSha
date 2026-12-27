import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {evaluate} from "../hero-acceptance/index.mjs";
import {planGate,pilotObservation} from "./index.mjs";

const hash=b=>createHash("sha256").update(b).digest("hex");
const candidate="a".repeat(40),rosterSha256="b".repeat(64),v="msgs-1-classic",v2="msgs-2-classic";
const expected={candidate,rosterSha256,keys:[v]};
const row=(issues,status="pending",versionKey=v)=>({versionKey,status,issues,deliverySha256:"c".repeat(64),receiptSha256:"d".repeat(64)});
const gate=(rows)=>({candidate,rosterSha256,rows});
const plan=(issues,options)=>planGate(gate([row(issues)]),expected,options);
test("formal success only, deferred never counts as completion",()=>{
 assert.equal(planGate(gate([row([],"pass")]),expected).summary.complete,1);
 assert.equal(planGate(gate([row([],"deferred")]),expected).summary.complete,0);
 assert.throws(()=>planGate(gate([row(["voice:rights"],"pass")]),expected));
});
test("actual #41 gate rejects missing delivery/receipt; never fabricate formal success",()=>{
 const actual=evaluate({version_key:v,hero:"甲"},undefined,undefined,{candidate,trust:[],read:()=>{throw Error("must not read");}});
 const result=planGate(gate([actual]),expected);
 assert.equal(result.summary.complete,0);assert.equal(result.queue[0].gate,"delivery");
});
test("missing portrait and voice specifically block; rights work never auto generates",()=>{
 const r=plan(["portrait:rights","portrait:rights:reference","portrait:visual-review","voice:rights:k","voice:rights:k:reference","voice:listening:k","identity:playback:k"]);
 assert.equal(r.summary.complete,0); assert.equal(r.queue.length,5);
 assert.ok(r.queue.every(t=>t.maxAttempts===0&&t.state==="hold"));
 assert.equal(r.queue.find(x=>x.gate==="voice-rights").issues.length,2);
});
test("wrong candidate, wrong scope and cross-version row reject",()=>{
 assert.throws(()=>planGate({...gate([row([],"pass")]),candidate:"0".repeat(40)},expected));
 assert.throws(()=>planGate(gate([row([],"pass",v2)]),expected));
 assert.throws(()=>planGate(gate([row(["review:missing"]),row(["review:missing"])]),{...expected,keys:[v,v2]}));
 assert.throws(()=>planGate({...gate([row(["review:missing"])]),rosterSha256:"f".repeat(64)},expected));
});
test("stable order and deduplication, exact version/branch scopes",()=>{
 const one=["identity:skill:sk-1:base","identity:skill:sk-1:other","identity:skill:sk-1:other","scope:ranked"];
 assert.deepEqual(plan(one),plan([...one].reverse()));
 assert.equal(plan(one).queue.length,3);
 assert.equal(plan(one).queue.find(x=>x.gate==="scope").category,"unknown-eligibility");
});
test("finite retry journal, stale review held",()=>{
 const r=plan(["identity:skill:sk-1:base","review:untrusted-or-stale"]);
 const job=r.queue.find(x=>x.state==="ready");
 assert.equal(job.maxAttempts,2);
 const updated=plan(["identity:skill:sk-1:base","review:untrusted-or-stale"],{attempts:{[job.id]:2}});
 assert.equal(updated.queue.find(x=>x.id===job.id).state,"exhausted");
 assert.equal(updated.queue.find(x=>x.gate==="review").category,"stale");
});
test("explicit actual test false vs absent evidence",()=>{
 const receipt={schema:"opensha-hero-acceptance/1",evidenceKind:"real",versionKey:v,candidateCommit:candidate,modes:{identity:{kind:"actual-game",versionKey:v,candidateCommit:candidate,mode:"identity",skillCases:[{skillId:"sk-1",kind:"actual-rule",branches:[{branchId:"base",negative:false}]}]}}};
 const bytes=Buffer.from(JSON.stringify(receipt)),record={...row(["identity:skill:sk-1:base"]),receiptSha256:hash(bytes)};
 const options={receiptRecords:new Map([[v,bytes]])};
 assert.equal(planGate(gate([record]),expected,options).queue[0].category,"code-test-failed");
 const stale={...record,issues:[...record.issues,"review:untrusted-or-stale"]};
 assert.ok(planGate(gate([stale]),expected,options).queue.every(x=>x.category!=="code-test-failed"));
 const noLog={...record,issues:[...record.issues,"identity:skill:sk-1:base:missing"]};
 assert.ok(planGate(gate([noLog]),expected,options).queue.every(x=>x.category!=="code-test-failed"));
});
test("historical pilot receipt binding and negative-only rule",()=>{
 const raw=Buffer.from(JSON.stringify({versionKey:v,accepted:false,acceptance:{portrait:{permission:"未获授权",assetSha256:null},audio:{approvedRecording:null}}}));
 const binding={versionKey:v,candidate,receiptSha256:hash(raw),path:"docs/tasks/hero-bundles/integration/"+v+".json"};
 const o=pilotObservation(binding,raw);
 const result=plan(["review:missing"],{pilot:true,observations:[o]});
 assert.equal(result.summary.complete,0);assert.ok(result.queue.every(x=>x.state==="hold"));
 assert.ok(result.queue.some(x=>x.gate==="portrait-rights"));assert.ok(result.queue.some(x=>x.gate==="voice-rights"));
 assert.throws(()=>pilotObservation({...binding,versionKey:v2},raw));
 assert.throws(()=>pilotObservation({...binding,receiptSha256:"0".repeat(64)},raw));
 assert.throws(()=>pilotObservation({...binding,path:"private.json"},raw));
 assert.throws(()=>plan(["review:missing"],{pilot:true,observations:[{...o,candidate:"c".repeat(40)}]}));
 assert.throws(()=>planGate(gate([row([],"pass")]),expected,{pilot:true}));
});
