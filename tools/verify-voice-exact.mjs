import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {encode,legalActions,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {at07} from "../tests/h207.ts";
import {giftDecision} from "../tests/gifts.ts";
import {atlasAt,atlasStep} from "../tests/atlas-pilot.ts";
import {pilotSpeech,approvedPilotVoices} from "../ui/hero-voice.ts";
import {voicePlayback} from "../ui/voice-playback.ts";

const baseline=process.argv.includes("--expect-baseline-duplicate"),hash=x=>createHash("sha256").update(x).digest("hex");
let routed=0,cancelled=0,restored=0,privateCount=0,invalid=0,duplicateCases=0,baselineDiscrepancies=0,hostRequests=0,wrongCatalog=0;
const rows=[];
const exact=(e)=>({kind:"skill",...e.origin});
function fixture(a,tag=""){
 const id=[a.versionKey,a.sourceId,a.skillId,a.branchId].join("/");
 return {address:a,take:1,approved:true,audio:"test-only://unplayed/"+id+tag,subtitle:"TEST ONLY "+id+tag};
}
const actual=(before,after,key,branch)=>after.state.events.filter(e=>e.seq>before.state.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&(branch===undefined||e.origin.branchId===branch));
function silence(before,after){
 const q=pilotSpeech();q.reset("no-audio",before.state.sequence);
 assert.deepEqual(q.observe(perspective(after.state,0),before.state.sequence).filter(x=>x.address.kind==="skill"),[]);
 assert.equal(q.take(),undefined);cancelled++;
}
function privateOffer(m){
 const b=m.state,q=b.prompt;assert.equal(q.kind,"pick");
 for(const p of b.players)if(p.seat!==q.actor){const v=perspective(b,p.seat);assert.equal(v.prompt.kind,"pick");assert.deepEqual(v.prompt.options,[]);assert.deepEqual(v.actions,[]);}
 const a=legalActions(b)[0],save=encode(m);for(const x of [{...a,at:a.at-1},{...a,actor:(a.actor+1)%5},{...a,index:q.options.length}]){assert.equal(trySubmit(m,x).accepted,false);assert.equal(encode(m),save);invalid++;}
 privateCount++;
}
async function prove(before,after,key,branch){
 const events=actual(before,after,key,branch);assert.equal(events.length,1);
 const e=events[0],a=exact(e),asset=fixture(a);
 const other=after.state.players.find(p=>p.seat!==e.actor).seat,view=perspective(after.state,other);
 assert.ok(view.events.some(x=>x.seq===e.seq&&JSON.stringify(x.origin)===JSON.stringify(e.origin)));
 const q=pilotSpeech([asset]);q.reset("test-only",before.state.sequence);
 const accepted=q.observe(view,before.state.sequence).filter(x=>x.address.kind==="skill"&&x.seq===e.seq);
 assert.deepEqual(accepted,[{seq:e.seq,address:a,available:true}]);routed++;
 const receipts=[],opens=[],callbacks=[];
 const playback=voicePlayback(q,(ticket,cb)=>{opens.push(ticket);callbacks.push(cb);return {play:()=>Promise.resolve(),dispose:()=>{}}},()=>true,r=>receipts.push(r));
 playback.pump();await Promise.resolve();
 assert.equal(opens.length,1);hostRequests++;
 assert.deepEqual(opens[0].address,a);assert.equal(opens[0].seq,e.seq);assert.equal(opens[0].clip.audio,asset.audio);assert.equal(opens[0].clip.subtitle,asset.subtitle);
 assert.deepEqual(receipts.map(r=>r.stage),["request","accepted"]);assert.ok(receipts.every(r=>!r.started&&!r.subtitle));
 callbacks[0].end();callbacks[0].playing();assert.equal(receipts.at(-1).stage,"ended");assert.ok(receipts.every(r=>!r.started&&!r.subtitle));
 assert.deepEqual(q.observe(view,before.state.sequence),[]);playback.pump();assert.equal(opens.length,1);
 const empty=pilotSpeech();empty.reset("production-empty",before.state.sequence);
 assert.equal(empty.observe(view,before.state.sequence).find(x=>x.seq===e.seq)?.available,false);assert.equal(empty.take(),undefined);
 for(const wrong of [{...a,versionKey:"msgs-1-classic"},{...a,sourceId:"test-mismatch"},{...a,branchId:"test-mismatch"}]){
  const mismatched=pilotSpeech([fixture(wrong)]);mismatched.reset("wrong-address",before.state.sequence);
  assert.equal(mismatched.observe(view,before.state.sequence).find(x=>x.seq===e.seq)?.available,false);assert.equal(mismatched.take(),undefined);wrongCatalog++;
 }
 const cold=restore(after.state.scenario,encode(after));assert.deepEqual(cold.state,after.state);
 q.reset("restored",cold.state.sequence);assert.deepEqual(q.observe(perspective(cold.state,other),cold.state.sequence),[]);playback.pump();assert.equal(opens.length,1);restored++;
 // Simulated duplicate transport row constructed from the *actual* event.
 // The engine itself still has one event; host request was already once.
 const q2=pilotSpeech([asset,fixture({...a,branchId:"test-conflicting-duplicate"},"/conflict")]);q2.reset("duplicate",before.state.sequence);
 const dup={...view,events:[e,{...e,origin:{...e.origin,branchId:"test-conflicting-duplicate"}}]};
 const hits=q2.observe(dup,before.state.sequence),first=q2.take();
 assert.equal(first?.seq,e.seq);assert.deepEqual(first?.address,a);q2.finish(first);assert.equal(q2.take(),undefined);
 assert.equal(hits.length,baseline?2:1);
 if(baseline)baselineDiscrepancies++;
 else{
  assert.deepEqual(hits,[{seq:e.seq,address:a,available:true}]);
  const q3=pilotSpeech([asset]);q3.reset("invalid-seq",before.state.sequence);
  assert.deepEqual(q3.observe({...view,events:[{...e,seq:Number.MAX_SAFE_INTEGER+1},e]},before.state.sequence),[{seq:e.seq,address:a,available:true}]);
  assert.deepEqual(q3.take()?.address,a);
 }
 duplicateCases++;
 rows.push({key,branch:a.branchId,origin:a.sourceId,skill:a.skillId,step:after.state.revision,seq:e.seq,actor:e.actor,viewer:other,prefixSha:hash(encode(before)),resultSha:hash(encode(after)),diagnosticRows:hits.length,hostTickets:1,actualAudio:false});
}
assert.equal(approvedPilotVoices.length,0);
const mao="msgs-2828-classic";let m=at07(mao,5);
for(const [rev,branch] of [[11,"draw"],[14,"discard"],[18,"damage"]]){
 while(m.state.revision<rev)m=submit(m,giftDecision(m.state,mao));
 privateOffer(m);const a=giftDecision(m.state,mao),cancel=submit(m,legalActions(m.state).at(-1));
 silence(m,cancel);const next=submit(restore(pilotIdentity(5,mao),encode(m)),a);
 await prove(m,next,mao,branch);m=next;
}
const atlas="msgs-4367-classic";
for(const rev of [12,60]){
 const before=atlasAt(2,rev),after=atlasStep(before);
 const [e]=actual(before,after,atlas);assert.ok(e&&e.origin.skillId==="sk-4369");
 await prove(before,after,atlas,e.origin.branchId);
}
const start=atlasAt(1,17),opened=atlasStep(start),one=atlasStep(opened);
privateOffer(one);silence(start,submit(one,legalActions(one.state).at(-1)));
const done=atlasStep(atlasStep(restore(one.state.scenario,encode(one))));
await prove(start,done,atlas,"base");
assert.equal(routed,6);assert.equal(hostRequests,6);assert.equal(cancelled,4);assert.equal(privateCount,4);assert.equal(duplicateCases,6);
console.log(JSON.stringify({baseline,routed,cancelled,restored,privateCount,invalid,duplicateCases,baselineDiscrepancies,hostRequests,wrongCatalog,rows,actualAudio:false,productionApproved:approvedPilotVoices.length}));
