import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {installReplay} from './browser-replay-adapter.mjs';
const identity={source:'synthetic-adapter-contract',seed:1};
const native=Math.random;
try{
 Math.random=()=>0.25;
 globalThis.__oracleSourceFrames=()=>['fixture'];
 globalThis.__oracleAmbient=()=>({active:null});
 const perform=async(expected=null)=>{
   const a=await installReplay(identity,expected,{preverified:!!expected,shadowSeed:true});
   const value=Math.random();const time=Date.now();const now=performance.now();
   a.mark('native-input',{kind:'fixture'});
   return {value,time,now,tape:await a.finish()};
 };
 const first=await perform();assert.equal(first.value,0.25);
 assert.equal(first.tape.digest,createHash('sha256').update(JSON.stringify({identity,entries:first.tape.entries})).digest('hex'));
 const replay=await perform(first.tape);assert.equal(replay.time,first.time);assert.equal(replay.now,first.now);assert.equal(replay.tape.digest,first.tape.digest);
 const wrong=await installReplay(identity,first.tape,{preverified:true,shadowSeed:true});assert.throws(()=>wrong.mark('wrong',{}),/mismatch/);assert.ok(wrong.firstFault());const firstFault=wrong.diagnostic();assert.throws(()=>wrong.mark('native-input',{kind:'fixture'}),/mismatch/);assert.equal(wrong.diagnostic().count,firstFault.count);assert.deepEqual(wrong.diagnostic().faultDetail,firstFault.faultDetail);await assert.rejects(wrong.finish(),/mismatch/);
 const limited=await installReplay(identity,null,{maxEntries:1,maxBytes:1024});limited.mark('ok',{});assert.throws(()=>limited.mark('second',{}),/bound/);await assert.rejects(limited.finish(),/bound/);
 await assert.rejects(installReplay(identity,{...first.tape,digest:'bad'}),/digest/);
 Math.random=()=>0.5;
 const seed=await installReplay(identity,first.tape,{preverified:true,shadowSeed:true});assert.throws(()=>Math.random(),/seed provider/);await assert.rejects(seed.finish(),/seed provider/);
 const timer=await installReplay(identity,null);
 const requested=[NaN,Infinity,-Infinity,-0,undefined,'bad',true];
 const handles=requested.map(value=>setTimeout(()=>{},value));for(const h of handles)clearTimeout(h);
 const timerTape=await timer.finish();
 const delays=timerTape.entries.filter(e=>e.kind==='schedule'&&e.value.api==='setTimeout').map(e=>e.value.delay.numberKind);
 assert.deepEqual(delays,['nan','positive-infinity','negative-infinity','negative-zero','finite','nan','finite']);
 const badDelay=await installReplay(identity,null);assert.throws(()=>setTimeout(()=>{}, {valueOf:()=>1}),/unsupported timer delay type object/);await assert.rejects(badDelay.finish(),/unsupported timer delay type object/);
 console.log('FULL_APP_TAPE_CONTRACT 7 positive/negative cases passed (including first-fault freeze)');
}finally{Math.random=native;delete globalThis.__oracleSourceFrames;delete globalThis.__oracleAmbient;}
