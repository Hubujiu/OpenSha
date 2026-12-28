// SPDX-License-Identifier: GPL-3.0-only
// Host microtask observation. Never pump microtasks as timeout tasks or synthesize a callable.
export function installHostMicrotask({replaying,peek,mark,fail,active,fault,sourceFrames,captureContext,allowSite,patch}){
 const nativeQueue=globalThis.queueMicrotask.bind(globalThis);
 const pending=[];let sequence=0,delivered=0,stopped=false;
 const context=()=>captureContext?{context:captureContext()}:{};
 const source=()=>{const frames=sourceFrames();return {site:frames.find(f=>!f.startsWith("opaque:"))??"unknown-source",frames,...context()}};
 const snapshot=()=>pending.map(t=>({token:t.description.token,source:t.description.source,callbackName:t.description.callback.name}));
 patch(globalThis,"queueMicrotask",function(callback){
  if(!active()||stopped)return nativeQueue(callback);
  if(fault())throw Error(fault());
  if(arguments.length!==1||typeof callback!=="function")return fail("unsupported microtask callback");
  const location=source(),text=Function.prototype.toString.call(callback);
  if(!allowSite(location.site)||text.includes("[native code]"))return fail("unknown native microtask site or callable",{site:location.site});
  const description={api:"queueMicrotask",token:++sequence,source:location,callback:{name:callback.name??"",text}};
  if(replaying&&peek()?.kind!=="host-microtask-schedule")return fail("unexpected source microtask schedule");
  const task={description,callback};pending.push(task);
  mark("host-microtask-schedule",description);
  // BOTH modes enqueue the actual source-scheduled callback once in the browser's real microtask queue.
  return nativeQueue(function(){
   if(stopped||!active()||fault())return;
   if(pending[0]!==task)return fail("microtask fired without exact native FIFO head",{pending:snapshot(),actual:description.token});
   if(replaying&&(peek()?.kind!=="host-microtask-fire"||peek().value.token!==description.token))return fail("microtask order diverged",{expected:peek(),actual:description.token});
   pending.shift();mark("host-microtask-fire",{api:"queueMicrotask",token:description.token,...context()});
   delivered++;
   return Reflect.apply(task.callback,this,[]);
  });
 });
 return {snapshot,stop(){stopped=true},finish(){
  mark("host-microtask-pending",snapshot());
  if(pending.length)return fail("unconsumed native microtasks",{pending:snapshot()});
  stopped=true;return {scheduled:sequence,delivered,actualBrowserMicrotasks:true};
 }};
}
