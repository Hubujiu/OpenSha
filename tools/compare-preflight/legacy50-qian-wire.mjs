import {legacyTranscript} from "../legacy-replay.mjs";
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const arrays=["qianShieldTargets","qianShieldReceipt","qianTargets","qianCards","qianPending","qianResults","qianWards","qianPrevented","qianExpired","qianLoss","qianDiscard"],
 nums=["qianAskedTurn","qianDoneTurn","qianRng"],keys=[...arrays,...nums];
const sha=x=>createHash("sha256").update(x).digest("hex"),at=process.argv.indexOf("--old-root"),oldRoot=at<0?null:resolve(process.argv[at+1]),src=oldRoot??process.cwd();
const run=spawnSync(process.execPath,["tools/compare-preflight/real-borrow.mjs","--host-only"],{cwd:src,encoding:"utf8",maxBuffer:16*1024*1024});
if(run.error)throw run.error;assert.equal(run.status,0,run.stderr);
const rows=run.stdout.split(/\r?\n/).filter(x=>x.startsWith("REAL_JIEBING ")).map(x=>JSON.parse(x.slice(13)));
assert.deepEqual(rows.map(r=>r.policy),["cancel","hand","gear"],"exact historical Yang fixed scenarios");
const row=rows[1],raw=readFileSync(resolve(src,".nsh/verify/yang-borrow/hand.ndjson"),"utf8"),input=JSON.parse(raw),trace=!oldRoot?legacyTranscript(input):input;
assert.equal(sha(raw),row.trace);assert.equal(trace.moves.length,row.steps);assert.ok(trace.moves.at(-1).next.result!==0);
const frames=t=>[t.initial,...t.moves.map(x=>x.next)];
for(const q of frames(trace)){
 assert.ok(keys.every(k=>Object.hasOwn(q.pilot,k)===!oldRoot));
 if(!oldRoot){for(const k of arrays)assert.deepEqual(q.pilot[k],[]);for(const k of nums)assert.equal(q.pilot[k],0);}
}
function oldShape(t){const copy=structuredClone(t);for(const q of frames(copy))for(const k of keys)delete q.pilot[k];return copy;}
const legacy=oldRoot?trace:oldShape(trace),work=".nsh/verify/qian-legacy",runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
mkdirSync(work,{recursive:true});let positives=0,negatives=0;
function verify(name,t,expected=null){
 const raw=JSON.stringify(t)+"\n",path=work+"/"+name+".ndjson";writeFileSync(path,raw);
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});if(r.error)throw r.error;
 if(expected===null){assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Lean accepted 1 complete match/);positives++;}
 else {assert.equal(r.status,1,r.stdout);if(expected)assert.ok(r.stderr.includes(expected),r.stderr);negatives++;}
 return sha(raw);
}
if(!oldRoot)verify("versioned",input);
const oldTrace=verify("legacy50",legacy),currentTrace=oldRoot?null:verify("current-yang",trace);
const mixed=structuredClone(legacy);mixed.initial.pilot.qianWards=[];
verify("mixed-qian-wire",mixed,"mixed or partial Qian wire fields");
const late=structuredClone(legacy);late.moves.at(-1).next.people[0].general="msgs-12848-classic";
verify("legacy-qian-late",late,"legacy Qian wire cannot contain Qian");
const pool=structuredClone(legacy);pool.initial.pool[0].push("msgs-12848-classic");
verify("legacy-qian-pool",pool,"legacy Qian wire cannot contain Qian");
const reserved=structuredClone(legacy);reserved.initial.pilot.tag="qianShield";
verify("legacy-qian-prompt",reserved,"legacy Qian wire cannot contain Qian prompt");
const oldYangField=structuredClone(legacy);delete oldYangField.initial.pilot.yangMenuHit;
verify("legacy50-yang-omission",oldYangField,"mixed or partial Yang wire fields");
const trueQian=legacyTranscript(JSON.parse(readFileSync(".nsh/verify/qian-shixia/shield-take-loss.ndjson","utf8")));
verify("actual-qian-omits-all",oldShape(trueQian),"legacy Qian wire cannot contain Qian");
const partial=structuredClone(trueQian);delete partial.initial.pilot.qianAskedTurn;
verify("actual-qian-omits-one",partial,"mixed or partial Qian wire fields");
console.log("QIAN_LEGACY_WIRE "+JSON.stringify({sourceShape:oldRoot?"actual separately checked out old50":"actual current Yang game with explicit removal of only Qian empty fields",oldTrace,currentTrace,save:row.save,sourceTrace:row.trace,steps:trace.moves.length,result:trace.moves.at(-1).next.result,positives,negatives,scope:"whole old shape only; exact Qian presence/mixed shape and old Yang omission reject"}));
