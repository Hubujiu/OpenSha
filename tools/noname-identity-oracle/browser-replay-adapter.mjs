// SPDX-License-Identifier: GPL-3.0-only
// A synthetic, isolated browser recording boundary; not an application security layer.
import {installHostTimer} from './controlled-host-timer.mjs';
import {installHostMicrotask} from './controlled-host-microtask.mjs';
import {installHostRaf} from './controlled-host-raf.mjs';
const json=v=>JSON.stringify(v);
const clean=v=>JSON.parse(json(v));
const equal=(a,b)=>json(a)===json(b);
const strict=(v)=>{
 if(v===null||typeof v==="string"||typeof v==="boolean")return;
 if(typeof v==="number"){if(!Number.isFinite(v)||Object.is(v,-0))throw Error("unsupported number");return;}
 if(Array.isArray(v)){if(v.length!==Object.keys(v).length)throw Error("sparse array");for(const x of v)strict(x);return;}
 if(!v||Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null||Object.getOwnPropertySymbols(v).length)throw Error("non JSON value");
 for(const d of Object.values(Object.getOwnPropertyDescriptors(v))){if(!d.enumerable||!("value" in d))throw Error("non data value");strict(d.value);}
};
export async function sha256(text){
 const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
}
function callsite(){
 for(const l of (new Error().stack??"").split("\n").slice(1)){
  if(l.includes("browser-replay-adapter.mjs"))continue;
  const m=l.match(/https?:\/\/[^/]+(\/[^)\s?:]+)(?:\?[^):\s]+)?:(\d+):(\d+)/);
  if(m)return m[1]+":"+m[2]+":"+m[3];
 }
 return "unknown-source";
}
export async function installReplay(identity,expected=null,{preverified=false,shadowSeed=false,controlledTimers=false,allowIntervals=false,allowMicrotaskSite=null,allowRafSites=[],allowRafCancelSites=[],maxIntervalOccurrences=256,maxEntries=200000,maxBytes=64*1024*1024}={}){
 if(expected){
  if(!equal(expected.identity,identity))throw Error("match/source identity mismatch");
  if(!preverified&&expected.digest!==await sha256(json({identity:expected.identity,entries:expected.entries})))throw Error("tape digest mismatch");
 }
 const entries=[];let pos=0,active=true,fault=null,faultDetail=null,bytes=0; const utf8=new TextEncoder();
 let activeTimer=null,hostTimer=null,hostTransport=null,hostMicrotask=null,microtaskTransport=null,hostRaf=null,rafTransport=null;
 const rawStackObservations=[];let rawStackBytes=0;
 const observeStack=()=>{
  const e=globalThis.__oracleStackEvidence?.()??{raw:globalThis.__oracleSourceFrames?.()??[],source:[],native:[],harness:[],unknown:[]};
  const row={ordinal:pos,raw:e.raw,harness:e.harness};
  rawStackBytes+=utf8.encode(json(row)).length;
  if(rawStackObservations.length>=maxEntries||rawStackBytes>maxBytes)fail('raw stack evidence bound at '+pos);
  rawStackObservations.push(row);
  // Keep source/native frame order and exact unknown frame strings. Only
  // test wrapper locations are excluded from the semantic record;
  // their full raw stacks are retained separately for diagnostic comparison.
  return {sourceFrames:e.source,nativeFrames:e.native,unknownFrames:e.unknown};
 };
 const observed=()=>({...observeStack(),ambient:globalThis.__oracleAmbient?.()??null,timer:activeTimer,announced:globalThis.__nativeSwitches?.length??0});
 const summarizeEntry=e=>e?{ordinal:e.ordinal,kind:e.kind,api:e.value?.api??null,token:e.value?.token??null,source:typeof e.value?.source==='string'?e.value.source:e.value?.source?.site??null}:null;
 const fail=(message,actual=null)=>{if(!fault){fault=message;faultDetail={ordinal:pos,expected:summarizeEntry(expected?.entries[pos]),actual:summarizeEntry(actual),controlled:actual&&typeof actual==='object'?{expectedToken:typeof actual.expected==='number'?actual.expected:actual.expected?.token??null,pendingTokens:Array.isArray(actual.pending)?actual.pending.map(p=>({token:p.token,handle:p.handle})):null}:null};}throw Error(fault);};
 const mark=(kind,value)=>{
  if(!active)return value;
  if(fault)throw Error(fault);
  strict(value);const e=clean({ordinal:pos,kind,value});
  if(kind==='host-raf-schedule'&&!allowRafSites.includes(value.source?.site))fail('unknown RAF source site '+(value.source?.site??'unknown-source'),e);
  if(kind==='host-raf-cancel'&&!allowRafCancelSites.includes(value.source?.site))fail('unknown RAF cancellation source site '+(value.source?.site??'unknown-source'),e);
  if(expected&&!equal(e,expected.entries[pos]))fail("replay mismatch at "+pos+" "+kind+" expectedKind="+(expected.entries[pos]?.kind??"end"),e);
  bytes+=utf8.encode(json(e)).length;if(pos>=maxEntries||bytes>maxBytes)fail('tape bound at '+pos);entries.push(e);pos++;hostTimer?.maybePump();hostRaf?.maybePump();return value;
 };
 function read(kind,provider,ok){
  if(!active)return provider();
  if(fault)throw Error(fault);
  const source=callsite(),next=expected?.entries[pos];
  if(expected&&(next?.kind!==kind||next.value.source!==source))fail("source call order mismatch at "+pos+" "+kind+" expectedKind="+(next?.kind??"end")+" source="+source);
  const value=expected?next.value.value:provider();
  if(expected&&shadowSeed&&kind==='Math.random'&&!Object.is(provider(),value))fail('seed provider mismatch at '+pos);
  if(!ok(value))fail("invalid "+kind);
  mark(kind,{source,value,...observed()});return value;
 }
 const origRandom=Math.random,nativeDate=Date,dateNow=nativeDate.now.bind(nativeDate),perfNow=performance.now.bind(performance);
 const swaps=[];
 function patch(obj,key,value){
  const d=Object.getOwnPropertyDescriptor(obj,key);Object.defineProperty(obj,key,{value,writable:true,configurable:true});
  swaps.push(()=>d?Object.defineProperty(obj,key,d):delete obj[key]);
 }
 const random=()=>read("Math.random",()=>origRandom(),x=>typeof x==="number"&&x>=0&&x<1);
 const now=kind=>read(kind,dateNow,x=>Number.isSafeInteger(x)&&Math.abs(x)<=8640000000000000);
 patch(Math,"random",random);
 const DateProxy=new Proxy(nativeDate,{
  construct(target,args,newTarget){return Reflect.construct(target,args.length?args:[now("Date.constructor")],newTarget);},
  apply(){return new nativeDate(now("Date.call")).toString();},
  get(target,key,receiver){return key==="now"?()=>now("Date.now"):Reflect.get(target,key,receiver);}
 });
 patch(globalThis,"Date",DateProxy);
 patch(performance,"now",()=>read("performance.now",perfNow,x=>typeof x==="number"&&Number.isFinite(x)&&x>=0));
 for(const key of ["getRandomValues","randomUUID"]){
  if(typeof crypto[key]==="function")patch(crypto,key,()=>fail("unsupported crypto entropy "+key+" at "+callsite()));
 }
 // Preserve native scheduling; observe schedule/fire/cancel, not a virtual scheduler.
 // Timer handles are locally mapped to logical tokens; timestamps, when delivered, are recorded.
 let timerOrdinal=0;const timers=new Map();
 function wrapTimer(setKey,clearKey){
  if(typeof globalThis[setKey]!=="function")return;
  const nativeSet=globalThis[setKey].bind(globalThis),nativeClear=clearKey&&globalThis[clearKey]?.bind(globalThis);
  patch(globalThis,setKey,function(callback,...args){
   if(!active)return nativeSet(callback,...args);
   if(fault)throw Error(fault);
   if(typeof callback!=="function")fail("unsupported string timer");
   const token=++timerOrdinal,source=callsite();
   let delay=null;
   if(setKey==="setTimeout"||setKey==="setInterval"){
    const raw=args[0],kind=raw===null?'null':typeof raw;
    if(!['undefined','null','number','string','boolean'].includes(kind))fail('unsupported timer delay type '+kind+' at '+source);
    const number=Number(raw??0),numberKind=Number.isNaN(number)?'nan':number===Infinity?'positive-infinity':number===-Infinity?'negative-infinity':Object.is(number,-0)?'negative-zero':'finite';
    // Native browsers accept these primitive values and perform their own
    // WebIDL conversion. Preserve the actual argument classification in
    // the tape and pass original arguments through unchanged.
    delay={provided:args.length>0,kind,numberKind,value:numberKind==='finite'?number:null,raw:kind==='string'||kind==='boolean'?raw:null};
   }
   mark("schedule",{api:setKey,token,delay,source,...observed()});
   const handle=nativeSet(function(...values){
    const previous=activeTimer;activeTimer=token;
    try{if(active){
     mark("fire",{api:setKey,token,...observed()});
     if(setKey==="requestAnimationFrame")values=[read("animation-frame-time",()=>values[0],x=>typeof x==="number"&&Number.isFinite(x)&&x>=0)];
    }
    return callback.apply(this,values);}finally{activeTimer=previous}
   },...args);
   if(clearKey)timers.set(handle,token);return handle;
  });
  if(nativeClear)patch(globalThis,clearKey,function(handle){
   if(active)mark("cancel",{api:clearKey,token:timers.get(handle)??null,source:callsite(),...observed()});
   return nativeClear(handle);
  });
 }
 if(controlledTimers){
  const sourceFrames=()=>{
   const evidence=observeStack();
   const locations=evidence.sourceFrames.map(frame=>{const m=frame.match(/(\/[^()\s]+:\d+:\d+)(?:\)|$)/);return m?m[1]:'opaque:unknown:'+frame});
   return [...locations,...evidence.nativeFrames.map(f=>'opaque:native:'+f),...evidence.unknownFrames.map(f=>'opaque:unknown:'+f)];
  };
  const shared={replaying:!!expected,peek:()=>expected?.entries[pos],mark,fail,active:()=>active,fault:()=>fault,sourceFrames,captureContext:()=>({ambient:globalThis.__oracleAmbient?.()??null,announced:globalThis.__nativeSwitches?.length??0})};
  // Exact helper remains unmodified. Delegate queueMicrotask patch only to
  // the independently validated source-site-gated helper, preserving native FIFO.
  const timerPatch=(obj,key,value)=>{if(obj===globalThis&&(allowMicrotaskSite&&key==='queueMicrotask'||allowRafSites.length&&['requestAnimationFrame','cancelAnimationFrame'].includes(key)))return;return patch(obj,key,value)};
  hostTimer=installHostTimer({...shared,patch:timerPatch,allowIntervals,maxIntervalOccurrences});
  if(allowMicrotaskSite)hostMicrotask=installHostMicrotask({...shared,patch,allowSite:site=>site===allowMicrotaskSite});
  if(allowRafSites.length)hostRaf=installHostRaf({...shared,patch});
 }else{
  wrapTimer("setTimeout","clearTimeout");wrapTimer("setInterval","clearInterval");wrapTimer("requestAnimationFrame","cancelAnimationFrame");wrapTimer("queueMicrotask",null);
 }
 function restore(){if(active){active=false;for(const f of swaps.reverse())f();}}
 let sealed=null;
 async function receipt(boundary){
  const rawStackDigest=await sha256(json(rawStackObservations));
  return {identity,entries,rawStackDigest,rawStackBytes,rawStackCount:rawStackObservations.length,hostTransport,microtaskTransport,rafTransport,boundary,digest:await sha256(json({identity,entries})),bytes,scope:"full app observed boundary; strict replay gate independent",fullMatchAccepted:false};
 }
 function pendingAtBoundary(){
  const scheduleRows=entries.filter(e=>e.kind==='host-timer-schedule');
  const schedules=new Map(scheduleRows.map(e=>[e.value.token,e.value]));
  if(schedules.size!==scheduleRows.length)fail('duplicate host schedule token at terminal boundary');
  const timers=(hostTimer?.snapshot()??[]).map(p=>{
   const s=schedules.get(p.token);
   const fires=entries.filter(e=>e.kind==='host-timer-fire'&&e.value.token===p.token&&e.value.handle===p.handle&&e.value.api===p.api);
   if(fires.length!==p.occurrence||fires.some((e,i)=>e.value.occurrence!==i+1))fail('pending occurrence chain mismatch token '+p.token);
   if(!s||s.api!==p.api||s.handle!==p.handle||!equal(s.callback,p.callback)||s.callback.name!==p.callbackName||!equal(s.delay,p.delay)||!equal(s.args,p.args)||!equal(s.source,p.source))fail('pending source schedule identity mismatch token '+p.token);
   // The helper's actual pending pointer is associated with the original
   // exact schedule record. No callback is synthesized or executed here.
   return {...p,callback:s.callback};
  });
  const microScheduleRows=entries.filter(e=>e.kind==='host-microtask-schedule');const microSchedules=new Map(microScheduleRows.map(e=>[e.value.token,e.value]));if(microSchedules.size!==microScheduleRows.length)fail('duplicate microtask schedule token');
  const microtasks=(hostMicrotask?.snapshot()??[]).map(p=>{const s=microSchedules.get(p.token);if(!s||s.callback.name!==p.callbackName||!equal(s.source,p.source)||entries.some(e=>e.kind==='host-microtask-fire'&&e.value.token===p.token))fail('pending microtask source mismatch token '+p.token);return {...p,api:'queueMicrotask',callback:s.callback}});
  const rafRows=entries.filter(e=>e.kind==='host-raf-schedule');const rafSchedules=new Map(rafRows.map(e=>[e.value.token,e.value]));if(rafSchedules.size!==rafRows.length)fail('duplicate RAF schedule token');
  const frames=(hostRaf?.snapshot()??[]).map(p=>{const s=rafSchedules.get(p.token);if(!s||s.handle!==p.handle||s.source.site!==p.site||entries.some(e=>['host-raf-fire','host-raf-cancel'].includes(e.kind)&&e.value.token===p.token))fail('pending RAF source mismatch token '+p.token);return {...p,api:'requestAnimationFrame',source:s.source,callback:s.callback,callbackName:s.callback.name}});
  return {timers,microtasks,frames};
 }
 function stopTransport(){hostTimer?.stop?.();hostMicrotask?.stop?.();hostRaf?.dispose?.()}
 function sealNativeResult(result,perspective,sourceEvidence){
  if(sealed||!active||fault||typeof result!=='boolean'||!hostTimer||!sourceEvidence||typeof sourceEvidence!=='object')fail('invalid or repeated native result boundary');
  const pending=pendingAtBoundary();
  const boundary={kind:'native-onover',localResult:result,perspective,pending,applicationCleanup:false,fullRuntimeAccepted:false};
  // One authoritative same-callback marker; the original validated helper
  // rejects queued delivery and snapshots its actual pending registrations.
  // Other actual pending APIs and source state/history are bound inside the
  // same marker, not captured on a later polling turn.
  const captured=hostTimer.captureBoundary({kind:'native-onover',localResult:result,perspective,sourceEvidence,microtasks:pending.microtasks,frames:pending.frames,applicationCleanup:false,fullRuntimeAccepted:false});
  if(!equal(captured.pending,pending.timers))fail('host boundary pending pointer mismatch');
  hostTransport=hostTimer.finishBounded();
  if(expected&&pos!==expected.entries.length)fail('unconsumed tape entries at native-onover '+pos+'/'+expected.entries.length);
  // The complete private pending set was recorded. Stop only harness
  // transport after this source boundary; do not report a source clear.
  restore();stopTransport();
  sealed=receipt(boundary);
  return sealed;
 }
 async function finish(){
  if(sealed)return sealed;
  if(fault){restore();stopTransport();throw Error(fault);}
  if(hostMicrotask){try{microtaskTransport=hostMicrotask.finish()}catch(e){restore();stopTransport();throw e}}
  if(hostRaf){try{rafTransport=hostRaf.finish()}catch(e){restore();stopTransport();throw e}}
  if(hostTimer){try{hostTransport=hostTimer.finish()}catch(e){restore();stopTransport();throw e}}
  if(expected&&pos!==expected.entries.length){restore();stopTransport();throw Error("unconsumed tape entries "+pos+"/"+expected.entries.length);}
  restore();
  return receipt({kind:'empty-pending-finish',applicationCleanup:false,fullRuntimeAccepted:false});
 }
 return {mark,finish,sealNativeResult,restore,firstFault:()=>fault,diagnostic:()=>({count:pos,bytes,rawStackCount:rawStackObservations.length,rawStackBytes,controlledTimers,microtaskPending:hostMicrotask?.snapshot?.()??null,rafPending:hostRaf?.snapshot?.()??null,hostPending:hostTimer?.snapshot?.().map(p=>({token:p.token,handle:p.handle,delay:p.delay,source:p.source?.site??null,callbackName:p.callbackName}))??null,hostTransport,microtaskTransport,rafTransport,sealed:!!sealed,fault:!!fault,ordinal:fault?faultDetail?.ordinal:null,faultDetail,nonFiniteDelays:entries.filter(e=>e.kind==='schedule'&&e.value?.delay&&e.value.delay.numberKind!=='finite'||e.kind==='host-timer-schedule'&&['NaN','Infinity','-Infinity','-0'].includes(e.value?.delay?.value)).slice(0,30).map(e=>({ordinal:e.ordinal,source:typeof e.value.source==='string'?e.value.source:e.value.source?.site,numberKind:e.value.delay.numberKind??e.value.delay.value,kind:e.value.delay.kind??e.value.delay.type})),unknownStackEntryCount:entries.filter(e=>e.value?.unknownFrames?.length||e.value?.source?.frames?.some(f=>f.startsWith('opaque:unknown:'))).length,lastEntries:entries.slice(-8).map(e=>({ordinal:e.ordinal,kind:e.kind,source:e.value?.source??null}))})};
}
