import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {chromium} from 'playwright';

const adapter=readFileSync(new URL('./browser-replay-adapter.mjs',import.meta.url),'utf8').replace(/^import \{installHost(?:Timer|Microtask|Raf)\} from .*;$/gm,'').replace(/\bexport\s+(?=async function)/g,'');
const helper=readFileSync(new URL('./controlled-host-timer.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
const micro=readFileSync(new URL('./controlled-host-microtask.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
const raf=readFileSync(new URL('./controlled-host-raf.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
const content='const installHostTimer=(()=>{'+helper+';return installHostTimer;})();\nconst installHostMicrotask=(()=>{'+micro+';return installHostMicrotask;})();\nconst installHostRaf=(()=>{'+raf+';return installHostRaf;})();\n'+adapter+'\n;globalThis.__fixtureInstallReplay=installReplay;';
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>controlled glue fixture</title>')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'/usr/bin/google-chrome',args:['--no-sandbox','--disable-background-networking','--disable-component-update']});
const identity={source:'synthetic-controlled-glue',sourceTree:'fixture',seed:1,browser:browser.version()};
async function attempt(expected=null,bad=false,bounded=false){
 const page=await browser.newPage();const initErrors=[];page.on('pageerror',e=>initErrors.push(String(e.message)));
 await page.addInitScript({content});
 await page.goto('http://127.0.0.1:'+server.address().port);
 assert.equal(await page.evaluate(()=>typeof globalThis.__fixtureInstallReplay),'function',JSON.stringify(initErrors));
 const result=await page.evaluate(async ({identity,expected,bad,bounded})=>{
  window.__oracleStackEvidence=()=>({raw:['fixture'],source:['/fixture.js:1:1'],native:[],harness:[],unknown:[]});
  window.__oracleAmbient=()=>({active:null,started:null,root:null,temp:null,stack:[]});
  Math.random=()=>0.25;
  const tape=await globalThis.__fixtureInstallReplay(identity,expected,{preverified:false,shadowSeed:true,controlledTimers:true,allowIntervals:true,allowMicrotaskSite:'/fixture.js:1:1',allowRafSites:['/fixture.js:1:1'],allowRafCancelSites:['/fixture.js:1:1'],maxIntervalOccurrences:8});
  const order=[];
  try{
   await new Promise((resolve,reject)=>{
    let count=0;
    function complete(which){order.push(which);tape.mark('fixture-callback',{which,value:Math.random()});if(++count===4)resolve()}
    const canceled=setTimeout(function never(){reject(Error('cancelled callback fired'))},500);
    clearTimeout(canceled);
    setTimeout(function slow(){complete('slow')},30);
    setTimeout(function fast(){complete('fast')},0);
    let ticks=0;const interval=setInterval(function tick(){ticks++;complete('interval-'+ticks);if(ticks===2)clearInterval(interval)},5);
    queueMicrotask(function micro(){order.push('micro');tape.mark('fixture-microtask',{actual:true})});
    tape.mark('native-input',{kind:bad?'altered':'fixture'});
   });
   await new Promise((resolve,reject)=>{
    let count=0;function frame(which,timestamp){order.push(which);tape.mark('fixture-raf',{which,timestamp});if(++count===2)resolve()}
    const canceled=requestAnimationFrame(function neverFrame(){reject(Error('canceled RAF fired'))});cancelAnimationFrame(canceled);
    requestAnimationFrame(function frameA(timestamp){frame('raf-a',timestamp)});
    requestAnimationFrame(function frameB(timestamp){frame('raf-b',timestamp)});
   });
   if(bounded){
    setInterval(function persistent(){tape.mark('fixture-persistent',{unexpected:true})},1000);
    tape.mark('native-onover',{result:true,perspective:{fixture:true}});
    return {order,receipt:await tape.sealNativeResult(true,{fixture:true},{fixtureBoundary:'actual synthetic callback end'})};
   }
   return {order,receipt:await tape.finish()};
  }catch(e){const diagnostic=tape.diagnostic();try{await tape.finish()}catch{}return {order,error:String(e.message),diagnostic}}
 },{identity,expected,bad,bounded});
 await page.close();
 return result;
}
try{
 const first=await attempt();assert.ok(first.receipt,JSON.stringify(first));assert.equal(first.order.length,7);assert.equal(first.order[0],'micro');assert.deepEqual(first.receipt.hostTransport,{nativeFires:4,replayedFires:0,nativeIntervalFires:2,replayedIntervalFires:0,scheduled:4});assert.deepEqual(first.receipt.microtaskTransport,{scheduled:1,delivered:1,actualBrowserMicrotasks:true});assert.deepEqual(first.receipt.rafTransport,{scheduled:3,nativeFires:2,replayedFires:0,cancelledPending:1,actualFrameGroups:1});
 const second=await attempt(first.receipt);assert.ok(second.receipt,JSON.stringify(second));assert.deepEqual(second.order,first.order);assert.equal(second.receipt.digest,first.receipt.digest);assert.deepEqual(second.receipt.hostTransport,{nativeFires:0,replayedFires:4,nativeIntervalFires:0,replayedIntervalFires:2,scheduled:4});assert.deepEqual(second.receipt.microtaskTransport,first.receipt.microtaskTransport);assert.deepEqual(second.receipt.rafTransport,{scheduled:3,nativeFires:0,replayedFires:2,cancelledPending:1,actualFrameGroups:1});
 const bad=await attempt(first.receipt,true);assert.match(bad.error,/mismatch/);assert.equal(bad.diagnostic.fault,true);
 const boundary=await attempt(null,false,true);assert.ok(boundary.receipt,JSON.stringify(boundary));assert.equal(boundary.receipt.boundary.kind,'native-onover');assert.equal(boundary.receipt.boundary.pending.timers.length,1);assert.equal(boundary.receipt.boundary.pending.timers[0].occurrence,0);assert.equal(boundary.receipt.boundary.applicationCleanup,false);
 const boundaryReplay=await attempt(boundary.receipt,false,true);assert.ok(boundaryReplay.receipt,JSON.stringify(boundaryReplay));assert.equal(boundaryReplay.receipt.digest,boundary.receipt.digest);assert.deepEqual(boundaryReplay.receipt.boundary.pending,boundary.receipt.boundary.pending);
 const changed=structuredClone(boundary.receipt);changed.entries.find(e=>e.kind==='host-timer-boundary').value.pending[0].occurrence=1;changed.digest=createHash('sha256').update(JSON.stringify({identity:changed.identity,entries:changed.entries})).digest('hex');
 const rejected=await attempt(changed,false,true);assert.match(rejected.error,/mismatch/);assert.equal(rejected.diagnostic.fault,true);
 console.log('FULL_APP_CONTROLLED_GLUE 6 actual browser cases passed: includes interval/microtask/RAF, bounded pending identity, tamper rejection');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
