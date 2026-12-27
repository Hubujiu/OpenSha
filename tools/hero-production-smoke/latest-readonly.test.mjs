import assert from "node:assert/strict";
import test from "node:test";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const path=fileURLToPath(new URL("./latest-readonly.mjs",import.meta.url));
function run(...args){return spawnSync(process.execPath,[path,...args],{encoding:"utf8",maxBuffer:64*1024*1024,timeout:300000});}
test("latest metadata-only coordination and production discovery retain exact held scopes, no new acceptance",()=>{
 const r=run();if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,0,r.stderr);const x=JSON.parse(r.stdout);
 assert.deepEqual(x.coord.queues.map(q=>q.alternatePublicSourceChecksAdded),[1,3,9]);assert.equal(x.coord.counts.candidates,47);assert.equal(x.coord.counts.rejected,13);assert.equal(x.coord.scopes.length,9);assert.equal(x.handoff.patches61.rows.length,3);assert.equal(x.handoff.slice68.moves,727);assert.equal(x.handoff.producerOutputsDeniedByRework,true);assert.equal(x.service.actualSends+x.service.actualWrites+x.service.formalComplete,0);
});
test("increment accepts no actual execution argument",()=>{const r=run("--send");assert.notEqual(r.status,0);assert.equal(r.stdout.trim(),"");assert.match(r.stderr,/no actual execution options/);});
