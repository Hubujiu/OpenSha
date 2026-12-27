// Independent presentation acceptance driver; never modifies the game state.
const hash=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const commit=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x);
const text=x=>typeof x==="string"&&x.trim().length>0;
const addressKey=a=>JSON.stringify([a?.versionKey,a?.kind,a?.sourceId,a?.skillId??"",a?.branchId]);
const asBytes=b=>b instanceof Uint8Array?b:new Uint8Array(b);
const fail=(ok,message)=>{if(!ok)throw Error(message);};
export async function sha256(b){
  const bytes=asBytes(b);
  return [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
// WAV format/duration structure, not speech intelligibility or permission.
export function pcmDuration(bytes){
  const b=asBytes(bytes),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const at=(i,n)=>String.fromCharCode(...b.slice(i,i+n));
  if(b.length<44||at(0,4)!=="RIFF"||at(8,4)!=="WAVE"||v.getUint32(4,true)!==b.length-8)return null;
  let i=12,rate=0,channels=0,bits=0,pcm=false,data=null;
  while(i+8<=b.length){
    const n=v.getUint32(i+4,true),start=i+8,type=at(i,4);
    if(start+n>b.length)return null;
    if(type==="fmt "&&n>=16){pcm=v.getUint16(start,true)===1;channels=v.getUint16(start+2,true);rate=v.getUint32(start+4,true);bits=v.getUint16(start+14,true);}
    if(type==="data"){if(data)return null;data=b.subarray(start,start+n);}
    i=start+n+(n%2);
  }
  if(!pcm||channels!==1||bits!==16||rate<8000||rate>96000||!data||data.length%2||i!==b.length)return null;
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);let peak=0;
  for(let j=0;j<data.length;j+=2)peak=Math.max(peak,Math.abs(view.getInt16(j,true)));
  const ms=data.length*500/rate;
  return peak>0&&peak<32768&&ms>=100&&ms<=30000?ms:null;
}
function checkMode(v,mode){
  return mode==="identity"?v?.scenario?.id?.startsWith("identity-pilot-")===true:
    v?.scenario?.contest==="pairs"&&Boolean(v?.scenario?.ranked)&&v?.contest?.key==="pairs";
}
function isPublicAsset(a){
  return /^msgs-[1-9][0-9]*-[a-z0-9][a-z0-9-]*$/.test(a?.versionKey??"")&&text(a?.sourceId)&&text(a?.branchId)&&
    (a?.kind==="skill"?text(a.skillId):["intro","death","win","loss","draw"].includes(a?.kind)&&!a.skillId);
}
export async function voiceDriver({candidate,assets,host,binding,captureKind}){
  fail(commit(binding?.candidateCommit)&&hash(binding?.queueSha256)&&["identity","ranked"].includes(binding.mode),"unpinned candidate/target mode");
  fail(["fixture","actual-committed-perspective"].includes(captureKind),"unknown event capture provenance");
  fail(candidate&&typeof candidate.heroVoiceQueue==="function"&&typeof candidate.pilotSpeech==="function"&&typeof candidate.publicVoiceEvents==="function","candidate queue unavailable");
  fail(host&&["fixture","web-media","nsh-instrumented"].includes(host.kind)&&typeof host.prepare==="function"&&typeof host.showSubtitle==="function"&&typeof host.readSubtitle==="function"&&typeof host.clearSubtitle==="function"&&typeof host.now==="function","host API missing");
  fail(Array.isArray(assets)&&assets.length>0,"no approved assets");
  const map=new Map(),takeKeys=new Set(),sourceAssets=[];
  for(const a of assets){
    fail(a.approved===true&&isPublicAsset(a.address)&&text(a.audio)&&text(a.subtitle)&&Number.isSafeInteger(a.take)&&a.take>0&&hash(a.sha256),"invalid approved fixture or authorized asset");
    fail(["fixture","approved-recording"].includes(a.kind),"unknown asset kind");
    fail(captureKind==="fixture"||a.kind==="approved-recording","fixture cannot be used in actual capture");
    fail(a.kind!=="approved-recording"||hash(a.permissionSha256),"missing independently pinned playback permission");
    fail(!map.has(a.audio),"ambiguous audio path");
    const takeKey=addressKey(a.address)+":"+a.take;
    fail(!takeKeys.has(takeKey),"duplicate address take");takeKeys.add(takeKey);
    const bytes=asBytes(a.bytes).slice(),durationMs=pcmDuration(bytes);
    fail(durationMs!==null&&await sha256(bytes)===a.sha256,"audio bytes mismatch/invalid PCM");
    map.set(a.audio,{...a,bytes,durationMs});sourceAssets.push({address:a.address,take:a.take,audio:a.audio,subtitle:a.subtitle,approved:true});
  }
  const queue=candidate.heroVoiceQueue(sourceAssets),filter=candidate.pilotSpeech(),rows=[],observations=[];
  const inventory=new Map();for(const asset of sourceAssets){const k=addressKey(asset.address),prev=inventory.get(k);if(!prev||asset.take<prev.take)inventory.set(k,{address:asset.address,take:asset.take,audioSha256:map.get(asset.audio).sha256});}
  // The candidate's own approved catalog is deliberately separate from this
  // injected audit catalog. A successful isolated host is NOT App integration.
  const integrated=Array.isArray(candidate.approvedPilotVoices)&&sourceAssets.every(a=>
    candidate.approvedPilotVoices.some(b=>b.approved===true&&addressKey(a.address)===addressKey(b.address)&&a.take===b.take&&a.audio===b.audio&&a.subtitle===b.subtitle));
  let matchId="",watermark=0,muted=false,run=null,waiters=[],labels=new Map();
  const evidenceKind=captureKind==="fixture"||host.kind==="fixture"||assets.some(a=>a.kind==="fixture")?"fixture":"isolated-host-callback";
  const now=()=>host.now();
  const idle=()=>{if(!run){const t=queue.take();if(t){begin(t);return;}const ws=waiters;waiters=[];for(const w of ws)w();}};
  function dispose(handle){if(!handle)return true;let ok=true;try{handle.stop();}catch{ok=false;}try{handle.dispose?.();}catch{ok=false;}return ok;}
  function clear(){try{host.clearSubtitle();return host.readSubtitle()==="";}catch{return false;}}
  function write(r,status,reason){
    rows.push({candidateCommit:binding.candidateCommit,queueSha256:binding.queueSha256,mode:binding.mode,evidenceKind,hostKind:host.kind,
      captureKind,productionCatalogMatches:integrated,applicationIntegrated:false,actualDevicePlaybackConfirmed:false,eventId:r.ticket.matchId+"/"+r.ticket.seq,caseId:r.caseId,
      address:r.asset.address,versionKey:r.asset.address.versionKey,seq:r.ticket.seq,take:r.asset.take,audioSha256:r.asset.sha256,
      expectedDurationMs:r.asset.durationMs,publicEvent:true,started:r.startedAt!==null,ended:r.endedAt!==null,
      startedAt:r.startedAt,endedAt:r.endedAt,durationMs:r.durationMs,elapsedMs:r.elapsedMs,displayedSubtitle:r.displayedSubtitle,status,reason});
  }
  function finish(r,status,reason){
    if(run!==r||!queue.isCurrent(r.ticket))return;
    run=null;labels.delete(r.ticket.seq);queue.finish(r.ticket);
    const captionCleared=clear(),stopped=dispose(r.handle);if(!captionCleared||!stopped){status="failed";reason=!captionCleared?"subtitle-clear-failed":"host-stop-failed";}
    write(r,status,reason);idle();
  }
  function begin(ticket){
    const asset=map.get(ticket.clip.audio);
    if(!asset||asset.subtitle!==ticket.clip.subtitle||asset.take!==ticket.clip.take){
      queue.finish(ticket);labels.delete(ticket.seq);observations.push({caseId:null,seq:ticket.seq,error:"unexpected candidate clip"});idle();return;
    }
    const r={ticket,asset,caseId:labels.get(ticket.seq)??null,handle:null,startedAt:null,endedAt:null,durationMs:null,elapsedMs:null,displayedSubtitle:null};
    run=r;
    const current=()=>run===r&&queue.isCurrent(ticket);
    const started=()=>{
      if(!current())return;
      if(r.startedAt!==null){finish(r,"failed","duplicate-start");return;}
      r.startedAt=now();try{host.showSubtitle(ticket.clip.subtitle);r.displayedSubtitle=host.readSubtitle();}
      catch{finish(r,"failed","subtitle-readback-error");return;}
      if(r.displayedSubtitle!==asset.subtitle)finish(r,"failed","subtitle-readback-mismatch");
    };
    const ended=info=>{
      if(!current())return;
      if(r.startedAt===null){finish(r,"failed","end-without-playing");return;}
      r.endedAt=now();r.elapsedMs=r.endedAt-r.startedAt;r.durationMs=Number.isFinite(info?.mediaMs)?info.mediaMs:r.elapsedMs;
      let caption;try{caption=host.readSubtitle();}catch{finish(r,"failed","subtitle-readback-error");return;}
      if(r.elapsedMs<Math.max(0,asset.durationMs*.6-100)||r.durationMs<=0||Math.abs(r.durationMs-asset.durationMs)>Math.max(150,asset.durationMs*.15)||
        caption!==asset.subtitle){finish(r,"failed","duration-or-subtitle-mismatch");return;}
      finish(r,"callback-complete",null);
    };
    const error=()=>{if(current())finish(r,"failed","host-error");};
    void Promise.resolve().then(()=>host.prepare(asset,{started,ended,error})).then(handle=>{
      if(!current()){if(!dispose(handle))observations.push({caseId:r.caseId,error:"late-host-dispose-failed"});return;}
      r.handle=handle;return Promise.resolve(handle.play()).catch(error);
    }).catch(error);
  }
  function interrupt(reason){
    const old=run;run=null;
    if(old){labels.delete(old.ticket.seq);const cleared=clear(),stopped=dispose(old.handle);write(old,cleared&&stopped?"interrupted":"failed",cleared&&stopped?reason:"interrupt-cleanup-failed");}
    else if(!clear())observations.push({caseId:null,error:"subtitle-clear-failed"});
  }
  function reset(id,afterSeq=0){
    fail(text(id)&&Number.isSafeInteger(afterSeq)&&afterSeq>=0,"invalid match/reset watermark");
    interrupt("reset");matchId=id;watermark=afterSeq;labels.clear();filter.reset(id,afterSeq);queue.reset(id,afterSeq);queue.setMuted(muted);idle();
  }
  function restore(id,afterSeq){reset(id,afterSeq);}
  function exit(){interrupt("exit");queue.exit();filter.stop();matchId="";watermark=0;labels.clear();idle();}
  function mute(value){
    muted=!!value;queue.setMuted(muted);if(muted){interrupt("mute");labels.clear();}idle();
  }
  function observe(view,after=0,caseId=null){
    // Actual application must supply the committed Perspective, not draft/game
    // objects; diagnostic records store no private cards or hidden identities.
    if(!matchId||!checkMode(view,binding.mode)){observations.push({caseId,mode:binding.mode,accepted:[],reason:"mode-or-match-inactive"});return [];}
    const candidates=filter.observe(view,Math.max(after,watermark));
    const accepted=[],events=[];
    for(const e of candidates){
      if(!isPublicAsset(e.address)||e.seq<=watermark)continue;
      const found=view.events.find(x=>x.seq===e.seq);
      if(!found)continue;
      const projected=candidate.publicVoiceEvents(matchId,[found])[0];
      if(!projected?.committed||projected.visibility!=="public"||addressKey(projected.address)!==addressKey(e.address))continue;
      if(binding.mode==="ranked"&&view.scenario.ranked.versionKey!==e.address.versionKey)continue;
      accepted.push({seq:e.seq,address:e.address,candidateCatalogAvailable:e.available});
      labels.set(e.seq,caseId);events.push(projected);
    }
    for(const e of view.events??[])if(Number.isSafeInteger(e.seq))watermark=Math.max(watermark,e.seq);
    observations.push({caseId,mode:binding.mode,accepted});
    queue.observe(events);idle();return accepted;
  }
  function whenIdle(){return new Promise(resolve=>{waiters.push(resolve);idle();});}
  function report(){return {schema:"opensha-hero-audio-audit/1",...binding,evidenceKind,hostKind:host.kind,captureKind,
    productionCatalogMatches:integrated,applicationIntegrated:false,actualDevicePlaybackConfirmed:false,formalAcceptance:false,inventory:[...inventory.values()],rows:rows.slice(),observations:observations.slice()};}
  return {reset,restore,exit,mute,observe,whenIdle,report};
}
// Each scenario carries one independent assertion; not a representative hero.
const requiredControls=["wrong-identity","wrong-source","cancel","hidden","restore"];
function negativeStimulus(c,address){
  const kind=c.negativeFor?.control,steps=c.steps;
  if(!requiredControls.includes(kind)||c.expected.length)return false;
  const matching=(e,version=true,source=true)=>e?.type==="skill"&&(!version||e.origin?.versionKey===address.versionKey)&&
    e.origin?.skillId===address.skillId&&e.origin?.branchId===address.branchId&&(!source||e.origin?.sourceId===address.sourceId);
  const observations=steps.filter(s=>s.kind==="observe");
  // These are structural scenario checks; the real capture and the rejection
  // hashes still require an independent reviewer and candidate-bound logs.
  if(kind==="cancel")return hash(c.rejection?.before)&&c.rejection.before===c.rejection.after&&text(c.rejection.actionId)&&
    observations.length>0&&observations.every(s=>!(s.view?.events??[]).some(e=>matching(e)));
  if(kind==="hidden")return observations.some(s=>(s.view?.events??[]).some(e=>matching(e)&&s.view.players?.[e.actor]?.concealed===true));
  if(kind==="wrong-identity")return observations.some(s=>(s.view?.events??[]).some(e=>matching(e)&&text(s.view.players?.[e.actor]?.general?.versionKey)&&s.view.players[e.actor].general.versionKey!==address.versionKey));
  if(kind==="wrong-source")return observations.some(s=>(s.view?.events??[]).some(e=>matching(e,true,false)&&text(e.origin?.sourceId)&&e.origin.sourceId!==address.sourceId));
  if(kind==="restore")return steps.some((s,i)=>s.kind==="restore"&&steps.slice(i+1).some(o=>o.kind==="observe"&&(o.view?.events??[]).some(e=>matching(e)&&e.seq<=s.afterSeq)));
  return false;
}
export async function auditBatch({driver,cases,timeoutMs=15000}){
  const assertions=[];
  const timeout=p=>{let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("host timeout")),timeoutMs);})]).finally(()=>clearTimeout(timer));};
  for(const c of cases){
    fail(text(c.id)&&text(c.matchId)&&Number.isSafeInteger(c.afterSeq)&&c.afterSeq>=0&&Array.isArray(c.steps)&&Array.isArray(c.expected),"invalid independent case");
    const before=driver.report().rows.length;driver.mute(false);driver.reset(c.matchId,c.afterSeq);
    try{for(const step of c.steps){
      if(step.kind==="observe")driver.observe(step.view,step.after??0,c.id);
      else if(step.kind==="mute")driver.mute(step.value);
      else if(step.kind==="restore")driver.restore(step.matchId,step.afterSeq);
      else if(step.kind==="exit")driver.exit();
      else if(step.kind==="wait"){await timeout(driver.whenIdle());}
      else throw Error("unknown case step");
    }
    await timeout(driver.whenIdle());}
    catch(error){driver.exit();assertions.push({caseId:c.id,pass:false,reason:error.message});continue;}
    const actual=driver.report().rows.slice(before).map(r=>({address:r.address,status:r.status,seq:r.seq,audioSha256:r.audioSha256}));
    const compare=x=>JSON.stringify(x.map(r=>[addressKey(r.address),r.status,r.seq,r.audioSha256]));
    const negative=c.negativeFor??null,stimulus=negative?negativeStimulus(c,negative.address):true;
    assertions.push({caseId:c.id,pass:compare(actual)===compare(c.expected)&&stimulus,negative,stimulus,expected:c.expected,actual});
  }
  driver.exit();const report=driver.report();
  const coverage=report.inventory.map(a=>{const positive=report.rows.some(r=>addressKey(r.address)===addressKey(a.address)&&r.audioSha256===a.audioSha256&&r.take===a.take&&r.status==="callback-complete");
    const controls=requiredControls;
    const missingControls=controls.filter(control=>!assertions.some(r=>r.pass&&r.negative?.control===control&&addressKey(r.negative.address)===addressKey(a.address)));
    return {...a,positive,missingControls,complete:positive&&missingControls.length===0};});
  const caseAssertionsPassed=assertions.length>0&&assertions.every(a=>a.pass)&&!report.observations.some(o=>o.error);
  return {...report,assertions,coverage,caseAssertionsPassed,contractPassed:caseAssertionsPassed&&coverage.every(x=>x.complete)};
}
