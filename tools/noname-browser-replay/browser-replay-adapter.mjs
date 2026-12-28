// SPDX-License-Identifier: GPL-3.0-only
// A synthetic, isolated browser recording boundary; not an application security layer.
import {installHostTimer} from "./controlled-host-timer.mjs";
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
function sourceFrames(){
 const result=[];
 for(const l of (new Error().stack??"").split("\n").slice(1)){
  if(l.includes("browser-replay-adapter.mjs")||l.includes("controlled-host-timer.mjs"))continue;
  const m=l.match(/https?:\/\/[^/]+(\/[^)\s?:]+)(?:\?[^):\s]+)?:(\d+):(\d+)/);
  if(m)result.push(m[1]+":"+m[2]+":"+m[3]);
  else result.push("opaque:"+l.trim());
 }
 return result;
}
function callsite(){return sourceFrames().find(x=>!x.startsWith("opaque:"))??"unknown-source";}
export async function installReplay(identity,expected=null,options={}){
 if(expected){
  if(!equal(expected.identity,identity))throw Error("match/source identity mismatch");
  if(expected.digest!==await sha256(json({identity:expected.identity,entries:expected.entries})))throw Error("tape digest mismatch");
 }
 const entries=[];let pos=0,active=true,fault=null,faultDetails=null,host=null,transport=null,bounded=null;
 const fail=(message,actual=null)=>{if(!fault){fault=message;faultDetails={ordinal:pos,actual};}throw Error(fault);};
 const mark=(kind,value)=>{
  if(!active)return value;
  if(fault)throw Error(fault);
  if(bounded)fail("source entry after captured boundary at "+pos);
  try{strict(value);}catch(e){fail("unsupported tape value: "+e.message);}const e=clean({ordinal:pos,kind,value});
  if(expected&&!equal(e,expected.entries[pos]))fail("replay mismatch at "+pos+" "+kind+" expected="+json(expected.entries[pos])+" actual="+json(e));
  entries.push(e);pos++;host?.maybePump();return value;
 };
 function read(kind,provider,ok){
  if(!active)return provider();
  if(fault)throw Error(fault);
  if(bounded)fail("source read after captured boundary at "+pos);
  const source=callsite(),next=expected?.entries[pos];
  if(expected&&(next?.kind!==kind||next.value.source!==source))fail("source call order mismatch at "+pos+" "+kind+" expected="+json(next)+" source="+source);
  const value=expected?next.value.value:provider();
  if(expected&&kind==="Math.random"&&options.verifyRandomProvider&&!Object.is(provider(),value))fail("seed state diverged at "+pos);
  if(!ok(value))fail("invalid "+kind);
  mark(kind,{source,value});return value;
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
   if(typeof callback!=="function")fail("unsupported string timer");
   const token=++timerOrdinal,source=callsite();
   const delay=setKey==="setTimeout"||setKey==="setInterval"?Number(args[0]??0):null;
   if(delay!==null&&!Number.isFinite(delay))fail("unsupported timer delay");
   mark("schedule",{api:setKey,token,delay,source});
   const handle=nativeSet(function(...values){
    if(active){
     mark("fire",{api:setKey,token});
     if(setKey==="requestAnimationFrame")values=[read("animation-frame-time",()=>values[0],x=>typeof x==="number"&&Number.isFinite(x)&&x>=0)];
    }
    return callback.apply(this,values);
   },...args);
   if(clearKey)timers.set(handle,token);return handle;
  });
  if(nativeClear)patch(globalThis,clearKey,function(handle){
   if(active)mark("cancel",{api:clearKey,token:timers.get(handle)??null,source:callsite()});
   return nativeClear(handle);
  });
 }
 if(options.controlledTimers){host=installHostTimer({replaying:!!expected,peek:()=>expected?.entries[pos],mark,fail,active:()=>active,fault:()=>fault,sourceFrames,captureContext:options.captureContext,allowIntervals:options.allowIntervals,maxIntervalOccurrences:options.maxIntervalOccurrences,patch});}
 else{wrapTimer("setTimeout","clearTimeout");wrapTimer("setInterval","clearInterval");wrapTimer("requestAnimationFrame","cancelAnimationFrame");wrapTimer("queueMicrotask",null);}
 function restore(){if(active){active=false;host?.stop();for(const f of swaps.reverse())f();}}
 function captureBoundary(evidence){
  if(fault)throw Error(fault);
  if(!options.boundedBoundary||!host||bounded)fail("bounded boundary not enabled or already captured");
  const snapshot=host.captureBoundary(evidence);bounded={...snapshot,stopOrdinal:pos-1};return bounded;
 }
 async function finishBounded(evidence){
  if(fault){restore();throw Error(fault);}
  if(evidence!==undefined)captureBoundary(evidence);
  if(!bounded)fail("no authoritative bounded boundary");
  if(expected&&pos!==expected.entries.length)fail("unconsumed tape after boundary "+pos+"/"+expected.entries.length);
  if(expected&&!equal(expected.boundary,bounded))fail("bounded receipt pending boundary mismatch");
  transport=host.finishBounded();restore();
  return {identity,entries,digest:await sha256(json({identity,entries})),boundary:bounded,applicationCleanup:false,scope:"exact observed fixture tape prefix only",fullMatchAccepted:false};
 }
 async function finish(){
  if(bounded)fail("use finishBounded for captured boundary");
  if(fault){restore();throw Error(fault);}
  if(host)transport=host.finish();
  if(expected&&pos!==expected.entries.length){restore();throw Error("unconsumed tape entries "+pos+"/"+expected.entries.length);}
  restore();
  return {identity,entries,digest:await sha256(json({identity,entries})),scope:options.controlledTimers?"original browser scheduler fixture with controlled host timers":"original browser scheduler fixture only",fullMatchAccepted:false};
 }
 return {mark,finish,captureBoundary,finishBounded,restore,firstFault:()=>fault,faultDetails:()=>faultDetails,pendingTimers:()=>host?.snapshot()??[],transport:()=>transport};
}
