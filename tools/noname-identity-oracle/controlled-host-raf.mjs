// SPDX-License-Identifier: GPL-3.0-only
// Native-frame host replay, not a game scheduler or an animation simulator.
// The real browser decides when each actually scheduled callback arrives.
// Replay refuses a different order/frame grouping; no synchronous pumping.
const integer=x=>Number.isSafeInteger(x)&&x>0;
const finiteTime=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
export function installHostRaf({replaying,peek,mark,fail,active,fault,sourceFrames,captureContext,patch,nativeRequest,nativeCancel}){
 const rawRequest=nativeRequest??globalThis.requestAnimationFrame.bind(globalThis);
 const rawCancel=nativeCancel??globalThis.cancelAnimationFrame.bind(globalThis);
 const pending=new Map(),known=new Set();
 let tokenSequence=0,nativeFires=0,replayedFires=0,cancelledPending=0,nativeFrameOrdinal=0,lastNativeTime=null,lastRecordedTime=null,lastRecordedFrame=0;
 const context=()=>captureContext?{context:captureContext()}:{};
 const source=()=>{const frames=sourceFrames();return {site:frames.find(f=>!f.startsWith('opaque:'))??'unknown-source',frames,...context()};};
 const snapshot=()=>[...pending.values()].map(r=>({token:r.token,handle:r.handle,site:r.description.source.site}));
 const assert=(v,msg,detail)=>{if(!v){fail(msg,detail);throw Error(msg);}};
 function frame(timestamp){
  assert(finiteTime(timestamp),'invalid real RAF timestamp');
  assert(lastNativeTime===null||timestamp>=lastNativeTime,'nonmonotone real RAF timestamp');
  if(lastNativeTime!==timestamp){nativeFrameOrdinal++;lastNativeTime=timestamp;}
  return nativeFrameOrdinal;
 }
 function deliver(row,nativeTimestamp,thisArg){
  if(!active()||fault())return fail('RAF callback outlived active replay/capture',{pending:snapshot()});
  assert(pending.get(row.handle)===row,'RAF fire without exact pending callback',{expected:row.token,pending:snapshot()});
  const frameOrdinal=frame(nativeTimestamp);
  let timestamp=nativeTimestamp;
  if(replaying){
   const e=peek(),v=e?.value;
   assert(e?.kind==='host-raf-fire'&&v?.api==='requestAnimationFrame'&&v.token===row.token&&v.handle===row.handle,
    'recorded RAF fire does not match arriving native callback',{expected:e??null,arrived:row.token,pending:snapshot()});
   assert(finiteTime(v.timestamp)&&integer(v.frameOrdinal),'invalid recorded RAF timestamp/frame');
   assert(v.frameOrdinal===frameOrdinal,'recorded frame grouping differs from real browser frame',{expected:v.frameOrdinal,actual:frameOrdinal});
   assert(lastRecordedTime===null||(v.frameOrdinal===lastRecordedFrame?v.timestamp===lastRecordedTime:v.timestamp>lastRecordedTime),'inconsistent recorded RAF timestamp groups');
   timestamp=v.timestamp;lastRecordedTime=timestamp;lastRecordedFrame=v.frameOrdinal;
  }
  pending.delete(row.handle); // single-use native callback authority
  mark('host-raf-fire',{api:'requestAnimationFrame',token:row.token,handle:row.handle,timestamp,frameOrdinal,...context()});
  if(replaying)replayedFires++;else nativeFires++;
  // Callback came from actual source scheduling, not from the tape.
  return Reflect.apply(row.callback,thisArg,[timestamp]);
 }
 patch(globalThis,'requestAnimationFrame',function(callback){
  if(!active())return rawRequest(callback);
  if(fault())return fail('RAF request after replay fault');
  assert(arguments.length===1&&typeof callback==='function','unsupported RAF request shape');
  const text=Function.prototype.toString.call(callback);
  assert(!text.includes('[native code]'),'unsupported native RAF callback');
  const description={api:'requestAnimationFrame',token:++tokenSequence,source:source(),callback:{name:callback.name??'',text}};
  const row={token:description.token,description,callback,handle:null,nativeHandle:null};
  if(replaying){
   const e=peek();
   assert(e?.kind==='host-raf-schedule','unexpected source RAF schedule');
   row.handle=e.value.handle;
   assert(integer(row.handle)&&!known.has(row.handle),'invalid/reused recorded RAF handle');
  }
  // Even replay registers a real native browser callback. Do not fake frame
  // advancement or call callbacks synchronously when they become next tape entries.
  row.nativeHandle=rawRequest(function(ts){return deliver(row,ts,this);});
  assert(integer(row.nativeHandle),'invalid native RAF handle');
  if(!replaying){row.handle=row.nativeHandle;assert(!known.has(row.handle),'reused native RAF handle');}
  pending.set(row.handle,row);known.add(row.handle);
  try{mark('host-raf-schedule',{...description,handle:row.handle});}
  catch(e){pending.delete(row.handle);rawCancel(row.nativeHandle);throw e;}
  return row.handle;
 });
 patch(globalThis,'cancelAnimationFrame',function(handle){
  if(!active())return rawCancel(handle);
  if(fault())return fail('RAF cancel after replay fault');
  assert(arguments.length===1&&integer(handle),'unsupported RAF cancel handle');
  assert(known.has(handle),'cancel of an unobserved/preexisting RAF handle');
  const row=pending.get(handle);
  const value={api:'cancelAnimationFrame',handle,token:row?.token??null,source:source()};
  // Compare the cancellation intent before changing pending authority.
  mark('host-raf-cancel',value);
  if(row){pending.delete(handle);rawCancel(row.nativeHandle);cancelledPending++;}
  // Repeated known cancellation is native no-op; never cancel an unrelated
  // OS/browser handle that happens to equal a replay logical handle.
  else if(!replaying)rawCancel(handle);
 });
 return {
  maybePump(){/* Real native RAF arrivals are the only delivery boundary. */},
  snapshot,
  finish(){
   const outstanding=snapshot().map(({token,handle})=>({token,handle}));
   mark('host-raf-pending',outstanding);
   assert(outstanding.length===0,'unconsumed pending RAF callbacks',{pending:snapshot()});
   return {scheduled:tokenSequence,nativeFires,replayedFires,cancelledPending,actualFrameGroups:nativeFrameOrdinal};
  },
  dispose(){for(const row of pending.values())rawCancel(row.nativeHandle);pending.clear();}
 };
}
