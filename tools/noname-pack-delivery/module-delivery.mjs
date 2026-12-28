// SPDX-License-Identifier: GPL-3.0-only
// A bounded host transport for actual browser-requested, verified local ESM responses.
// It never creates an import request, evaluates a module, or alters a random value.
import {createHash} from "node:crypto";
const sha=b=>createHash("sha256").update(b).digest("hex");
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createModuleDelivery({origin,manifest,mode,expected=null,timeoutMs=6000,maxModules=64,onFault=()=>{}}){
 const local=new URL(origin);if(local.origin!==origin||local.protocol!=="http:"||local.hostname!=="127.0.0.1"||!local.port||!["record","replay"].includes(mode)||!Number.isSafeInteger(timeoutMs)||timeoutMs<=0||!Number.isSafeInteger(maxModules)||maxModules<=0)throw Error("invalid bounded module transport");
 const modules=new Map();
 for(const f of manifest){
  if(!/^\/[A-Za-z0-9_.@+~$/-]+\.(?:js|mjs)$/.test(f.path)||f.path.split("/").includes("..")||!/^([a-f0-9]{64})$/.test(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<0||modules.has(f.path))throw Error("invalid exact module manifest");
  modules.set(f.path,{path:f.path,sha256:f.sha256,bytes:f.bytes});
 }
 let active=false,fault=null,deadline=null,draining=false;
 const requested=[],physicalReady=[],delivered=[],browserResponses=[],requests=new Map(),ready=new Map(),acks=new Set(),waiters=new Map();
 const identity=path=>modules.get(path);
 const diagnostic=()=>({requested,physicalReady,delivered,browserResponses,pending:[...requests].filter(([p])=>!acks.has(p)).map(([p])=>p),fault});
 function fail(message,actual=null){
  if(!fault){
   fault={message,actual};
   for(const r of requests.values())if(!r.done)void r.route.abort().catch(()=>{});
   for(const resolve of waiters.values())resolve();waiters.clear();
   onFault(fault);
  }
  return fault;
 }
 function exactList(list){
  if(!Array.isArray(list)||list.length>maxModules||new Set(list.map(x=>x.path)).size!==list.length||list.some(x=>!equal(identity(x.path),x)))throw Error("recorded module identity is not authorized");
 }
 if(mode==="replay"){
  exactList(expected?.requested);exactList(expected?.physicalReady);exactList(expected?.delivered);exactList(expected?.browserResponses);
  const keys=x=>x.map(y=>y.path).sort();
  if(!equal(keys(expected.requested),keys(expected.physicalReady))||!equal(keys(expected.requested),keys(expected.delivered))||!equal(expected.delivered,expected.browserResponses))throw Error("invalid recorded actual module delivery evidence");
 }
 function activate(){if(active)throw Error("module scope already active");active=true;deadline=setTimeout(()=>fail("bounded module delivery deadline; recorded next absent or not ready",{next:expected?.delivered[delivered.length]??null,requested:requested.map(x=>x.path),ready:physicalReady.map(x=>x.path)}),timeoutMs);}
 function pathOf(raw){const u=new URL(raw);return u.origin===origin&&!u.search&&!u.hash?u.pathname:null;}
 function observeResponse(response){
  if(!active||fault)return;
  const path=pathOf(response.url());
  if(!path||!requests.has(path))return;
  if(acks.has(path)||response.status()!==200||!/(?:javascript|ecmascript)/i.test(response.headers()["content-type"]??"")){fail("unexpected actual browser module response",{path,status:response.status()});return;}
  const next=delivered[browserResponses.length];
  if(next?.path!==path){fail("actual browser response order differs from issued module delivery",{next,path});return;}
  acks.add(path);browserResponses.push(identity(path));
  waiters.get(path)?.();waiters.delete(path);
 }
 async function drain(){
  if(draining||fault)return;draining=true;
  try{
   while(!fault){
    const next=mode==="replay"?expected.delivered[delivered.length]:physicalReady[delivered.length];
    if(!next||!ready.has(next.path))break;
    const p=ready.get(next.path);ready.delete(next.path);
    if(!requests.has(next.path)||!equal(p.identity,next)){fail("delivery not backed by actual verified request",next);break;}
    delivered.push(p.identity);
    await p.route.fulfill({response:p.response,body:p.body});
    if(!acks.has(next.path)&&!fault)await new Promise(resolve=>waiters.set(next.path,resolve));
    p.done=true;
   }
  }catch(e){fail("actual route delivery failed: "+String(e.message??e));}
  finally{draining=false;}
 }
 async function handle(route){
  const req=route.request(),path=pathOf(req.url()),id=path&&identity(path);
  if(!active||fault||!id||req.method()!=="GET"||req.resourceType()!=="script"||requests.has(path)||requested.length>=maxModules){
   fail("unknown or duplicate actual module request",{url:req.url(),method:req.method(),resourceType:req.resourceType()});await route.abort().catch(()=>{});return;
  }
  if(mode==="replay"&&!expected.requested.some(x=>equal(x,id))){fail("actual module request was absent from recorded requests",id);await route.abort().catch(()=>{});return;}
  const current={route,identity:id,done:false};requests.set(path,current);requested.push(id);
  try{
   const response=await route.fetch({maxRedirects:0,timeout:timeoutMs});
   if(fault)return;
   if(response.url()!==req.url()||response.status()!==200||!/(?:javascript|ecmascript)/i.test(response.headers()["content-type"]??"")){fail("actual HTTP module response not exact local JavaScript",{path,status:response.status(),url:response.url()});return;}
   const body=await response.body();
   if(body.length!==id.bytes||sha(body)!==id.sha256){fail("actual fetched module digest mismatch",id);return;}
   Object.assign(current,{response,body});ready.set(path,current);physicalReady.push(id);
   await drain();
  }catch(e){if(!fault)fail("actual HTTP module fetch failed: "+String(e.message??e),id);}
 }
 function finish(){
  if(!fault&&(draining||ready.size||requested.length!==delivered.length||!equal(delivered,browserResponses)||mode==="replay"&&!equal(delivered,expected.delivered)))fail("incomplete bounded module request/delivery proof",diagnostic());
  clearTimeout(deadline);active=false;
  const d=diagnostic();
  return {...d,requestOrderEqual:mode==="record"?null:equal(requested,expected.requested),physicalReadyOrderEqual:mode==="record"?null:equal(physicalReady,expected.physicalReady),deliveryOrderEqual:mode==="record"?null:equal(delivered,expected.delivered),responseOrderEqual:mode==="record"?null:equal(browserResponses,expected.browserResponses)};
 }
 function stop(){clearTimeout(deadline);active=false;for(const r of requests.values())if(!r.done)void r.route.abort().catch(()=>{});}
 return {activate,handle,observeResponse,finish,stop,diagnostic};
}
