import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {chromium} from 'playwright';

const adapter=readFileSync(new URL('./browser-replay-adapter.mjs',import.meta.url),'utf8').replace(/^import \{installHostTimer\} from .*;$/m,'').replace(/\bexport\s+(?=async function)/g,'');
const helper=readFileSync(new URL('./controlled-host-timer.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
const content='const installHostTimer=(()=>{'+helper+';return installHostTimer;})();\n'+adapter+'\n;globalThis.__fixtureInstallReplay=installReplay;';
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>controlled glue fixture</title>')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'/usr/bin/google-chrome',args:['--no-sandbox','--disable-background-networking','--disable-component-update']});
const identity={source:'synthetic-controlled-glue',sourceTree:'fixture',seed:1,browser:browser.version()};
async function attempt(expected=null,bad=false){
 const page=await browser.newPage();const initErrors=[];page.on('pageerror',e=>initErrors.push(String(e.message)));
 await page.addInitScript({content});
 await page.goto('http://127.0.0.1:'+server.address().port);
 assert.equal(await page.evaluate(()=>typeof globalThis.__fixtureInstallReplay),'function',JSON.stringify(initErrors));
 const result=await page.evaluate(async ({identity,expected,bad})=>{
  window.__oracleStackEvidence=()=>({raw:['fixture'],source:['/fixture.js:1:1'],native:[],harness:[],unknown:[]});
  window.__oracleAmbient=()=>({active:null,started:null,root:null,temp:null,stack:[]});
  Math.random=()=>0.25;
  const tape=await globalThis.__fixtureInstallReplay(identity,expected,{preverified:false,shadowSeed:true,controlledTimers:true});
  const order=[];
  try{
   await new Promise((resolve,reject)=>{
    let count=0;
    function complete(which){order.push(which);tape.mark('fixture-callback',{which,value:Math.random()});if(++count===2)resolve()}
    const canceled=setTimeout(function never(){reject(Error('cancelled callback fired'))},500);
    clearTimeout(canceled);
    setTimeout(function slow(){complete('slow')},30);
    setTimeout(function fast(){complete('fast')},0);
    tape.mark('native-input',{kind:bad?'altered':'fixture'});
   });
   return {order,receipt:await tape.finish()};
  }catch(e){const diagnostic=tape.diagnostic();try{await tape.finish()}catch{}return {order,error:String(e.message),diagnostic}}
 },{identity,expected,bad});
 await page.close();
 return result;
}
try{
 const first=await attempt();assert.ok(first.receipt,JSON.stringify(first));assert.equal(first.order.length,2);assert.deepEqual(first.receipt.hostTransport,{nativeFires:2,replayedFires:0,scheduled:3});
 const second=await attempt(first.receipt);assert.ok(second.receipt,JSON.stringify(second));assert.deepEqual(second.order,first.order);assert.equal(second.receipt.digest,first.receipt.digest);assert.deepEqual(second.receipt.hostTransport,{nativeFires:0,replayedFires:2,scheduled:3});
 const bad=await attempt(first.receipt,true);assert.match(bad.error,/mismatch/);assert.equal(bad.diagnostic.fault,true);
 console.log('FULL_APP_CONTROLLED_GLUE 3 actual browser cases passed');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
