// Actual canonical transcript, semantic initial-witness rejection only.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const path=process.argv[2],wirePath=process.argv[3];assert.ok(path&&wirePath);
const raw=readFileSync(path,"utf8"),wire=JSON.parse(readFileSync(wirePath,"utf8"));
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const good=spawnSync(runner,["verify",path],{encoding:"utf8"});if(good.error)throw good.error;assert.equal(good.status,0,good.stdout+good.stderr);
for(const field of ["bladeEvade","bladeOffer","bladeEvents"]){
 const actual=wire.wire.find(frame=>frame.pilot[field].length)?.pilot[field];assert.ok(actual?.length);
 const trace=JSON.parse(raw);assert.equal(trace.initial.pilot[field].length,0);trace.initial.pilot[field]=actual;
 const name="negative-initial-"+field+".ndjson",bytes=JSON.stringify(trace)+"\n";writeFileSync(name,bytes);
 assert.equal(bytes.at(-1),"\n");assert.deepEqual(JSON.parse(readFileSync(name,"utf8")).initial.pilot[field],actual);
 const r=spawnSync(runner,["verify",name],{encoding:"utf8"});if(r.error)throw r.error;
 assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stdout+r.stderr,/invalid initial native Blade witness/);
 console.log("BLADE_MAIN_INITIAL_REJECT "+field);
}
