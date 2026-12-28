// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {createModuleDelivery} from "./module-delivery.mjs";
const root=path.resolve(process.argv[2]),lock=JSON.parse(fs.readFileSync(path.join(root,"artifact-lock.json"),"utf8")),files=new Map(lock.files.map(f=>[f.path,f]));
const modules=lock.files.filter(f=>/\.(?:js|mjs)$/.test(f.path));
const sha=b=>createHash("sha256").update(b).digest("hex"),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE);
let profile="record",recordHttp=false,httpTrace=[];
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1:8081"),p=u.pathname,f=files.get(p);
 if(req.method!=="GET"||u.search||!f){res.writeHead(404);return res.end();}
 const observed=recordHttp?httpTrace:null;if(observed)observed.push({kind:"actual-http-request",path:p});
 if(profile==="redirect"&&p==="/character/xianding.js"){if(observed)observed.push({kind:"actual-http-response",path:p,status:302});res.writeHead(302,{Location:"/unlisted-redirect.js"});return res.end();}
 try{
  const b=fs.readFileSync(path.join(root,p.slice(1)));
  if(b.length!==f.bytes||sha(b)!==f.sha256)throw Error("artifact bytes changed");
  const mime=/\.(js|mjs)$/.test(p)?"text/javascript":p.endsWith(".html")?"text/html":p.endsWith(".css")?"text/css":"application/json";
  const delay=p==="/character/xianding.js"?(profile==="record"?20:400):p==="/character/sixiang.js"?(profile==="record"?400:20):0;
  setTimeout(()=>{if(observed)observed.push({kind:"actual-http-response",path:p,status:200,sha256:f.sha256});res.writeHead(200,{"Content-Type":mime+"; charset=utf-8","Content-Length":b.length,"Cache-Control":"no-store"});res.end(b);},delay);
 }catch(e){res.writeHead(500);res.end(String(e.message));}
});
await new Promise(resolve=>server.listen(8081,"127.0.0.1",resolve));
const origin="http://127.0.0.1:8081";
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:["--no-sandbox","--disable-background-networking","--disable-component-update","--disable-sync","--disable-default-apps","--disable-extensions","--no-first-run","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
async function trial({network="record",mode="record",expected=null,names=["xianding","sixiang"],badHash=false,unknown=false}={}){
 profile=network;recordHttp=false;httpTrace=[];
 const context=await browser.newContext({serviceWorkers:"block",permissions:[]}),page=await context.newPage(),errors=[],blocked=[];
 page.on("pageerror",e=>errors.push(String(e.message).slice(0,240)));
 let inScope=false;
 const manifest=modules.map(m=>badHash&&m.path==="/character/xianding.js"?{...m,sha256:"0".repeat(64)}:m);
 const helper=createModuleDelivery({origin,manifest,mode,expected,timeoutMs:6000,maxModules:64});
 try{
  page.on("response",r=>{if(inScope)helper.observeResponse(r);});
  await context.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(inScope){if(!files.has(p))blocked.push(p);return helper.handle(route);}
   if(u.origin!==origin||u.search||req.method()!=="GET"||!files.has(p)||["image","media","font"].includes(req.resourceType())){blocked.push(p);return route.abort();}
   return route.continue();
  });
  try{await page.goto(origin+"/index.html",{waitUntil:"load",timeout:45000});await page.waitForFunction(()=>window.__packReady===true,null,{timeout:30000});}catch(e){throw Error("actual core fixture bootstrap failed "+JSON.stringify({error:String(e.message),errors,blocked}));}
  inScope=true;recordHttp=true;helper.activate();
  let probe=null,evaluationError=null,guard=null;
  try{
   probe=await Promise.race([unknown?page.evaluate(()=>import("/character/unlisted.js").catch(e=>({hold:String(e.message)}))):page.evaluate(n=>window.__loadPacks(n),names),
    new Promise((_,reject)=>{guard=setTimeout(()=>reject(Error("bounded evaluation deadline")),8500);})]);
  }catch(e){evaluationError=String(e.message);}finally{clearTimeout(guard);}
  const transport=helper.finish();inScope=false;recordHttp=false;
  return {transport,probe,http:structuredClone(httpTrace),errors,blocked,evaluationError};
 }finally{helper.stop();inScope=false;recordHttp=false;await context.close();}
}
const getterOrder=probe=>probe?.trace?.filter(e=>e.kind==="rng").flatMap(e=>e.value.frames.filter(f=>f.frame.includes("get dclaoyan")||f.frame.includes("get std_nanhualaoxian")).slice(0,1).map(f=>({getter:f.frame,site:f.site,draw:e.value.draw,state:e.value.state})))??[];
const order=x=>x.map(y=>y.path);
const brief=x=>({fault:x.transport.fault,requested:order(x.transport.requested),physicalReady:order(x.transport.physicalReady),delivered:order(x.transport.delivered),browserResponses:order(x.transport.browserResponses),getters:getterOrder(x.probe),registry:x.probe?.registryOrder??null,translation:x.probe?.translation??null,rng:x.probe?.randomCalls??null,hold:x.probe?.hold??null,errors:x.errors,evaluationError:x.evaluationError});
const ok=x=>!x.transport.fault&&!x.probe?.hold&&!x.evaluationError&&x.probe&&x.errors.length===0;
const validateHttp=x=>{for(const item of x.transport.delivered){assert.equal(x.http.filter(r=>r.kind==="actual-http-request"&&r.path===item.path).length,1);assert.equal(x.http.filter(r=>r.kind==="actual-http-response"&&r.path===item.path&&r.status===200&&r.sha256===item.sha256).length,1);}};
try{
 const record=await trial();if(!ok(record))throw Error("actual source record hold "+JSON.stringify(brief(record)));
 validateHttp(record);
 const recordGetters=getterOrder(record.probe);assert.equal(recordGetters.length,2,"original two RNG getters not observed");
 assert.ok(recordGetters.every(x=>x.site?.startsWith("/character/"))&&recordGetters[0].getter.includes("dclaoyan")&&recordGetters[1].getter.includes("std_nanhualaoxian"),JSON.stringify(brief(record)));
 assert.equal(record.probe.trace.filter(e=>e.kind==="native-game-import").length,2,"actual source import call observations");
 const replay=await trial({network:"reverse",mode:"replay",expected:record.transport});
 validateHttp(replay);
 const proof={requestOrderEqual:replay.transport.requestOrderEqual,deliveryOrderEqual:replay.transport.deliveryOrderEqual,responseOrderEqual:replay.transport.responseOrderEqual,physicalReadyOrderEqual:replay.transport.physicalReadyOrderEqual,sourceEvaluationEqual:same(record.probe,replay.probe)};
 if(!ok(replay)||!proof.requestOrderEqual||!proof.deliveryOrderEqual||!proof.responseOrderEqual||proof.physicalReadyOrderEqual||!proof.sourceEvaluationEqual)throw Error("actual controlled ESM replay HOLD "+JSON.stringify({proof,record:brief(record),replay:brief(replay)}));
 const reverse=await trial({network:"reverse"});if(!ok(reverse))throw Error("uncontrolled reverse source did not finish "+JSON.stringify(brief(reverse)));
 validateHttp(reverse);const reverseGetters=getterOrder(reverse.probe);
 assert.equal(reverseGetters.length,2);assert.ok(reverseGetters[0].getter.includes("std_nanhualaoxian")&&reverseGetters[1].getter.includes("dclaoyan"),"actual reversed delivery did not reverse native getters "+JSON.stringify(brief(reverse)));
 assert.ok(!same(record.probe,reverse.probe),"reversed module evaluation not detected");
 const wrong=await trial({badHash:true});assert.match(wrong.transport.fault?.message??"",/digest mismatch/);
 const missingName=record.transport.delivered[0].path.includes("xianding")?"sixiang":"xianding";
 const missing=await trial({mode:"replay",expected:record.transport,names:[missingName]});assert.match(missing.transport.fault?.message??"",/bounded module delivery deadline/);
 const unknown=await trial({unknown:true});assert.match(unknown.transport.fault?.message??"",/unknown or duplicate actual module request/);assert.equal(unknown.http.length,0);
 const redirected=await trial({network:"redirect"});assert.match(redirected.transport.fault?.message??"",/not exact local JavaScript/);
 const altered=await trial({mode:"replay",expected:record.transport,names:["sixiang","xianding"]});
 assert.ok(altered.transport.fault||!same(record.probe,altered.probe)||!altered.transport.requestOrderEqual,"changed actual loader input passed unexpectedly");
 const forged=structuredClone(record.transport);forged.delivered[0].sha256="0".repeat(64);
 assert.throws(()=>createModuleDelivery({origin,manifest:modules,mode:"replay",expected:forged}),/not authorized/);
 const digest=sha(JSON.stringify({transport:record.transport,probe:record.probe}));
 console.log(JSON.stringify({receiptDigest:digest,artifactLockSha256:sha(fs.readFileSync(path.join(root,"artifact-lock.json"))),sourceLockSha256:lock.sourceLockSha256,loaderAnchor:lock.loaderAnchor,proof,record:brief(record),replay:brief(replay),reverse:brief(reverse),negative:{wrongHash:wrong.transport.fault,missingRequest:missing.transport.fault,unknownRequest:unknown.transport.fault,redirect:redirected.transport.fault,changedSourceInput:{transportFault:altered.transport.fault,requestOrderEqual:altered.transport.requestOrderEqual},forgedDeliveryRejected:true,uncontrolledReverseDetected:true},fullApplicationBootstrap:false,fullMatchAccepted:false}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
