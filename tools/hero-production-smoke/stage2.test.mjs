import assert from "node:assert/strict";
import test from "node:test";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const path=fileURLToPath(new URL("./stage2.mjs",import.meta.url));
function run(...args){return spawnSync(process.execPath,[path,...args],{encoding:"utf8",maxBuffer:64*1024*1024,timeout:300000});}
test("full old handoff + actual 9-page planning fixture, serial fresh mock CAS and global reconciliation stop",()=>{
 const r=run();if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,0,r.stderr);const x=JSON.parse(r.stdout);
 assert.equal(x.stageOne.formalComplete,0);assert.equal(x.executor.initialScopes,9);assert.equal(x.executor.scopeVersions,15);assert.equal(x.executor.mockCsvPatches,18);assert.equal(x.executor.mockSends,9);assert.equal(x.executor.stalePlanRejections.length,8);assert.equal(x.executor.negativeCases.length,11);
 assert.ok(x.executor.negativeCases.some(c=>c.name==="global-unresolved-journal-blocks-unrelated-group"&&c.mockSends===0));assert.equal(x.handoff.formalComplete,0);assert.equal(x.handoff.rows.length,3);assert.equal(x.handoff.producerHandoffCannotAuthorizeGate,true);assert.equal(x.service.actualWrites+x.service.actualSends+x.service.formalComplete,0);
});
test("stage2 cannot opt in to real sends",()=>{const r=run("--send");assert.notEqual(r.status,0);assert.equal(r.stdout.trim(),"");assert.match(r.stderr,/accepts no real service or send/);});
