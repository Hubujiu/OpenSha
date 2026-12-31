import {legacyTranscript} from "../legacy-replay.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const sha=x=>createHash("sha256").update(x).digest("hex"),old=resolve(process.argv[2]);
function run(root){const p=spawnSync(process.execPath,["tools/compare-preflight/real-yue.mjs","--host-only"],{encoding:"utf8",cwd:root,maxBuffer:16*1024*1024});if(p.error)throw p.error;assert.equal(p.status,0,p.stderr);return p.stdout.split(/\r?\n/).filter(l=>l.startsWith("YUE_REAL ")).map(l=>JSON.parse(l.slice(9)));}
const a=run(old),b=run(process.cwd());assert.equal(a.length,7);assert.equal(a.length,b.length);
for(const r of b){const p=".nsh/verify/yue/"+r.seed+"-"+r.variant+".ndjson",x=readFileSync(resolve(old,p),"utf8"),y=readFileSync(p,"utf8");assert.equal(sha(y),r.trace);
  const legacy=JSON.stringify(legacyTranscript(JSON.parse(y)))+"\n";
  assert.equal(x,legacy);
  assert.deepEqual(a[b.indexOf(r)],{...r,trace:sha(legacy)});}
console.log("EXACT_53_YUE "+JSON.stringify({matches:a.length,steps:a.reduce((n,r)=>n+r.steps,0),saveAndTraceEqual:true,traces:a.map(r=>({seed:r.seed,variant:r.variant,steps:r.steps,save:r.save,trace:r.trace}))}));
