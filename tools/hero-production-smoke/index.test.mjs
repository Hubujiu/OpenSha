import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const file=fileURLToPath(new URL("./index.mjs",import.meta.url));
function run(...args){return spawnSync(process.execPath,[file,...args],{maxBuffer:64*1024*1024,timeout:300000,encoding:"utf8"});}
test("actual pinned coordination + gate + rework CLI dry-run, never dispatch or formal signoff",()=>{
 const r=run();if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,0,r.stderr);const out=JSON.parse(r.stdout);
 assert.deepEqual(out.service,{called:false,actualAdmission:"not-queried",actualDispatch:0,claimsWritten:0,mediaFetched:0,producerPassAuthority:false});
 assert.equal(out.dispatch.summary.blockedAdmission.dispatchable,0);assert.equal(out.dispatch.summary.simulatedAdmission.selected,9);assert.equal(out.dispatch.summary.simulatedAdmission.dispatchable,0);
 assert.equal(out.rework.summary.evidenceObservations,49);assert.equal(out.rework.summary.uniqueVersionKeys,34);assert.equal(out.rework.summary.complete,0);
 assert.equal(out.dispatch.negatives.length,9);assert.equal(out.rework.negatives.length,8);
});
test("no option can request actual send or fake admission",()=>{const r=run("--send");assert.notEqual(r.status,0);assert.equal(r.stdout.trim(),"");assert.match(r.stderr,/no service or dispatch arguments/);});
