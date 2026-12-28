// Actual Chromium WebAudio graph lifecycle on original unpitched synthetic test signal.
// Headless/muted output is not speaker listening or real hero recording acceptance.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{spawn,spawnSync}=require("node:child_process");
const {createLocalVoiceAdmission,createLocalVoiceController}=require("./noname-local-voice-gate.cjs");
const {setup,event,noiseWav,digest}=require("./noname-local-voice-fixture.cjs");
const chrome=[process.env.OPEN_SHA_CHROME,"/usr/bin/google-chrome","/opt/google/chrome/chrome","/usr/bin/chromium"].find(f=>f&&fs.existsSync(f)&&spawnSync(f,["--version"],{stdio:"ignore",timeout:2000}).status===0);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function browser(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"opensha-web-audio-"));const p=spawn(chrome,["--headless=new","--disable-gpu","--disable-dev-shm-usage","--no-sandbox","--mute-audio","--autoplay-policy=no-user-gesture-required","--remote-debugging-port=0","--user-data-dir="+tmp,"about:blank"],{stdio:"ignore"});
 let ws=null,dead=false;p.on("exit",()=>dead=true);
 try{
  let port=null;for(let i=0;i<200&&!dead;i++){try{port=Number(fs.readFileSync(path.join(tmp,"DevToolsActivePort"),"utf8").split("\n")[0]);if(port)break;}catch{}await wait(50);}
  assert.ok(port,"headless browser DevTools unavailable");
  const list=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),page=list.find(x=>x.type==="page");assert.ok(page?.webSocketDebuggerUrl);
  ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  let next=0;const pending=new Map();
  ws.addEventListener("message",e=>{const m=JSON.parse(e.data);const r=pending.get(m.id);if(!r)return;pending.delete(m.id);if(m.error)r.reject(Error("CDP command failed"));else r.resolve(m.result);});
  const request=(method,params)=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await request("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error("actual browser script failed: "+(r.exceptionDetails.exception?.description??r.exceptionDetails.text));return r.result.value;};
  const web=fs.readFileSync(require.resolve("./noname-web-audio-adapter.cjs"),"utf8");
  await evaluate(web+"\n globalThis.ctx=new AudioContext(); globalThis.adapter=createWebAudioAdapter(ctx); globalThis.prepared=new Map(); globalThis.handles=new Map(); globalThis.graphPlays=0; true;");
  let i=0,prepareCount=0;
  const adapter={get prepares(){return prepareCount},async prepare(bytes){
    prepareCount++;const id=++i;
    const metrics=await evaluate(`(async()=>{const b=Uint8Array.from(atob(${JSON.stringify(bytes.toString("base64"))}),c=>c.charCodeAt(0));const p=await adapter.prepare(b);prepared.set(${id},p);return p.metrics;})()`);
    return {metrics,observationKind:"web-audio-graph",play(){
      const ready=evaluate(`(()=>{const h=prepared.get(${id}).play();handles.set(${id},h);graphPlays++;return true})()`);
      return {started:ready.then(()=>evaluate(`handles.get(${id}).started`)),ended:ready.then(()=>evaluate(`handles.get(${id}).ended`)),stop:()=>{ready.then(()=>evaluate(`(()=>{handles.get(${id})?.stop();return true})()`)).catch(()=>{});}};
    },dispose(){evaluate(`(()=>{prepared.get(${id})?.dispose();prepared.delete(${id});return true})()`).catch(()=>{});}};
  }};
  return {adapter,evaluate,async close(){try{await evaluate("ctx.close().then(()=>true)");}catch{}try{ws.close();}catch{}p.kill();for(let i=0;i<40&&!dead;i++)await wait(50);fs.rmSync(tmp,{recursive:true,force:true});}};
 }catch(e){try{ws?.close();}catch{}p.kill();for(let i=0;i<40&&!dead;i++)await wait(50);fs.rmSync(tmp,{recursive:true,force:true});throw e;}
}
test("actual Chromium decode and WebAudio graph start/end/stop, restore and missing silence", {timeout:30000}, async t=>{
 if(!chrome){if(process.env.REQUIRE_CHROME==="1")throw Error("Chromium required");return t.skip("No browser installed; actual graph not checked");}
 const f=setup(),b=await browser();try{
  const options={index:f.index,root:f.root,rootId:"fixture-root",entries:[f.entry],grants:[f.grant],adapter:b.adapter};
  const c=createLocalVoiceController(createLocalVoiceAdmission(options));c.reset("fixture-match",0);
  const first=await c.start(event(1));assert.equal(first.status,"started");assert.equal(first.receipt.actualPlayback,true);assert.equal(first.receipt.graphStartObserved,true);assert.equal(first.receipt.physicalSpeakerVerified,false);assert.equal(first.receipt.syntheticFixture,true);
  assert.ok(first.receipt.metrics.rms>.003);assert.equal(first.receipt.metrics.clippedFraction,0);assert.equal(first.receipt.sourcePcm16ClippedFraction,0);
  const end=await first.ended;assert.equal(end.status,"ended");assert.equal(end.endObserved,true);assert.ok(end.graphElapsed>.3);
  const again=await c.start(event(2));assert.equal(again.status,"started");assert.equal(c.cancel(2),true);const stopped=await again.ended;assert.equal(stopped.status,"cancelled-or-not-complete");assert.equal(stopped.endObserved,false);assert.equal(stopped.actualPlayback,true);
  const cur=c.cursor();c.reset(cur.matchId,cur.throughSequence);assert.equal((await c.start(event(2))).status,"stale-or-duplicate-event");
  assert.equal((await c.start(event(3,{visibility:"private"}))).status,"not-public-committed-event");
  const absent=createLocalVoiceController(createLocalVoiceAdmission({...options,entries:[{...f.entry,localFile:"no-such.wav"}]}));absent.reset("fixture-match",2);
  assert.equal((await absent.start(event(3))).status,"local-file-missing");
  const silent=noiseWav({silent:true});fs.writeFileSync(path.join(f.root,"silent.wav"),silent);const e={...f.entry,localFile:"silent.wav",recordingSha256:digest(silent)};
  const mute=createLocalVoiceController(createLocalVoiceAdmission({...options,entries:[e],grants:[{...f.grant,...e}]}));mute.reset("fixture-match",3);
  assert.equal((await mute.start(event(4))).status,"silent-or-too-quiet");
  const clipped=noiseWav({clipped:true});fs.writeFileSync(path.join(f.root,"clipped.wav"),clipped);const k={...f.entry,localFile:"clipped.wav",recordingSha256:digest(clipped)};
  const bad=createLocalVoiceController(createLocalVoiceAdmission({...options,entries:[k],grants:[{...f.grant,...k}]}));bad.reset("fixture-match",4);
  assert.equal((await bad.start(event(5))).status,"clipping-or-level-rejected");
  assert.equal(await b.evaluate("graphPlays"),2);assert.equal(b.adapter.prepares,3);
  const encoded=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-i","pipe:0","-f","mp3","-codec:a","libmp3lame","-b:a","64k","pipe:1"],{input:noiseWav(),maxBuffer:1024*1024,timeout:10000});
  let mp3Actual=false;
  if(encoded.status===0&&encoded.stdout?.length){const mp3=encoded.stdout;fs.writeFileSync(path.join(f.root,"fixture.mp3"),mp3);const m={...f.entry,format:"mp3",localFile:"fixture.mp3",recordingSha256:digest(mp3)};const player=createLocalVoiceController(createLocalVoiceAdmission({...options,entries:[m],grants:[{...f.grant,...m}]}));player.reset("fixture-match",5);const played=await player.start(event(6));assert.equal(played.status,"started");assert.equal(played.receipt.format,"mp3");assert.equal(played.receipt.sourcePcm16ClippedFraction,null);assert.equal(played.receipt.actualPlayback,true);const done=await played.ended;assert.equal(done.status,"ended");mp3Actual=true;assert.equal(await b.evaluate("graphPlays"),3);}
  else if(process.env.REQUIRE_FFMPEG==="1")throw Error("Synthetic MP3 encoder unavailable: "+(encoded.error?.code??encoded.status??"unknown"));
  console.log(JSON.stringify({actualGraphStarts:mp3Actual?3:2,actualGraphNaturalEnds:mp3Actual?2:1,actualGraphCancels:1,skippedMissing:1,silentRejected:1,sourcePcmClippingRejected:1,metrics:first.receipt.metrics,fullElapsed:end.graphElapsed,cancelElapsed:stopped.graphElapsed,syntheticMp3Graph:mp3Actual,syntheticFixture:true,realHeroAudio:false,physicalSpeakerVerified:false}));
 }finally{await b.close();f.cleanup();}
});
