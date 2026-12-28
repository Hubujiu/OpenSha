// SPDX-License-Identifier: GPL-3.0-only
// Controlled host tasks only: no game events or callback bodies generated from a tape.
const integer=x=>typeof x==="number"&&Number.isSafeInteger(x);
const valueTag=v=>{
 if(v===undefined)return {type:"undefined"};
 if(v===null)return {type:"null"};
 if(typeof v==="number")return {type:"number",value:Number.isNaN(v)?"NaN":v===Infinity?"Infinity":v===-Infinity?"-Infinity":Object.is(v,-0)?"-0":String(v)};
 if(typeof v==="string"||typeof v==="boolean")return {type:typeof v,value:v};
 throw Error("unsupported timer argument type "+typeof v);
};
export function installHostTimer({replaying,peek,mark,fail,active,fault,sourceFrames,captureContext,patch,allowIntervals=false,maxIntervalOccurrences=64}){
 if(!integer(maxIntervalOccurrences)||maxIntervalOccurrences<=0)throw Error("invalid interval occurrence budget");
 const native={setTimeout:globalThis.setTimeout.bind(globalThis),clearTimeout:globalThis.clearTimeout.bind(globalThis),setInterval:globalThis.setInterval.bind(globalThis),clearInterval:globalThis.clearInterval.bind(globalThis)};
 let sequence=0,queued=false,pumpHandle=null,capturedBoundary=null,nativeFires=0,replayedFires=0,nativeIntervalFires=0,replayedIntervalFires=0;
 const pending=new Map(),known=new Map();
 const primitive=v=>{try{return valueTag(v);}catch(e){return fail(e.message);}};
 const context=()=>captureContext?{context:captureContext()}:{};
 const source=()=>{const frames=sourceFrames();return {site:frames.find(f=>!f.startsWith("opaque:"))??"unknown-source",frames,...context()};};
 const snapshot=()=>[...pending.values()].map(t=>({api:t.api,token:t.token,handle:t.handle,occurrence:t.occurrence,delay:t.description.delay,args:t.description.args,source:t.description.source,callbackName:t.description.callback.name,callback:t.description.callback}));
 function describe(api,callback,rest){
  if(typeof callback!=="function")fail("unsupported timer callback");
  const text=Function.prototype.toString.call(callback);
  if(text.includes("[native code]"))fail("unsupported native callback at "+source().site);
  return {api,token:++sequence,delay:rest.length?primitive(rest[0]):{type:"omitted"},args:rest.slice(1).map(primitive),source:source(),callback:{name:callback.name??"",text}};
 }
 function checkedPending(next){
  const timer=pending.get(next.handle);
  if(!timer||timer.token!==next.token||timer.api!==next.api||next.occurrence!==timer.occurrence+1)fail("recorded fire without exact pending callback/occurrence at token "+next.token+" occurrence "+next.occurrence,{expected:next,pending:snapshot()});
  return timer;
 }
 function deliver(timer,received,thisArg,pump){
  if(pending.get(timer.handle)!==timer)fail("fire without exact pending callback "+timer.token,{pending:snapshot()});
  if(timer.api==="setInterval"&&timer.occurrence>=maxIntervalOccurrences)fail("interval occurrence budget exhausted at token "+timer.token,{pending:snapshot()});
  timer.occurrence++;
  // Timeout is one-shot. A native interval retains the very same actual pending callable.
  if(timer.api==="setTimeout")pending.delete(timer.handle);
  mark("host-timer-fire",{api:timer.api,token:timer.token,handle:timer.handle,occurrence:timer.occurrence,args:received.map(primitive),...context()});
  if(pump){replayedFires++;if(timer.api==="setInterval")replayedIntervalFires++;}
  else{nativeFires++;if(timer.api==="setInterval")nativeIntervalFires++;}
  return Reflect.apply(timer.callback,thisArg,received);
 }
 function maybePump(){
  if(!active()||fault()||capturedBoundary||!replaying||queued||peek()?.kind!=="host-timer-fire")return;
  const next=peek().value,timer=checkedPending(next);
  queued=true;
  // A separate real host task, not a direct in-stack game or event transition.
  pumpHandle=native.setTimeout(()=>{
   queued=false;pumpHandle=null;if(!active()||fault()||capturedBoundary)return;
   const e=peek();
   if(e?.kind!=="host-timer-fire"||checkedPending(e.value)!==timer)fail("recorded fire moved before host delivery",{expected:next,pending:snapshot()});
   deliver(timer,timer.args,globalThis,true);
   maybePump();
  },0);
 }
 function installSet(api){
  patch(globalThis,api,function(callback,...rest){
   if(!active())return native[api](callback,...rest);
   if(fault())throw Error(fault());
   if(api==="setInterval"&&!allowIntervals)fail("unsupported controlled scheduler API "+api+" at "+source().site);
   const desc=describe(api,callback,rest),timer={api,token:desc.token,description:desc,callback,args:rest.slice(1),handle:null,occurrence:0};
   if(replaying){
    const next=peek();
    if(next?.kind!=="host-timer-schedule")fail("unexpected source timer schedule");
    timer.handle=next.value.handle;
    if(!integer(timer.handle)||timer.handle<=0||pending.has(timer.handle))fail("invalid or already pending recorded handle");
    pending.set(timer.handle,timer);known.set(timer.handle,timer);
    mark("host-timer-schedule",{...desc,handle:timer.handle});
    maybePump();return timer.handle;
   }
   timer.handle=native[api](function(...received){
    if(active()&&!fault())return deliver(timer,received,this,false);
    // On failure/teardown, never keep a recorded interval running behind the failed receipt.
    if(api==="setInterval")native.clearInterval(timer.handle);
   },...rest);
   if(!integer(timer.handle)||timer.handle<=0||pending.has(timer.handle))fail("unrecognized native timer handle");
   pending.set(timer.handle,timer);known.set(timer.handle,timer);
   mark("host-timer-schedule",{...desc,handle:timer.handle});
   return timer.handle;
  });
 }
 function installClear(api){
  patch(globalThis,api,function(handle){
   if(!active())return native[api](handle);
   if(fault())throw Error(fault());
   if(api==="clearInterval"&&!allowIntervals)fail("unsupported controlled scheduler API "+api+" at "+source().site);
   if(handle!==undefined&&handle!==null&&(!integer(handle)||handle<0))fail("unsupported timer clear handle");
   if(integer(handle)&&handle>0&&!known.has(handle))fail("clear of unobserved preexisting timer handle");
   // Both native timer clear APIs act on the same handle space. Retain target kind and occurrence.
   const timer=pending.get(handle),previous=known.get(handle);
   if(timer)pending.delete(handle);
   mark("host-timer-cancel",{api,handle:arguments.length?primitive(handle):{type:"omitted"},token:timer?.token??null,targetApi:previous?.api??null,occurrence:previous?.occurrence??null,source:source()});
   if(!replaying)return native[api](handle);
   maybePump();return undefined;
  });
 }
 installSet("setTimeout");installSet("setInterval");installClear("clearTimeout");installClear("clearInterval");
 for(const api of ["requestAnimationFrame","cancelAnimationFrame","queueMicrotask"]){
  if(typeof globalThis[api]!=="function")continue;
  const raw=globalThis[api].bind(globalThis);
  patch(globalThis,api,function(...args){if(!active())return raw(...args);if(fault())throw Error(fault());return fail("unsupported controlled scheduler API "+api+" at "+source().site);});
 }
 function stop(){
  // Transport cleanup only, after failure or completion. Never a source clear or an acceptance claim.
  if(pumpHandle!==null)native.clearTimeout(pumpHandle);pumpHandle=null;queued=false;
  if(!replaying)for(const t of pending.values())native[t.api==="setInterval"?"clearInterval":"clearTimeout"](t.handle);
 }
 return {maybePump,snapshot,stop,captureBoundary(evidence){
  if(capturedBoundary||queued)fail("cannot capture boundary with another boundary or queued host delivery");
  // Snapshot holds actual observed registrations, not callbacks reconstructed from the tape.
  capturedBoundary=JSON.parse(JSON.stringify({evidence,pending:snapshot()}));
  mark("host-timer-boundary",capturedBoundary);
  return capturedBoundary;
 },finishBounded(){
  if(!capturedBoundary)fail("no host timer boundary captured");
  return {nativeFires,replayedFires,nativeIntervalFires,replayedIntervalFires,scheduled:sequence};
 },finish(){
  if(capturedBoundary)fail("bounded boundary requires separate finish");
  if(queued)fail("host delivery still queued");
  const outstanding=snapshot().map(({api,token,handle,occurrence})=>({api,token,handle,occurrence}));
  mark("host-timer-pending",outstanding);
  if(outstanding.length)fail("unconsumed pending host callbacks",{pending:snapshot()});
  return {nativeFires,replayedFires,nativeIntervalFires,replayedIntervalFires,scheduled:sequence};
 }};
}
