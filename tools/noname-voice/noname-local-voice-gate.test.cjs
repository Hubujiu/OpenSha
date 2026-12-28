const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {createLocalVoiceAdmission,createLocalVoiceController,quality}=require("./noname-local-voice-gate.cjs");
const {noiseWav,digest,setup,event}=require("./noname-local-voice-fixture.cjs");
const metrics={duration:.42,sampleRate:16000,channels:1,frames:6720,rms:.07,peak:.15,clippedFraction:0};
function mock(){let prepares=0,plays=0;return {get prepares(){return prepares},get plays(){return plays},async prepare(){prepares++;return {metrics,play(){plays++;let end;const ended=new Promise(r=>end=r);setImmediate(()=>end({status:"ended",graphElapsed:.42}));return {started:Promise.resolve({status:"started"}),ended,stop:()=>end({status:"cancelled"})}},dispose(){}}}}}
function config(f,adapter,override={}){return {index:f.index,root:f.root,rootId:"fixture-root",entries:[f.entry],grants:[f.grant],adapter,...override}}
test("rights first, no-route/hold/mismatch/cancelled/private fail without filesystem read",async()=>{
 const f=setup();try{const a=mock();let reads=0;const io=new Proxy(fs,{get(t,k){const v=t[k];if(k==="lstatSync"||k==="openSync"||k==="readSync")return (...args)=>{reads++;return v(...args)};return v}});
 const none=createLocalVoiceAdmission(config(f,a,{grants:[],io}));assert.equal((await none.admit(event(1))).status,"local-authorization-missing-or-ambiguous");
 const badGrant=createLocalVoiceAdmission(config(f,a,{grants:[{...f.grant,rootId:"wrong"}],io}));assert.equal((await badGrant.admit(event(1))).status,"local-authorization-missing-or-ambiguous");
 const yes=createLocalVoiceAdmission(config(f,a,{io}));
 for(const [change,status] of [[{visibility:"private"},"not-public-committed-event"],[{cancelled:true},"not-public-committed-event"],[{committed:false},"not-public-committed-event"],[{sourceCommit:"c".repeat(40)},"route-exact-id-mismatch"],[{characterId:"other"},"route-missing"],[{skillId:"held"},"route-hold"],[{skillId:"none"},"route-no-route"],[{branchId:"other"},"local-manifest-missing"]])assert.equal((await yes.admit(event(1,change))).status,status);
 const candidate=createLocalVoiceAdmission(config(f,a,{entries:[{...f.entry,assetBlobSha:"c".repeat(40)}],io}));assert.equal((await candidate.admit(event(1))).status,"upstream-candidate-mismatch");
 assert.equal(reads,0);assert.equal(a.prepares,0);
 }finally{f.cleanup()}
});
test("exact local hash, format, path bounds, missing and link rejection; no local path in receipt",async()=>{
 const f=setup();try{const a=mock(),one=async entry=>createLocalVoiceAdmission(config(f,a,{entries:[entry],grants:[{...f.grant,...entry}]})).admit(event(1));
 assert.equal((await one({...f.entry,localFile:"missing.wav"})).status,"local-file-missing");
 assert.equal((await one({...f.entry,localFile:"../fixture.wav"})).status,"invalid-local-name");
 fs.symlinkSync(path.join(f.root,"fixture.wav"),path.join(f.root,"alias.wav"));assert.equal((await one({...f.entry,localFile:"alias.wav"})).status,"local-link-rejected");
 assert.equal((await one({...f.entry,recordingSha256:"0".repeat(64)})).status,"local-recording-digest-mismatch");
 assert.equal((await one({...f.entry,format:"mp3"})).status,"local-format-mismatch");
 assert.equal((await createLocalVoiceAdmission(config(f,a,{maxBytes:40})).admit(event(1))).status,"local-size-limit");
 const accepted=await one(f.entry);assert.equal(accepted.status,"admitted");assert.equal(a.prepares,1);
 assert.ok(!JSON.stringify(accepted.receipt).includes(f.root));assert.ok(!JSON.stringify(accepted.receipt).includes("fixture.wav"));
 assert.equal(accepted.receipt.recordingSha256,f.entry.recordingSha256);assert.equal(accepted.receipt.actualPlayback,false);assert.equal(accepted.receipt.redistributionAuthorized,false);
 }finally{f.cleanup()}
});
test("quality bounds reject zero/clipped/duration/invalid decoding without playback",async()=>{
 const f=setup();try{
 for(const [m,status] of [[{...metrics,rms:0,peak:0},"silent-or-too-quiet"],[{...metrics,peak:1,clippedFraction:.8},"clipping-or-level-rejected"],[{...metrics,duration:.01},"decode-shape-rejected"],[{...metrics,frames:1},"decode-duration-mismatch"],[{...metrics,rms:NaN},"decode-metrics-invalid"]]){
  const a={async prepare(){return {metrics:m,play(){throw Error("must not play")}}}};
  assert.equal((await createLocalVoiceAdmission(config(f,a)).admit(event(1))).status,status);
 }
 assert.equal(quality(metrics),"decoded-signal-pass");
 const clipped=noiseWav({clipped:true}),entry={...f.entry,recordingSha256:digest(clipped),localFile:"clipped.wav"};fs.writeFileSync(path.join(f.root,"clipped.wav"),clipped);const forbidden={async prepare(){throw Error("PCM clipping should be blocked before decoding")}};
 assert.equal((await createLocalVoiceAdmission(config(f,forbidden,{entries:[entry],grants:[{...f.grant,...entry}]})).admit(event(1))).status,"clipping-or-level-rejected");
 assert.equal((await createLocalVoiceAdmission(config(f,{async prepare(){throw Error("private filename")}})).admit(event(1))).status,"local-decode-failed");
 }finally{f.cleanup()}
});
test("controller synthetic mocked state-machine test only; cursor guards dedup/reset and pending cancellation",async()=>{
 const f=setup();try{const a=mock(),c=createLocalVoiceController(createLocalVoiceAdmission(config(f,a)));c.reset("fixture-match",0);const r=await c.start(event(1));assert.equal(r.status,"started");assert.equal(r.receipt.actualPlayback,false);assert.equal((await r.ended).status,"ended");
 assert.equal((await c.start(event(1))).status,"stale-or-duplicate-event");assert.equal(a.plays,1);
 const saved=c.cursor();c.reset(saved.matchId,saved.throughSequence);assert.equal((await c.start(event(1))).status,"stale-or-duplicate-event");
 let resolve;const delayed={prepare:()=>new Promise(r=>resolve=r)};
 const x=createLocalVoiceController(createLocalVoiceAdmission(config(f,delayed)));x.reset("fixture-match",0);const p=x.start(event(2));assert.equal(x.cancel(2),true);resolve({metrics,play(){throw Error("cancel should prevent play")}});assert.equal((await p).status,"cancelled-before-playback");
 }finally{f.cleanup()}
});
