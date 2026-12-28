// Speech-only local admission. Does not grant recording rights or contact a network.
const {createHash}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path"),{createVoiceRouteIndex}=require("./noname-voice-routing.cjs");
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==="string"&&x.length>0&&x.length<=160&&/^[\p{L}\p{N}_.:-]+$/u.test(x);
const pos=x=>Number.isSafeInteger(x)&&x>0;
const fail=status=>({status,actualPlayback:false,formalAcceptance:false});
const fields=["sourceCommit","characterPack","characterId","kind","skillId","branchId"];
const identity=x=>JSON.stringify(fields.map(k=>x?.[k]??null));
const hash=b=>createHash("sha256").update(b).digest("hex");
const publicEvent=e=>e?.visibility==="public"&&e.committed===true&&e.cancelled!==true&&id(e.matchId)&&pos(e.sequence)&&id(e.branchId)&&["skill","die"].includes(e.kind);
const grantFields=[...fields,"takeId","candidatePath","assetBlobSha","recordingSha256","format","authorizationId","syntheticFixture"];
const exact=(a,b,keys)=>keys.every(k=>(a[k]??null)===(b[k]??null));
const sameRoot=(g,rootId)=>g.rootId===rootId&&g.purpose==="local-skill-die-playback"&&g.userAttested===true&&g.localPlayback===true;
function formatHeader(b,format){
 if(format==="wav")return b.length>=44&&b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WAVE";
 if(format==="mp3")return b.length>=10&&(b.toString("ascii",0,3)==="ID3"||b[0]===255&&(b[1]&224)===224);
 return false;
}
function secureRead(root,relative,maxBytes,io=fs){
 if(typeof relative!=="string"||relative.length>512||/[\x00-\x1f]/u.test(relative)||relative.includes(String.fromCharCode(92))||relative.split("/").some(p=>!p||p==="."||p==="..")||path.isAbsolute(relative)||/^[a-z]+:/i.test(relative))return fail("invalid-local-name");
 let fd;
 try{
   const rootStat=io.lstatSync(root);if(!rootStat.isDirectory()||rootStat.isSymbolicLink())return fail("invalid-local-root");
   const canonical=io.realpathSync(root),parts=relative.split("/");let file=canonical;
   for(let i=0;i<parts.length;i++){file=path.join(file,parts[i]);const st=io.lstatSync(file);if(st.isSymbolicLink())return fail("local-link-rejected");if(i<parts.length-1&&!st.isDirectory())return fail("invalid-local-name");if(i===parts.length-1&&!st.isFile())return fail("local-not-file");}
   if(!io.realpathSync(file).startsWith(canonical+path.sep))return fail("outside-local-root");
   fd=io.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));
   const st=io.fstatSync(fd);if(!st.isFile()||st.size<=0||st.size>maxBytes)return fail("local-size-limit");
   // Bounded read from already opened descriptor; no pathname re-open.
   const b=Buffer.alloc(st.size);let n=0;while(n<b.length){const k=io.readSync(fd,b,n,b.length-n,n);if(!k)break;n+=k;}
   const extra=Buffer.alloc(1);if(n!==b.length||io.readSync(fd,extra,0,1,n)!==0)return fail("local-size-changed");
   return {status:"read",bytes:b};
 }catch(e){return fail(e?.code==="ENOENT"?"local-file-missing":"local-read-rejected");}finally{if(fd!==undefined)io.closeSync(fd);}
}
// Browser decode may resample PCM before exposing channel data. In particular
// short source clipping can disappear after resampling; check plain PCM16 WAV
// source samples separately, while all formats still undergo decoded metrics.
function pcm16ClippedFraction(bytes){
 if(!formatHeader(bytes,"wav"))return null;
 const end=bytes.readUInt32LE(4)+8;if(end>bytes.length||end<44)return null;
 let fmt=null,data=null;
 for(let offset=12;offset+8<=end;){
  const kind=bytes.toString("ascii",offset,offset+4),size=bytes.readUInt32LE(offset+4),start=offset+8;
  if(start+size>end)return null;
  if(kind==="fmt "&&size>=16&&fmt===null)fmt={format:bytes.readUInt16LE(start),channels:bytes.readUInt16LE(start+2),align:bytes.readUInt16LE(start+12),bits:bytes.readUInt16LE(start+14)};
  if(kind==="data"&&data===null)data={start,size};
  offset=start+size+(size%2);
 }
 if(!fmt||!data||fmt.format!==1||fmt.bits!==16||![1,2].includes(fmt.channels)||fmt.align!==fmt.channels*2||!data.size||data.size%fmt.align!==0)return null;
 let total=0,clipped=0;for(let i=data.start;i<data.start+data.size;i+=2){total++;clipped+=Number(Math.abs(bytes.readInt16LE(i))>=32735);}
 return clipped/total;
}
function quality(m){
 if(!m||![m.duration,m.sampleRate,m.channels,m.frames,m.rms,m.peak,m.clippedFraction].every(Number.isFinite))return "decode-metrics-invalid";
 if(m.duration<0.08||m.duration>12||m.sampleRate<8000||m.sampleRate>96000||![1,2].includes(m.channels)||!Number.isSafeInteger(m.frames)||m.frames<=0)return "decode-shape-rejected";
 if(Math.abs(m.frames/m.sampleRate-m.duration)>0.02)return "decode-duration-mismatch";
 if(m.rms<0.003||m.peak<0.01)return "silent-or-too-quiet";
 if(m.peak>1.001||m.clippedFraction<0||m.clippedFraction>0.01||m.rms>m.peak+0.001)return "clipping-or-level-rejected";
 return "decoded-signal-pass";
}
function createLocalVoiceAdmission({index,root,rootId,entries,grants,adapter,maxBytes=4*1024*1024,io=fs}){
 if(!id(rootId)||typeof root!=="string"||!Array.isArray(entries)||!Array.isArray(grants)||typeof adapter?.prepare!=="function"||!Number.isSafeInteger(maxBytes)||maxBytes<=0||maxBytes>16*1024*1024)throw Error("Invalid local admission configuration");
 const catalog=createVoiceRouteIndex(index);
 async function admit(event){
  if(!publicEvent(event))return fail("not-public-committed-event");
  const route=catalog.lookup(event);if(route.status!=="candidate-metadata")return fail("route-"+route.status);
  const chosen=entries.filter(x=>x&&identity(x)===identity(event)&&(event.takeId===undefined||x.takeId===event.takeId));
  if(!chosen.length)return fail("local-manifest-missing");
  if(chosen.some(x=>!id(x.takeId)||!id(x.authorizationId)||!sha(x.recordingSha256)||!["wav","mp3"].includes(x.format))||new Set(chosen.map(x=>x.takeId)).size!==chosen.length)return fail("invalid-or-duplicate-local-manifest");
  const candidates=chosen.slice().sort((a,b)=>a.takeId.localeCompare(b.takeId));
  const entry=candidates[(event.sequence-1)%candidates.length];
  if(!route.candidates.some(c=>c.path===entry.candidatePath&&c.assetBlobSha===entry.assetBlobSha))return fail("upstream-candidate-mismatch");
  // Separate caller-supplied, exact user authority before any filesystem access.
  const grant=grants.filter(g=>g&&sameRoot(g,rootId)&&exact(g,entry,grantFields));
  if(grant.length!==1)return fail("local-authorization-missing-or-ambiguous");
  const raw=secureRead(root,entry.localFile,maxBytes,io);if(raw.status!=="read")return raw;
  if(hash(raw.bytes)!==entry.recordingSha256)return fail("local-recording-digest-mismatch");
  if(!formatHeader(raw.bytes,entry.format))return fail("local-format-mismatch");
  const sourcePcm16ClippedFraction=entry.format==="wav"?pcm16ClippedFraction(raw.bytes):null;
  if(sourcePcm16ClippedFraction!==null&&sourcePcm16ClippedFraction>0.01)return fail("clipping-or-level-rejected");
  let prepared;
  try{prepared=await adapter.prepare(raw.bytes,{format:entry.format});}catch{return fail("local-decode-failed");}
  const verdict=quality(prepared?.metrics);
  if(verdict!=="decoded-signal-pass"){try{prepared?.dispose?.();}catch{}return fail(verdict);}
  // Internal prepared playback handle never exposes path or bytes in receipts.
  return {status:"admitted",prepared,receipt:{sourceCommit:event.sourceCommit,characterPack:event.characterPack,characterId:event.characterId,kind:event.kind,skillId:event.skillId??null,branchId:event.branchId,takeId:entry.takeId,recordingSha256:entry.recordingSha256,format:entry.format,authorizationId:entry.authorizationId,syntheticFixture:entry.syntheticFixture===true,localPlaybackAuthorized:true,redistributionAuthorized:false,metrics:Object.fromEntries(["duration","sampleRate","channels","frames","rms","peak","clippedFraction"].map(k=>[k,prepared.metrics[k]])),sourcePcm16ClippedFraction,quality:"decoded-signal-pass",actualPlayback:false,formalAcceptance:false}};
 }
 return {admit};
}
function createLocalVoiceController(admission){
 let matchId=null,through=0,epoch=0;const pending=new Map();
 function cancelHandle(x){x.cancelled=true;try{x.handle?.stop();}catch{}}
 function reset(idValue,seq=0){if(!id(idValue)||!Number.isSafeInteger(seq)||seq<0)throw Error("Invalid local voice cursor");for(const x of pending.values())cancelHandle(x);pending.clear();matchId=idValue;through=seq;epoch++;}
 function cancel(sequence){const x=pending.get(sequence);if(!x)return false;cancelHandle(x);return true;}
 async function start(event){
  if(!publicEvent(event))return fail("not-public-committed-event");
  if(event.matchId!==matchId||!pos(event.sequence)||event.sequence<=through)return fail("stale-or-duplicate-event");
  through=event.sequence;const x={epoch,cancelled:false,handle:null};pending.set(event.sequence,x);
  try{
   const a=await admission.admit(event);
   if(x.cancelled||x.epoch!==epoch){try{a.prepared?.dispose?.();}catch{}return fail("cancelled-before-playback");}
   if(a.status!=="admitted")return a;
   let h;try{h=a.prepared.play();}catch{return fail("playback-start-failed");}
   x.handle=h;if(x.cancelled)h.stop();
   // actual graph observations from the adapter, not a self-reported cue.
   const started=await h.started;
   if(!started||started.status!=="started"||x.cancelled||x.epoch!==epoch){try{h.stop();a.prepared.dispose?.();}catch{}x.handle=null;return fail("playback-start-not-observed");}
   const graphObserved=a.prepared.observationKind==="web-audio-graph"&&Number.isFinite(started.graphElapsed)&&started.graphElapsed>0;
   const ended=Promise.resolve(h.ended).then(result=>({status:result?.status==="ended"&&!x.cancelled?"ended":"cancelled-or-not-complete",startObserved:graphObserved,endObserved:graphObserved&&result?.status==="ended",actualPlayback:graphObserved,formalAcceptance:false,...(Number.isFinite(result?.graphElapsed)?{graphElapsed:result.graphElapsed}:{})})).catch(()=>fail("playback-completion-not-observed")).finally(()=>{if(pending.get(event.sequence)===x)pending.delete(event.sequence);try{a.prepared.dispose?.();}catch{}});
   return {status:"started",receipt:{...a.receipt,actualPlayback:graphObserved,graphStartObserved:graphObserved,physicalSpeakerVerified:false,formalAcceptance:false},ended};
  }catch{return fail("local-admission-failed");}finally{if(!x.handle&&pending.get(event.sequence)===x)pending.delete(event.sequence);}
 }
 return {reset,cancel,start,cursor:()=>({matchId,throughSequence:through})};
}
module.exports={createLocalVoiceAdmission,createLocalVoiceController,quality};
