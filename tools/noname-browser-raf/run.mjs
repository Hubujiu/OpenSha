// SPDX-License-Identifier: GPL-3.0-only
import {chromium} from 'playwright';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const SOURCE='8bacf20aa4be118c50b573678a53b12bf7e34280',TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const refs={
 player:{path:'apps/core/noname/library/element/player.js',blob:'4351b4824b6c4b7128d1009d9c981271734c78fe'},
 game:{path:'apps/core/noname/game/index.js',blob:'4104a4ef8ca604094676ee3479e897dfd142ff3c'},
};
const home=dirname(fileURLToPath(import.meta.url)),root=resolve(process.argv[2]??'');
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),SOURCE);
assert.equal(git('rev-parse','HEAD^{tree}'),TREE);
assert.equal(git('status','--porcelain'),'');
let sourceTamperRejects=0;const sources={};
function verify(bytes,expected){assert.equal(blob(bytes),expected,'source blob mismatch');return bytes.toString('utf8');}
for(const [id,r] of Object.entries(refs)){
 const b=readFileSync(resolve(root,r.path));sources[id]=verify(b,r.blob);
 const bad=Buffer.from(b);bad[0]^=1;assert.throws(()=>verify(bad,r.blob),/source blob mismatch/);sourceTamperRejects++;
}
function slice(key,from,to,first,last){
 const raw=sources[key].split('\n').slice(from-1,to).join('\n');
 assert.equal(raw.split('\n')[0].trim(),first);assert.equal(raw.split('\n').at(-1).trim(),last);
 return {raw,source:key,from,to,sha256:sha(raw)};
}
const guard=slice('player',14774,14774,'if (lib.config.card_animation_info && nodes.length && (!isCard || !isCard2) && curEvent.cards?.length >= 1) {','if (lib.config.card_animation_info && nodes.length && (!isCard || !isCard2) && curEvent.cards?.length >= 1) {');
const wait=slice('player',14796,14808,'async function waitForAnimationFrame(count = 1) {','}');
const anim=slice('game',278,295,'$elementGotoAnimData = {','};');
const goto=slice('game',308,663,'async $elementGoto(element, parent, position = "last", duration = 500, timefun = "linear") {','}');
assert.equal((sources.player.match(/\bwaitForAnimationFrame\b/g)??[]).length,1,'helper lexical references changed');
// Preserve original lines for the actual requestAnimationFrame stack sites.
const helperSource='\n'.repeat(14795)+wait.raw+'\nglobalThis.__frameWait=waitForAnimationFrame;\n//# sourceURL=noname-raf-source/player.js';
const guardSource='\n'.repeat(14772)+'globalThis.__throwGuard=function(lib,nodes,isCard,isCard2,curEvent){\n'+guard.raw+'\nreturn true;}\nreturn false;};\n//# sourceURL=noname-raf-source/throw-guard.js';
const gameSource='globalThis.__ActualGame=class {\n'+'\n'.repeat(276)+anim.raw+'\n'.repeat(13)+goto.raw+'\n};\n//# sourceURL=noname-raf-source/game/index.js';
assert.equal(gameSource.split('\n')[660].trim(),'requestAnimationFrame(emitAllPendingAnimations);');
assert.equal(helperSource.split('\n')[14798].trim(),'requestAnimationFrame(() => {');
const adapter=readFileSync(resolve(home,'controlled-host-raf.mjs'),'utf8');
const fixture=readFileSync(resolve(home,'browser-fixture.js'),'utf8');
const chrome=process.env.CHROME_PATH??'/usr/bin/google-chrome';
const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--disable-extensions','--mute-audio']});
let pageCount=0;
async function run({replaying=false,expected=null,variant='normal'}={}){
 const context=await browser.newContext({viewport:{width:960,height:640},timezoneId:'UTC',permissions:[],serviceWorkers:'block'});
 let requests=0;await context.route('**/*',route=>{requests++;return route.abort();});
 const page=await context.newPage();pageCount++;
 try{
  await page.setContent('<!doctype html><meta charset=utf-8><body></body>');
  for(const script of [helperSource,guardSource,gameSource,adapter.replace('export function installHostRaf','function installHostRaf')+'\nglobalThis.__installHostRaf=installHostRaf;\n//# sourceURL=opensha-host-raf.js',fixture+'\n//# sourceURL=opensha-raf-fixture.js']){
   await page.addScriptTag({content:script});
  }
  const result=await page.evaluate(args=>globalThis.__runRafFixture(args),{replaying,expected,variant});
  assert.equal(requests,0,'unexpected external browser request');
  return result;
 }finally{await context.close();}
}
try{
 const recorded=await run();
 assert.equal(recorded.ok,true,JSON.stringify(recorded.fault));
 assert.equal(recorded.stats.scheduled,9);
 assert.equal(recorded.stats.nativeFires,8);
 assert.equal(recorded.stats.cancelledPending,1);
 const tape=recorded.entries;
 const fires=tape.filter(e=>e.kind==='host-raf-fire');
 const schedules=tape.filter(e=>e.kind==='host-raf-schedule');
 const sourceSites=schedules.map(e=>e.value.source.site);
 assert.equal(sourceSites.filter(s=>s.includes('noname-raf-source/player.js:14799:')).length,2,JSON.stringify(sourceSites));
 assert.equal(sourceSites.filter(s=>s.includes('noname-raf-source/game/index.js:661:')).length,3,JSON.stringify(sourceSites));
 const concurrent=fires.filter(e=>e.value.context.fixture==='concurrent-native-callbacks');
 assert.equal(concurrent.length,3);
 assert.equal(concurrent[0].value.timestamp,concurrent[1].value.timestamp,'actual concurrent RAF frame timestamps differ');
 assert.equal(concurrent[0].value.frameOrdinal,concurrent[1].value.frameOrdinal);
 assert(concurrent[2].value.timestamp>concurrent[1].value.timestamp&&concurrent[2].value.frameOrdinal>concurrent[1].value.frameOrdinal);
 const replay=await run({replaying:true,expected:tape});
 assert.equal(replay.ok,true,JSON.stringify(replay.fault));
 assert.deepEqual(replay.entries,tape,'actual source/native callback tape differs');
 assert.equal(replay.stats.replayedFires,8);
 assert.equal(replay.stats.nativeFires,0);
 assert.equal(replay.stats.actualFrameGroups,recorded.stats.actualFrameGroups);
 const firstFire=tape.findIndex(e=>e.kind==='host-raf-fire');
 const aFire=tape.findIndex(e=>e.kind==='host-raf-fire'&&e.value.context.fixture==='concurrent-native-callbacks');
 const canceled=tape.find(e=>e.kind==='host-raf-cancel'&&e.value.token!==null).value;
 const mutants=[
  ['wrong-pending-token',t=>t[firstFire].value.token+=1000],
  ['wrong-logical-handle',t=>t[firstFire].value.handle+=1000],
  ['invalid-recorded-timestamp',t=>t[firstFire].value.timestamp='invalid'],
  ['false-real-frame-group',t=>t[firstFire].value.frameOrdinal+=1],
  ['cancelled-handle-as-fire',t=>{t[aFire].value.token=canceled.token;t[aFire].value.handle=canceled.handle;}],
  ['duplicate-fire',t=>t.splice(firstFire+1,0,structuredClone(t[firstFire]))],
  ['altered-delivered-timestamp',t=>t[aFire].value.timestamp+=0.125],
  ['altered-callback-source',t=>{const e=t.find(e=>e.kind==='host-raf-schedule');e.value.callback.text+=' ';}],
 ];
 const negative=[];
 for(const [name,mutate] of mutants){
  const changed=structuredClone(tape);mutate(changed);
  const result=await run({replaying:true,expected:changed});
  assert.equal(result.ok,false,'mutant accepted '+name);
  negative.push({name,fault:result.fault});
 }
 for(const name of ['unknown-cancel','pending-finish']){
  const result=await run({variant:name});
  assert.equal(result.ok,false,'variant accepted '+name);
  negative.push({name,fault:result.fault});
 }
 const receipt={
  schema:'opensha/noname-native-frame-oracle/1',source:{commit:SOURCE,tree:TREE,files:refs,slices:[guard,wait,anim,goto].map(({raw,...x})=>x)},
  browser:recorded.browser,pages:pageCount,sourceTamperRejects,recordStats:recorded.stats,replayStats:replay.stats,rawReplayEquivalent:true,tapeSha:sha(JSON.stringify(tape)),
  sourceSites,actualRecordedFrameTimestamps:fires.map(e=>({token:e.value.token,frameOrdinal:e.value.frameOrdinal,timestamp:e.value.timestamp})),
  negative,sourceHelperProductionReachability:'hold-only-declaration-in-pinned-file',sourceNoGeometryPromise:'hold-unresolved-not-forced',sourceGlobalGameAccepted:false,
  scope:'exact source elementGoto and isolated declared helper, native real Chromium RAF/WAAPI; synthetic DOM; no whole game/timer integration proof',
 };
 if(process.env.RAF_RECEIPT)writeFileSync(process.env.RAF_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
 if(process.env.RAF_TAPE)writeFileSync(process.env.RAF_TAPE,JSON.stringify(tape,null,2)+'\n');
 console.log(JSON.stringify(receipt));
}finally{await browser.close();}
