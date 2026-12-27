import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {voiceDriver,auditBatch,pcmDuration,sha256} from "./driver.mjs";
import {loadQueueSource,approvedAssets,runtimeGaps} from "./index.mjs";
import {webVoiceHost} from "./web-host.mjs";
const source=readFileSync(new URL("./fixtures/hero-voice-2999ca9.ts.txt",import.meta.url));
const queueHash=createHash("sha256").update(source).digest("hex");
assert.equal(queueHash,"f9c98563409a3a359a083fdf25ce5afb67580f2e1c7b0c2b721fae45e9897e43","reviewed I/I2 queue fixture changed");
const candidate=await loadQueueSource(source,queueHash);
const candidateCommit="2999ca9f18a977707c65e01860bc86d200e77bfd";
const v1="msgs-4743-classic",v2="msgs-4367-classic";
const base={versionKey:v1,kind:"skill",skillId:"sk-4744",sourceId:"printed",branchId:"base"};
const alt={...base,branchId:"other"},other={...base,versionKey:v2},granted={...base,sourceId:"granted"};
function pulse(marker){
  // Extremely short non-music artificial PCM for structural fixture only;
  // no protected reference audio and no audible speech.
  const b=Buffer.alloc(44+3200);b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(b.length-44,40);b.writeInt16LE(marker,48);return b;
}
async function asset(address,marker=1,opts={}){
  const bytes=pulse(marker);
  return {address,kind:"fixture",approved:true,take:1,audio:"fixture/"+marker+".wav",subtitle:"fixture-caption-"+marker,sha256:await sha256(bytes),bytes,...opts};
}
function skill(seq,address=base,actor=0){const {kind,...origin}=address;return {type:"skill",seq,actor,origin};}
function view(events,{mode="identity",concealed=false,version=v1,skills=[version+"/sk-4744"],rankVersion=v1}={}){
  return {scenario:mode==="ranked"?{id:"contest-pairs-pilot",contest:"pairs",ranked:{versionKey:rankVersion}}:{id:"identity-pilot-v1"},contest:mode==="ranked"?{key:"pairs"}:null,
    players:[{concealed,general:{versionKey:version,name:"same display",skills}}],events};
}
function fake({behavior="normal",defer=false}={}){
  let clock=0,subtitle="",prepared=0,stopped=0,disposed=0,release,callbacks=[],playing=0;
  const gate=defer?new Promise(r=>{release=r;}):Promise.resolve();
  const host={kind:"fixture",now:()=>clock,showSubtitle(s){subtitle=behavior==="wrong-caption"?"wrong":s;},readSubtitle:()=>subtitle,clearSubtitle(){subtitle="";},
    async prepare(a,cb){
      prepared++;callbacks.push(cb);await gate;
      return {async play(){
        if(behavior==="reject")throw Error("autoplay blocked");
        if(behavior==="end-first"){clock+=200;cb.ended({mediaMs:200});return;}
        cb.started();playing++;
        if(behavior==="manual")return;
        clock+=200;cb.ended({mediaMs:behavior==="wrong-duration"?5:200});
      },stop(){stopped++;if(playing)playing--;},dispose(){disposed++;}};
    }};
  return {host,release:()=>release?.(),callbacks,stats:()=>({prepared,stopped,disposed,subtitle,playing}),advance:ms=>{clock+=ms;}};
}
const flush=()=>new Promise(r=>setImmediate(r));
async function setup({mode="identity",behavior="normal",defer=false,assets=null}={}){
  const a=assets??[await asset(base,10),await asset(alt,11),await asset(other,12),await asset(granted,13)],f=fake({behavior,defer});
  const d=await voiceDriver({candidate,assets:a,host:f.host,binding:{candidateCommit,queueSha256:queueHash,mode},captureKind:"fixture"});
  d.reset("match-one",0);return {d,f,a};
}
test("actual fixed candidate source loads, production catalog remains empty",()=>{
  assert.deepEqual(candidate.approvedPilotVoices,[]);assert.equal(typeof candidate.heroVoiceQueue,"function");
  assert.deepEqual(runtimeGaps(source,'function pump(){clip.on("end",close);void clip.play()}'),["production-catalog-empty","derived-granted-source-filter","non-skill-lifecycle-not-routed","host-start-receipt-not-found","pilot-subtitle-sync-not-found"]);
});
test("serialized exact address branches and same-name other version cannot select wrong clip",async()=>{
  const {d,a,f}=await setup();d.observe(view([skill(1,base),skill(2,alt),skill(3,other)]));await d.whenIdle();
  const r=d.report();assert.deepEqual(r.rows.map(x=>[x.seq,x.status,x.audioSha256]),[[1,"callback-complete",a[0].sha256],[2,"callback-complete",a[1].sha256]]);assert.ok(r.rows.every(x=>x.started&&x.ended&&x.displayedSubtitle===a[x.seq-1].subtitle));
  assert.equal(f.stats().subtitle,"");assert.equal(r.applicationIntegrated,false);assert.equal(r.evidenceKind,"fixture");assert.equal(r.formalAcceptance,false);assert.equal(r.actualDevicePlaybackConfirmed,false);
});
test("hidden player, wrong printed skill ownership, wrong identity, cancellation without committed event silent",async()=>{
  const {d,f}=await setup();d.observe(view([skill(1)],{concealed:true}));
  d.observe(view([skill(2)],{skills:[]}));d.observe(view([skill(3)],{version:v2}));d.observe(view([]));await d.whenIdle();assert.equal(d.report().rows.length,0);assert.equal(f.stats().prepared,0);
});
test("actual low-level queue rejects uncommitted/private or wrong branch; candidate's derived/lifecycle gap explicit",async()=>{
  const {d,a,f}=await setup();
  const q=candidate.heroVoiceQueue(a.map(x=>({...x,approved:true})));q.reset("queue");
  q.observe([{matchId:"queue",seq:1,committed:false,visibility:"public",address:base},{matchId:"queue",seq:2,committed:true,visibility:"private",address:base},{matchId:"queue",seq:3,committed:true,visibility:"public",address:{...base,branchId:"wrong"}}]);assert.equal(q.take(),undefined);
  d.observe(view([skill(1,granted),{seq:2,type:"death",actor:0}]));
  await d.whenIdle();assert.equal(f.stats().prepared,0);assert.equal(d.report().rows.length,0);
});
test("restore watermark, duplicate sliding windows and new events don't replay",async()=>{
  const {d,f}=await setup();d.observe(view([skill(1)]));await d.whenIdle();d.observe(view([skill(1)]));await d.whenIdle();
  d.restore("match-one",1);d.observe(view([skill(1),skill(2)]));await d.whenIdle();assert.deepEqual(d.report().rows.map(x=>x.seq),[1,2]);assert.equal(f.stats().prepared,2);
});
test("ranked requires exact scenario/contest version and rejects identity view",async()=>{
  const {d}=await setup({mode:"ranked"});d.observe(view([skill(1)]));d.observe(view([skill(2)],{mode:"ranked",rankVersion:v2}));
  d.observe(view([skill(3)],{mode:"ranked",rankVersion:v1}));await d.whenIdle();assert.deepEqual(d.report().rows.map(r=>r.seq),[3]);
});
test("mute before asynchronous load resolves cannot start stale clip; unmute never replays",async()=>{
  const {d,f}=await setup({defer:true});d.observe(view([skill(1)]));await flush();assert.equal(f.stats().prepared,1);d.mute(true);f.release();await flush();d.observe(view([skill(2)]));d.mute(false);
  d.observe(view([skill(1),skill(2),skill(3)]));await d.whenIdle();const rows=d.report().rows;assert.equal(rows[0].status,"interrupted");assert.equal(rows[0].started,false);assert.equal(rows[1].seq,3);assert.equal(rows[1].status,"callback-complete");assert.equal(f.stats().disposed,2);
});
test("exit while playing stops host, clears subtitle and ignores late callback",async()=>{
  const {d,f}=await setup({behavior:"manual"});d.observe(view([skill(1)]));await flush();assert.equal(f.stats().playing,1);assert.notEqual(f.stats().subtitle,"");
  d.exit();f.callbacks[0].ended({mediaMs:200});await d.whenIdle();assert.equal(f.stats().subtitle,"");assert.equal(f.stats().playing,0);assert.equal(d.report().rows.length,1);assert.equal(d.report().rows[0].status,"interrupted");
});
test("host rejected autoplay, end-before-start, wrong caption and short callback duration fail",async()=>{
  for(const behavior of ["reject","end-first","wrong-caption","wrong-duration"]){const {d}=await setup({behavior});d.observe(view([skill(1)]));await d.whenIdle();const r=d.report().rows[0];assert.equal(r.status,"failed",behavior);if(behavior==="reject"||behavior==="end-first")assert.equal(r.started,false);}
});
test("batch runs exact independent cases and negative controls",async()=>{
  const {d,a}=await setup();const out=await auditBatch({driver:d,cases:[{id:"positive",matchId:"m1",afterSeq:0,steps:[{kind:"observe",view:view([skill(1)])}],expected:[{address:base,seq:1,status:"callback-complete",audioSha256:a[0].sha256}]},{id:"negative",matchId:"m2",afterSeq:0,steps:[{kind:"observe",view:view([skill(1)],{concealed:true})}],expected:[]}]});assert.equal(out.caseAssertionsPassed,true);assert.equal(out.contractPassed,false);assert.equal(out.formalAcceptance,false);assert.equal(out.rows[0].caseId,"positive");assert.ok(out.coverage.some(c=>!c.positive));
});
test("real event capture cannot elevate fixtures; malformed/silent WAV and wrong digest rejected",async()=>{
  const a=await asset(base),f=fake(),binding={candidateCommit,queueSha256:queueHash,mode:"identity"};
  await assert.rejects(()=>voiceDriver({candidate,assets:[a],host:f.host,binding,captureKind:"actual-committed-perspective"}),/fixture/);
  await assert.rejects(()=>voiceDriver({candidate,assets:[{...a,sha256:"e".repeat(64)}],host:f.host,binding,captureKind:"fixture"}),/bytes mismatch/);
  assert.equal(pcmDuration(pulse(0)),null);
});
test("standard web adapter waits for playing/ended callbacks and revokes on stop, not play promise",async()=>{
  let el,revoked=0,started=0,ended=0,paused=0;
  class FakeAudio extends EventTarget{constructor(src){super();this.src=src;this.currentTime=0;el=this;}play(){return Promise.resolve();}pause(){paused++;}removeAttribute(){}load(){}}
  const subtitleNode={textContent:""},url={createObjectURL:()=> "blob:fixture",revokeObjectURL:()=>{revoked++;}};
  const host=webVoiceHost({subtitleNode,AudioClass:FakeAudio,url,clock:()=>0}),a=await asset(base);
  const handle=await host.prepare(a,{started:()=>{started++;},ended:x=>{ended=x.mediaMs;},error:()=>{throw Error("unexpected");}});
  await handle.play();assert.equal(started,0);el.dispatchEvent(new Event("playing"));assert.equal(started,1);el.currentTime=.2;el.dispatchEvent(new Event("ended"));assert.equal(ended,200);
  handle.stop();handle.dispose();el.dispatchEvent(new Event("playing"));assert.equal(started,1);assert.equal(revoked,1);assert.equal(paused,1);
});
test("real read authorization checked first; exact private playback approval and byte digest required",async()=>{
  const a=await asset(base);const recording={address:a.address,take:a.take,audio:"art/voice/hero/fixture.wav",subtitle:a.subtitle,sha256:a.sha256,approved:true,kind:"approved-recording"};
  const manifest=Buffer.from(JSON.stringify({schema:"opensha-approved-voice-audit/1",candidateCommit,assets:[recording]}));
  const permission=Buffer.from(JSON.stringify([{candidateCommit,address:a.address,take:1,audio:recording.audio,audioSha256:a.sha256,subtitleSha256:await sha256(new TextEncoder().encode(a.subtitle)),permitsPrivatePlayback:true,evidenceSha256:"a".repeat(64),reviewerId:"fictional-qa"}]));
  const none=Buffer.from("[]"),hash=b=>createHash("sha256").update(b).digest("hex");let reads=0;const read=()=>{reads++;return Buffer.from(a.bytes);};
  await assert.rejects(()=>approvedAssets({candidateCommit,manifestBytes:manifest,manifestSha256:hash(manifest),permissionBytes:none,permissionSha256:hash(none),read}),/not independently authorized/);assert.equal(reads,0);
  const out=await approvedAssets({candidateCommit,manifestBytes:manifest,manifestSha256:hash(manifest),permissionBytes:permission,permissionSha256:hash(permission),read});assert.equal(out.length,1);assert.equal(reads,1);assert.equal(out[0].permissionSha256,hash(permission));
  await assert.rejects(()=>approvedAssets({candidateCommit,manifestBytes:manifest,manifestSha256:hash(manifest),permissionBytes:permission,permissionSha256:hash(permission),read:()=>pulse(99)}),/wrong/);
});

test("complete fixture batch requires positive and five independent negative scenarios per selected skill address",async()=>{
  const a=await asset(base,10),{d}=await setup({assets:[a]});
  const c=(id,steps,control,extra={})=>({id,matchId:id,afterSeq:0,steps,expected:control?[]:[{address:base,status:"callback-complete",seq:1,audioSha256:a.sha256}],...(control?{negativeFor:{address:base,control}}:{}),...extra});
  const cases=[
    c("positive",[{kind:"observe",view:view([skill(1)])}]),
    c("owner",[{kind:"observe",view:view([skill(1)],{version:v2})}],"wrong-identity"),
    c("source",[{kind:"observe",view:view([skill(1,{...base,sourceId:"unexpected"})])}],"wrong-source"),
    c("cancel",[{kind:"observe",view:view([])}],"cancel",{rejection:{actionId:"cancel-fixture",before:"a".repeat(64),after:"a".repeat(64)}}),
    c("hidden",[{kind:"observe",view:view([skill(1)],{concealed:true})}],"hidden"),
    c("restored",[{kind:"restore",matchId:"restored",afterSeq:1},{kind:"observe",view:view([skill(1)])}],"restore")
  ];
  const out=await auditBatch({driver:d,cases});assert.equal(out.contractPassed,true);assert.equal(out.evidenceKind,"fixture");assert.equal(out.formalAcceptance,false);
  const f=await setup({assets:[a]});const partial=await auditBatch({driver:f.d,cases:cases.slice(0,-1)});assert.equal(partial.contractPassed,false);assert.deepEqual(partial.coverage[0].missingControls,["restore"]);
});
