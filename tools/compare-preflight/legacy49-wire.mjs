import {legacyTranscript} from "../legacy-replay.mjs";
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const keys=["compareTargets","compareCards","comparePending","compareResults","yangDamage","yangClosed","yangReceipt","yangOpen","yangEquipment","yangTargets","yangMenuHit","yangRng"];
const sha=x=>createHash("sha256").update(x).digest("hex");
const oldAt=process.argv.indexOf("--old-root"),oldRoot=oldAt<0?null:resolve(process.argv[oldAt+1]);
const src=oldRoot??process.cwd();
// The previously verified Chen driver encodes its exact legal action policy;
// do not substitute a generic bot for this historical proof fixture.
const run=spawnSync(process.execPath,["tools/verify-h4b-chen.mjs","--host-only"],{cwd:src,encoding:"utf8",maxBuffer:16*1024*1024});
if(run.error)throw run.error;
assert.equal(run.status,0,run.stderr);
const rows=run.stdout.split(/\r?\n/).filter(x=>x.startsWith("CHEN_REAL_GAME ")).map(x=>JSON.parse(x.slice(15)));
assert.deepEqual(rows.map(x=>x.seed),[1,2,6],"original exact Chen driver game scope");
const row=rows[0],raw=readFileSync(resolve(src,".nsh/verify/chen-experiment/seed1.ndjson"),"utf8"),input=JSON.parse(raw),trace=!oldRoot?legacyTranscript(input):input;
assert.equal(sha(raw),row.raw,"original Chen driver actual trace identity");assert.equal(trace.moves.length,row.steps);
assert.ok(trace.moves.at(-1).next.result!==0&&trace.moves.at(-1).next.people.some(p=>p.general==="msgs-3338-classic"),"actual Chen completed game");
const frames=t=>[t.initial,...t.moves.map(x=>x.next)];
assert.ok(frames(trace).every(q=>keys.every(k=>Object.hasOwn(q.pilot,k)===!oldRoot)),"exact old/new wire shape");
function oldShape(t){const copy=structuredClone(t);for(const q of frames(copy))for(const k of keys)delete q.pilot[k];return copy;}
const legacy=oldRoot?trace:oldShape(trace),work=".nsh/verify/yang-legacy",runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
mkdirSync(work,{recursive:true});let positives=0,negatives=0;
function verify(name,t,expected=null){
 const raw=JSON.stringify(t)+"\n",path=work+"/"+name+".ndjson";writeFileSync(path,raw);
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});if(r.error)throw r.error;
 if(expected===null){assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Lean accepted 1 complete match/);positives++;}
 else {assert.equal(r.status,1,r.stdout);if(expected)assert.ok(r.stderr.includes(expected),r.stderr);negatives++;}
 return sha(raw);
}
if(!oldRoot)verify("versioned",input);
const oldTrace=verify("legacy49",legacy),currentTrace=oldRoot?null:verify("current-non-yang",trace);
const mixed=structuredClone(legacy);mixed.initial.pilot.yangOpen=[];
verify("mixed-wire",mixed,"mixed or partial Yang wire fields");
const late=structuredClone(legacy);late.moves.at(-1).next.people[0].general="msgs-3664-classic";
verify("legacy-yang-late",late,"legacy Yang wire cannot contain Yang");
const pool=structuredClone(legacy);pool.initial.pool[0].push("msgs-3664-classic");
verify("legacy-yang-pool",pool,"legacy Yang wire cannot contain Yang");
const reserved=structuredClone(legacy);reserved.initial.pilot.tag="yangBorrow";
verify("legacy-prompt",reserved,"legacy Yang wire cannot contain Yang prompt");
const unrelated=structuredClone(legacy);delete unrelated.initial.pilot.judgment.journal;verify("missing-old-field",unrelated,"journal");
const trueYang=legacyTranscript(JSON.parse(readFileSync(".nsh/verify/yang-borrow/hand.ndjson","utf8")));
verify("actual-yang-omits-all",oldShape(trueYang),"legacy Yang wire cannot contain Yang");
const partial=structuredClone(trueYang);delete partial.initial.pilot.yangMenuHit;
verify("actual-yang-omits-one",partial,"mixed or partial Yang wire fields");
console.log("YANG_LEGACY_WIRE "+JSON.stringify({sourceShape:oldRoot?"actual separately checked out old49":"actual current non-Yang game with explicit removal of only new fields",oldTrace,currentTrace,save:row.save,sourceTrace:row.raw,steps:trace.moves.length,result:trace.moves.at(-1).next.result,originalDriverSeeds:rows.map(x=>x.seed),positives,negatives,scope:"whole-transcript legacy shape only, no Yang in seats, draft pool or reserved prompt; strict current wire otherwise"}));
