// SPDX-License-Identifier: GPL-3.0-only
// Narrow browser host-timer replay: record real callbacks; replay only actual pending callbacks.
// No source game events, game state, callback contents, or full scheduler are simulated.
const finiteInteger=x=>typeof x==="number"&&Number.isSafeInteger(x);
const valueTag=v=>{
 if(v===undefined)return {type:"undefined"};
 if(v===null)return {type:"null"};
 if(typeof v==="number")return {type:"number",value:Number.isNaN(v)?"NaN":v===Infinity?"Infinity":v===-Infinity?"-Infinity":Object.is(v,-0)?"-0":String(v)};
 if(typeof v==="string"||typeof v==="boolean")return {type:typeof v,value:v};
 throw Error("unsupported timer argument type "+typeof v);
};
export function installHostTimer({replaying,peek,mark,fail,active,fault,sourceFrames,captureContext,nativeResolverAnchors=[],patch}){
 const nativeSet=globalThis.setTimeout.bind(globalThis),nativeClear=globalThis.clearTimeout.bind(globalThis);
 let sequence=0,queued=false,nativeFires=0,replayedFires=0;
 const pending=new Map(),known=new Set();
 const primitive=v=>{try{return valueTag(v);}catch(e){return fail(e.message);}};
 const context=()=>captureContext?{context:captureContext()}:{};
 const source=()=>{const frames=sourceFrames();return {site:frames.find(f=>!f.startsWith("opaque:"))??"unknown-source",frames,...context()};};
 const snapshot=()=>[...pending.values()].map(t=>({token:t.token,handle:t.handle,delay:t.description.delay,args:t.description.args,source:t.description.source,callbackName:t.description.callback.name}));
 function describe(callback,rest){
  if(typeof callback!=="function")fail("unsupported timer callback");
  const text=Function.prototype.toString.call(callback),origin=source(),delay=rest.length?primitive(rest[0]):{type:"omitted"},args=rest.slice(1).map(primitive);
  const descriptor={name:callback.name??"",text};
  if(text.includes("[native code]")){
   // Production layout callsites remain unsupported. This single source-fragment fixture
   // is separately verified against the fixed upstream blob and its sole call expression.
   const anchor=nativeResolverAnchors.find(a=>a.site===origin.site&&a.site==="/native-resolver-source.mjs:3:33"&&a.sourcePath==="apps/core/noname/library/init/index.js"&&a.sourceBlob==="a21d9447b2fc07a109e82006d67b1c9891fcbd38"&&a.sourceLine===372&&/^[0-9a-f]{64}$/.test(a.expressionSha256)&&/^[0-9a-f]{64}$/.test(a.moduleSha256));
   if(!anchor||text!=="function () { [native code] }"||callback.name!==""||callback.length!==1||rest.length!==1||delay.type!=="number"||delay.value!=="500")fail("unsupported native callback at "+origin.site,{origin,delay,args});
   descriptor.nativeResolver={sourcePath:anchor.sourcePath,sourceBlob:anchor.sourceBlob,sourceLine:anchor.sourceLine,expressionSha256:anchor.expressionSha256,moduleSha256:anchor.moduleSha256};
  }
  return {api:"setTimeout",token:++sequence,delay,args,source:origin,callback:descriptor};
 }
 function deliver(timer,received,thisArg,pump){
  if(pending.get(timer.handle)!==timer)fail("fire without exact pending callback "+timer.token,{expected:timer.token,pending:snapshot()});
  pending.delete(timer.handle);
  mark("host-timer-fire",{api:"setTimeout",token:timer.token,handle:timer.handle,args:received.map(primitive),...context()});
  if(pump)replayedFires++;else nativeFires++;
  return Reflect.apply(timer.callback,thisArg,received);
 }
 function maybePump(){
  if(!active()||fault()||!replaying||queued||peek()?.kind!=="host-timer-fire")return;
  const next=peek().value, timer=pending.get(next.handle);
  if(!timer||timer.token!==next.token||next.api!=="setTimeout")fail("recorded fire without exact pending callback at "+next.token,{expected:next,pending:snapshot()});
  queued=true;
  // Yield to the actual browser event loop. This is a separate host task, not an in-stack source call.
  nativeSet(()=>{
   queued=false;if(!active()||fault())return;
   const e=peek();
   if(e?.kind!=="host-timer-fire"||e.value.token!==timer.token||e.value.handle!==timer.handle)fail("recorded fire moved before host delivery",{expected:timer.token,next:e,pending:snapshot()});
   // The callback and arguments here came from the *actual replay source schedule*, never the tape.
   deliver(timer,timer.args,globalThis,true);
   maybePump();
  },0);
 }
 patch(globalThis,"setTimeout",function(callback,...rest){
  if(!active())return nativeSet(callback,...rest);
  if(fault())throw Error(fault());
  const desc=describe(callback,rest),timer={token:desc.token,description:desc,callback,args:rest.slice(1),handle:null};
  if(replaying){
   const next=peek();
   if(next?.kind!=="host-timer-schedule")fail("unexpected source timeout schedule");
   timer.handle=next.value.handle;
   if(!finiteInteger(timer.handle)||timer.handle<=0||pending.has(timer.handle))fail("invalid or already pending recorded handle");
   pending.set(timer.handle,timer);known.add(timer.handle);
   mark("host-timer-schedule",{...desc,handle:timer.handle});
   maybePump();
   return timer.handle;
  }
  // Record native scheduling/handle and invoke the unchanged original callable on actual timer delivery.
  timer.handle=nativeSet(function(...received){if(active())return deliver(timer,received,this,false);return Reflect.apply(callback,this,received);},...rest);
  if(!finiteInteger(timer.handle)||timer.handle<=0||pending.has(timer.handle))fail("unrecognized native timeout handle");
  pending.set(timer.handle,timer);known.add(timer.handle);
  mark("host-timer-schedule",{...desc,handle:timer.handle});
  return timer.handle;
 });
 patch(globalThis,"clearTimeout",function(handle){
  if(!active())return nativeClear(handle);
  if(fault())throw Error(fault());
  if(handle!==undefined&&handle!==null&&(!finiteInteger(handle)||handle<0))fail("unsupported clearTimeout handle");
  if(finiteInteger(handle)&&handle>0&&!known.has(handle))fail("clearTimeout of unobserved preexisting handle");
  const timer=pending.get(handle);if(timer)pending.delete(handle);
  mark("host-timer-cancel",{api:"clearTimeout",handle:arguments.length?primitive(handle):{type:"omitted"},token:timer?.token??null,source:source()});
  if(!replaying)return nativeClear(handle);
  maybePump();return undefined;
 });
 for(const api of ["setInterval","clearInterval","requestAnimationFrame","cancelAnimationFrame","queueMicrotask"]){
  if(typeof globalThis[api]!=="function")continue;
  const raw=globalThis[api].bind(globalThis);
  patch(globalThis,api,function(...args){if(!active())return raw(...args);if(fault())throw Error(fault());return fail("unsupported controlled scheduler API "+api+" at "+source().site);});
 }
 return {maybePump,snapshot,finish(){
  if(queued)fail("host delivery still queued");
  const outstanding=[...pending.values()].map(t=>({token:t.token,handle:t.handle}));
  mark("host-timer-pending",outstanding);
  if(outstanding.length)fail("unconsumed pending host callbacks",{pending:snapshot()});
  return {nativeFires,replayedFires,scheduled:sequence};
 }};
}
