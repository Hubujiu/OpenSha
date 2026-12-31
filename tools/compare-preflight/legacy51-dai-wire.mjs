import {legacyTranscript} from "../legacy-replay.mjs";
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const dai=["daiTurn","daiPaid","daiBan","daiMenu"],qian=["qianShieldTargets","qianShieldReceipt","qianTargets","qianCards","qianPending","qianResults","qianWards","qianPrevented","qianExpired","qianLoss","qianDiscard","qianAskedTurn","qianDoneTurn","qianRng"],
 yang=["compareTargets","compareCards","comparePending","compareResults","yangDamage","yangClosed","yangReceipt","yangOpen","yangEquipment","yangTargets","yangMenuHit","yangRng"];
const sha=x=>createHash("sha256").update(x).digest("hex"),frames=t=>[t.initial,...t.moves.map(x=>x.next)],bytes=t=>JSON.stringify(t)+"\n";
const root=arg=>{const i=process.argv.indexOf(arg);return i<0?null:resolve(process.argv[i+1]);};
function from(src,opts){
 const r=spawnSync(process.execPath,["tools/compare-preflight/real-qian.mjs","--host-only","--take-fixed"],{cwd:src,encoding:"utf8",maxBuffer:16*1024*1024});if(r.error)throw r.error;assert.equal(r.status,0,r.stderr);
 const rows=r.stdout.split(/\r?\n/).filter(x=>x.startsWith("QIAN_TAKE_FIXED ")).map(x=>JSON.parse(x.slice(16)));assert.equal(rows.length,1);const row=rows[0];
 const raw=readFileSync(resolve(src,".nsh/verify/qian-shixia/shield-take-loss.ndjson"),"utf8"),input=JSON.parse(raw),trace=opts.current?legacyTranscript(input):input;
 assert.equal(sha(raw),row.trace);assert.equal(trace.moves.length,row.steps);assert.equal(row.seed,100);assert.equal(row.takeProbe,true);assert.ok(trace.moves.at(-1).next.result!==0);
 for(const x of frames(trace)){assert.ok(dai.every(k=>Object.hasOwn(x.pilot,k)===opts.current));if(opts.current){assert.equal(x.pilot.daiTurn,0);assert.equal(x.pilot.daiPaid,0);assert.deepEqual(x.pilot.daiBan,[]);assert.deepEqual(x.pilot.daiMenu,[]);}}
 return {row,raw,trace,input};
}
const strip=(t,keys)=>{const c=structuredClone(t);for(const q of frames(c))for(const k of keys)delete q.pilot[k];return c;};
const current=from(process.cwd(),{current:true}),legacy=strip(current.trace,dai),oldRoot=root("--old-root");
let realOld=null;if(oldRoot){realOld=from(oldRoot,{current:false});assert.equal(bytes(legacy),realOld.raw,"actual old51 trace equals new exact empty Dai normalization");assert.equal(current.row.save,realOld.row.save,"old51 original save hash unchanged");}
const work=".nsh/verify/jie-dai-legacy",exe="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");mkdirSync(work,{recursive:true});let positives=0,negatives=0;
function verify(name,t,error=null){const raw=bytes(t),p=work+"/"+name+".ndjson";writeFileSync(p,raw);const r=spawnSync(exe,["verify",p],{encoding:"utf8"});if(r.error)throw r.error;if(error===null){assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Lean accepted 1 complete match/);positives++;}else{assert.equal(r.status,1,r.stdout);assert.ok(r.stderr.includes(error),r.stderr);negatives++;}return sha(raw);}
verify("versioned",current.input);
const newSha=verify("current-qian",current.trace),oldSha=verify("legacy51",legacy);if(realOld)verify("actual-old51",realOld.trace);
let bad=structuredClone(legacy);bad.initial.pilot.daiTurn=0;verify("mixed",bad,"mixed or partial Jie Dai wire fields");
bad=structuredClone(legacy);bad.moves.at(-1).next.people[0].general="msgs-1556-classic";verify("late",bad,"legacy Jie Dai wire cannot contain Jie Dai");
bad=structuredClone(legacy);bad.initial.pool[0].push("msgs-1556-classic");verify("pool",bad,"legacy Jie Dai wire cannot contain Jie Dai");
bad=structuredClone(legacy);bad.initial.pilot.tag="daiOffer";verify("reserved",bad,"legacy Jie Dai wire cannot contain Jie Dai prompt");
bad=structuredClone(legacy);delete bad.initial.pilot.qianRng;verify("old-qian-omission",bad,"mixed or partial Qian wire fields");
bad=structuredClone(legacy);delete bad.initial.pilot.yangRng;verify("old-yang-omission",bad,"mixed or partial Yang wire fields");
const actual=legacyTranscript(JSON.parse(readFileSync(".nsh/verify/jie-dai/mount-32.ndjson","utf8")));
verify("actual-jie-dai-omits-all",strip(actual,dai),"legacy Jie Dai wire cannot contain Jie Dai");
bad=structuredClone(actual);delete bad.initial.pilot.daiMenu;verify("actual-jie-dai-omits-one",bad,"mixed or partial Jie Dai wire fields");
const cross=[];for(const [arg,relative,keys] of [["--old50-root",".nsh/verify/yang-borrow/hand.ndjson",[...dai,...qian]],["--old49-root",".nsh/verify/chen-experiment/seed1.ndjson",[...dai,...qian,...yang]]]){
 const old=root(arg);if(!old)continue;
 const orig=readFileSync(resolve(old,relative),"utf8"),normalized=bytes(strip(legacyTranscript(JSON.parse(readFileSync(relative,"utf8"))),keys));assert.equal(normalized,orig,"exact older current wire minus only added empty fields");cross.push({arg,trace:sha(orig)});
}
console.log("DAI_LEGACY_WIRE "+JSON.stringify({newSha,oldSha,actualOld:realOld?sha(realOld.raw):null,save:current.row.save,steps:current.row.steps,positives,negatives,cross,scope:"strict whole old no-Dai shape; exact old Yang/Qian required; historical cross-byte comparisons"}));
