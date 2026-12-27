import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const keys=["compareTargets","compareCards","comparePending","compareResults","yangDamage","yangClosed","yangReceipt","yangOpen","yangEquipment","yangTargets","yangMenuHit","yangRng"];
const sha=x=>createHash("sha256").update(x).digest("hex");
const oldAt=process.argv.indexOf("--old-root"),oldRoot=oldAt<0?null:resolve(process.argv[oldAt+1]);
const src=oldRoot??process.cwd();
const from=async path=>import(pathToFileURL(resolve(src,path)).href);
const {pilotIdentity}=await from("standard/hero-pilot.ts"),{newMatch,submit,perspective,chooseBotAction,restore,encode}=await from("engine/index.ts"),{project,command}=await from("engine/kernel.ts");
const version="msgs-3338-classic",mode=pilotIdentity(5,version);
let m=newMatch(mode,1),trace={initial:project(m.state),moves:[]};
while(m.state.prompt&&trace.moves.length<1800){
 const q=m.state.prompt,v=perspective(m.state,q.actor),i=v.candidates.findIndex(x=>x.versionKey===version);
 const a=m.state.draft&&i>=0?v.actions[i]:chooseBotAction(v);
 m=submit(m,a);trace.moves.push({action:command(a),next:project(m.state)});
}
assert.ok(m.state.result!==null&&m.state.players.some(p=>p.general?.versionKey===version),"real old hero game must finish");
assert.deepEqual(restore(mode,encode(m)).state,m.state);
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
const oldTrace=verify("legacy49",legacy),currentTrace=oldRoot?null:verify("current-non-yang",trace);
const mixed=structuredClone(legacy);mixed.initial.pilot.yangOpen=[];
verify("mixed-wire",mixed,"mixed or partial Yang wire fields");
const late=structuredClone(legacy);late.moves.at(-1).next.people[0].general="msgs-3664-classic";
verify("legacy-yang-late",late,"legacy Yang wire cannot contain Yang");
const pool=structuredClone(legacy);pool.initial.pool[0].push("msgs-3664-classic");
verify("legacy-yang-pool",pool,"legacy Yang wire cannot contain Yang");
const reserved=structuredClone(legacy);reserved.initial.pilot.tag="yangBorrow";
verify("legacy-prompt",reserved,"legacy Yang wire cannot contain Yang prompt");
const unrelated=structuredClone(legacy);delete unrelated.initial.pilot.chenJournal;verify("missing-old-field",unrelated,"chenJournal");
const trueYang=JSON.parse(readFileSync(".nsh/verify/yang-borrow/hand.ndjson","utf8"));
verify("actual-yang-omits-all",oldShape(trueYang),"legacy Yang wire cannot contain Yang");
const partial=structuredClone(trueYang);delete partial.initial.pilot.yangMenuHit;
verify("actual-yang-omits-one",partial,"mixed or partial Yang wire fields");
console.log("YANG_LEGACY_WIRE "+JSON.stringify({sourceShape:oldRoot?"actual separately checked out old49":"actual current non-Yang game with explicit removal of only new fields",oldTrace,currentTrace,save:sha(encode(m)),steps:trace.moves.length,result:m.state.result,positives,negatives,scope:"whole-transcript legacy shape only, no Yang in seats, draft pool or reserved prompt; strict current wire otherwise"}));
