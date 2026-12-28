import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
const file=".nsh/verify/msgs-3120-classic.ndjson",trace=JSON.parse(readFileSync(file,"utf8")),keys=["yuePending","yueReceipt","yueMenu"],frames=t=>[t.initial,...t.moves.map(x=>x.next)],sha=t=>createHash("sha256").update(JSON.stringify(t)+"\n").digest("hex");
function strip(t,prefixes){const x=structuredClone(t);for(const f of frames(x)){const fields=Object.keys(f.pilot).filter(k=>prefixes.some(p=>k.startsWith(p)));assert.equal(fields.length,(prefixes.includes("qian")?14:0)+(prefixes.includes("dai")?4:0)+(prefixes.includes("yue")?3:0));for(const k of fields){const v=f.pilot[k];assert.deepEqual(v,Array.isArray(v)?[]:0);delete f.pilot[k];}}return x;}
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),positives=[],negatives=[];
function test(name,t,err=null){const path=".nsh/verify/guan-yue-"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");const r=spawnSync(runner,["verify",path],{encoding:"utf8"});if(r.error)throw r.error;assert.equal(r.status,err?1:0,r.stderr);if(err){assert.ok(r.stderr.includes(err),r.stderr);negatives.push(name);}else{assert.match(r.stdout,/Lean accepted 1 complete match/);positives.push(name);}}
const old52=strip(trace,["yue"]),old50=strip(trace,["yue","qian","dai"]);
test("current",trace);test("old52",old52);test("old50",old50);
test("impossible-new-without-qian-dai",strip(trace,["qian","dai"]),"invalid Guan wire scope");
test("invalid-qian-only",strip(trace,["yue","dai"]),"invalid Guan wire scope");test("invalid-dai-only",strip(trace,["yue","qian"]),"invalid Guan wire scope");
for(const k of keys){const bad=structuredClone(trace);delete bad.moves[256].next.pilot[k];test("missing-"+k,bad,"mixed or partial Yue wire fields");}
for(const k of ["yangRng","qianRng","daiMenu"]){const bad=structuredClone(trace);delete bad.moves[256].next.pilot[k];test("missing-"+k,bad,"mixed or partial "+(k.startsWith("yang")?"Yang":k.startsWith("qian")?"Qian":"Jie Dai")+" wire fields");}
console.log("GUAN_YUE_WIRE "+JSON.stringify({steps:trace.moves.length,positives,negatives,current:sha(trace),old52:sha(old52),old50:sha(old50)}));
