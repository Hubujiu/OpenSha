import {legacyTranscript} from "../legacy-replay.mjs";
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const keys=["yuePending","yueReceipt","yueMenu"],frames=t=>[t.initial,...t.moves.map(x=>x.next)],bytes=t=>JSON.stringify(t)+"\n",sha=x=>createHash("sha256").update(x).digest("hex");
const at=process.argv.indexOf("--old-root"),oldRoot=at<0?null:resolve(process.argv[at+1]);
function from(src,current){
 const p=spawnSync(process.execPath,["tools/compare-preflight/real-jie-dai.mjs","32","mount","--host-only"],{cwd:src,encoding:"utf8",maxBuffer:16*1024*1024});if(p.error)throw p.error;assert.equal(p.status,0,p.stderr);
 const rows=p.stdout.split(/\r?\n/).filter(x=>x.startsWith("JIE_DAI_ACTUAL ")).map(x=>JSON.parse(x.slice(15)));assert.equal(rows.length,1);const row=rows[0],raw=readFileSync(resolve(src,".nsh/verify/jie-dai/mount-32.ndjson"),"utf8"),input=JSON.parse(raw),trace=current?legacyTranscript(input):input;
 assert.equal(row.seed,32);assert.equal(row.policy,"mount");assert.equal(row.trace,sha(raw));assert.equal(row.steps,trace.moves.length);
 for(const f of frames(trace)){assert.ok(keys.every(k=>Object.hasOwn(f.pilot,k)===current));if(current)for(const k of keys)assert.deepEqual(f.pilot[k],[]);}
 return {row,raw,trace,input};
}
const strip=t=>{const c=structuredClone(t);for(const f of frames(c))for(const k of keys)delete f.pilot[k];return c;};
const current=from(process.cwd(),true),legacy=strip(current.trace),old=oldRoot?from(oldRoot,false):null;
if(old){assert.equal(bytes(legacy),old.raw,"old52 actual exact source trace equals current removing only empty Yue fields");assert.equal(current.row.save,old.row.save);}
const work=".nsh/verify/yue-legacy",exe="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");mkdirSync(work,{recursive:true});let positives=0,negatives=0;
function verify(name,t,error=null){const raw=bytes(t),p=work+"/"+name+".ndjson";writeFileSync(p,raw);const r=spawnSync(exe,["verify",p],{encoding:"utf8"});if(r.error)throw r.error;if(!error){assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Lean accepted 1 complete match/);positives++;}else{assert.equal(r.status,1,r.stdout);assert.ok(r.stderr.includes(error),r.stderr);negatives++;}return sha(raw);}
verify("versioned",current.input);
const newSha=verify("current-dai",current.trace),oldSha=verify("legacy52",legacy);if(old)verify("actual-direct-old52",old.trace);
let bad=structuredClone(legacy);bad.initial.pilot.yueMenu=[];verify("mixed",bad,"mixed or partial Yue wire fields");
bad=structuredClone(legacy);bad.moves.at(-1).next.people[0].general="msgs-2224-classic";verify("late",bad,"legacy Yue wire cannot contain Yue");
bad=structuredClone(legacy);bad.initial.pool[0].push("msgs-2224-classic");verify("pool",bad,"legacy Yue wire cannot contain Yue");
bad=structuredClone(legacy);bad.initial.pilot.tag="xiaoguo";verify("prompt",bad,"legacy Yue wire cannot contain Yue prompt");
for(const [k,reason] of [["daiMenu","mixed or partial Jie Dai wire fields"],["qianRng","mixed or partial Qian wire fields"],["yangRng","mixed or partial Yang wire fields"]]){bad=structuredClone(legacy);delete bad.initial.pilot[k];verify("missing-"+k,bad,reason);}
const actual=legacyTranscript(JSON.parse(readFileSync(".nsh/verify/yue/1-0.ndjson","utf8")));
verify("actual-yue-omits-all",strip(actual),"legacy Yue wire cannot contain Yue");
bad=structuredClone(actual);delete bad.initial.pilot.yueReceipt;verify("actual-yue-omits-one",bad,"mixed or partial Yue wire fields");
console.log("YUE_LEGACY_WIRE "+JSON.stringify({newSha,oldSha,directOld:old?sha(old.raw):null,save:current.row.save,steps:current.row.steps,positives,negatives,scope:"only all three empty Yue fields on whole transcripts where exact Yue cannot be present; earlier required guards retained"}));
