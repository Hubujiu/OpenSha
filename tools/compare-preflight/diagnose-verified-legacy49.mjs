import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
const keys=["compareTargets","compareCards","comparePending","compareResults","yangDamage","yangClosed","yangReceipt","yangOpen","yangEquipment","yangTargets","yangMenuHit","yangRng"];
const sha=s=>createHash("sha256").update(s).digest("hex");
function run(root){
 const r=spawnSync(process.execPath,["tools/verify-h4b-chen.mjs","--host-only"],{cwd:root,encoding:"utf8",maxBuffer:16*1024*1024});if(r.error)throw r.error;
 assert.equal(r.status,0,r.stderr);
 const rows=r.stdout.split(/\r?\n/).filter(x=>x.startsWith("CHEN_REAL_GAME ")).map(x=>JSON.parse(x.slice(15)));
 assert.deepEqual(rows.map(x=>x.seed),[1,2,6]);
 return rows.map(row=>{const raw=readFileSync(resolve(root,".nsh/verify/chen-experiment/seed"+row.seed+".ndjson"),"utf8");assert.equal(sha(raw),row.raw);return {row,raw,trace:JSON.parse(raw)}});
}
const old=run(resolve(process.argv[2])),next=run(resolve(process.argv[3])),reports=[];
for(let i=0;i<old.length;i++){
 const a=old[i],b=next[i],copy=structuredClone(b.trace);
 for(const frame of [copy.initial,...copy.moves.map(m=>m.next)]){
   for(const k of keys){assert.ok(Object.hasOwn(frame.pilot,k));assert.deepEqual(frame.pilot[k],k==="yangMenuHit"||k==="yangRng"?0:[]);delete frame.pilot[k];}
 }
 assert.equal(JSON.stringify(copy)+"\n",a.raw,"old bytes exactly match current after only twelve empty Yang defaults removed");
 assert.equal(b.row.save,a.row.save);
 reports.push({seed:a.row.seed,steps:a.row.steps,oldRaw:a.row.raw,newRaw:b.row.raw,normalizedRaw:sha(JSON.stringify(copy)+"\n"),save:a.row.save});
}
console.log("CHEN_VERIFIED_LEGACY_HOST "+JSON.stringify({reports,scope:"actual source old and new original driver, exact raw normalization; no Lean execution in this diagnostic"}));
