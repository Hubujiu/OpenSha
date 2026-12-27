// Diagnostic only: mutate real verified opening markers, encode valid NDJSON,
// and require the named semantic rejection rather than a parser failure.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const path=process.argv[2];
assert.ok(path,"expected actual canonical transcript");
const raw=readFileSync(path,"utf8");
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const positive=spawnSync(runner,["verify",path],{encoding:"utf8"});
if(positive.error)throw positive.error;
assert.equal(positive.status,0,positive.stderr);
assert.match(positive.stdout,/Lean accepted 1 complete match/);
for(const [label,marker] of [["zuoding","msgs-2593-classic/sk-2659/seen/999"],["huomo","huomo/0/杀"]]){
 const trace=JSON.parse(raw);trace.initial.flags.push(marker);
 const name="negative-initial-"+label+".ndjson",bytes=JSON.stringify(trace)+"\n";
 writeFileSync(name,bytes);
 assert.equal(bytes.at(-1),"\n");assert.equal(JSON.parse(readFileSync(name,"utf8")).initial.flags.at(-1),marker);
 const r=spawnSync(runner,["verify",name],{encoding:"utf8"});
 if(r.error)throw r.error;
 assert.equal(r.status,1,r.stdout+r.stderr);
 assert.match(r.stdout+r.stderr,/invalid initial Zhong budget or source marker/);
 console.log("ZHONG_INITIAL_MARKER_REJECT "+label);
}
