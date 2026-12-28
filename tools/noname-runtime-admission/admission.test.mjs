// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluate,sha256} from './admission.mjs';
const raw=readFileSync(new URL('./reviewed-scopes.json',import.meta.url));
const trusted=process.env.REVIEWED_SOURCE_RUNTIME_SHA256;
assert.match(trusted,/^[0-9a-f]{64}$/,'require externally pinned reviewed fixture digest');
const initial=JSON.parse(raw);
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const repin=fn=>{const x=structuredClone(initial);fn(x);const r=bytes(x);return evaluate(r,sha256(r));};
test('actual source module import, scheduler, observer and RNG scoped evidence valid; actual two source terminal flags retained although CI failed',()=>{
  const q=evaluate(raw,trusted);
  assert.equal(q.rows['identity-terminal-observation'].ci,'failure');
  assert.equal(q.rows['identity-terminal-observation'].partialReplay,'divergent');
  assert.equal(q.actualSourceTwoSeatTerminalFlags,2);
  assert.equal(q.boundedScheduler,true);assert.equal(q.fullGameReplay,false);
  for(const k of ['identityFiveSeat','ranked','productionReady'])assert.equal(q[k],false);
  assert.equal(q.gate,'HOLD');assert.equal(q.wholeHeroAccepted,0);assert.equal(q.actualHeroMediaPlayback,0);
});
test('wrong or absent external digest is rejected',()=>{assert.throws(()=>evaluate(raw,'0'.repeat(64)));assert.throws(()=>evaluate(raw,undefined));});
test('byte drift with original externally reviewed digest fails',()=>assert.throws(()=>evaluate(Buffer.concat([raw,Buffer.from(' ')]),trusted)));
for(const [label,mutate] of [
 ['wrong exact source',x=>x.rows[4].source.commit='f'.repeat(40)],
 ['wrong checkout tree',x=>x.rows[3].candidate.checkoutTree='f'.repeat(40)],
 ['missing failed replay evidence',x=>x.rows.pop()],
 ['duplicate scope',x=>x.rows.push(x.rows[1])],
 ['reused CI run',x=>x.rows[3].ci.id=x.rows[2].ci.id],
 ['failed scheduler cannot claim bounded success',x=>x.rows[1].ci.conclusion='failure'],
 ['paired source trace differs',x=>x.rows[1].evidence.traceBlobBrowser='f'.repeat(40)],
 ['observer off-on differs',x=>x.rows[2].evidence.observerOnBlob='f'.repeat(40)],
 ['observer cancels counted as completed',x=>x.rows[2].evidence.contentFinished++],
 ['observer unrelated source trace',x=>{x.rows[2].evidence.priorBlob=x.rows[2].evidence.observerOffBlob=x.rows[2].evidence.observerOnBlob='f'.repeat(40)}],
 ['owner privacy fails scoped observation',x=>x.rows[2].evidence.foreignChoicesExposed=1],
 ['bounded RNG claims full game',x=>x.rows[3].evidence.fullMatchAccepted=true],
 ['false equal partial replay',x=>x.rows[4].evidence.partialByteEquivalent=true],
 ['one missing terminal flag',x=>x.rows[4].evidence.second.terminalFlag=false],
 ['failed CI self-promotes',x=>x.rows[4].ci.conclusion='success'],
 ['two seats renamed five without observation',x=>x.rows[4].evidence.seatCount=5],
 ['partial terminal history relabelled complete',x=>x.rows[4].evidence.historyScope='complete'],
 ['unobserved onover promoted',x=>x.rows[4].evidence.authoritativeOnoverCaptured=true],
 ['unsupported arbitrary admission field',x=>x.rows[4].evidence.productionReady=true]
])test(label,()=>assert.throws(()=>repin(mutate)));
test('a newly reviewed equal partial repeat remains held even with CI success',()=>{
  const q=repin(x=>{const r=x.rows[4],e=r.evidence;e.second.partialDigest=e.first.partialDigest;e.partialByteEquivalent=true;e.exitCode=0;e.failedStep=null;r.ci.conclusion='success';});
  assert.equal(q.rows['identity-terminal-observation'].partialReplay,'equal-but-incomplete');
  assert.equal(q.fullGameReplay,false);assert.equal(q.productionReady,false);
});
const z='a'.repeat(64);
const shape={originalModuleRuntime:true,terminal:true,originalOnoverCount:1,initialSha256:z,normalizedHistorySha256:z,inputTapeSha256:z,rngClockTapeSha256:z,stateTransitionsSha256:z,terminalResultSha256:z,rawTraceSha256:z,restoreEvidenceSha256:z,inputs:1,history:1,transitions:1};
const example={schema:'opensha-source-full-replay-review/1',source:initial.source,candidate:initial.rows[4].candidate,ci:{id:90000001,job:90000002,conclusion:'success'},scope:{mode:'identity',seats:5,configurationSha256:z,eligibilitySha256:null},first:{...shape},second:{...shape},independentReview:{reviewerId:'test-fixture-only',rawTraceVerifierSha256:z,reviewReceiptSha256:z}};
const future=fn=>repin(x=>{const v=structuredClone(example);fn(v);x.fullReplayReviews.push(v);});
test('synthetic future full replay-shaped record is never proof or production approval',()=>{const q=future(()=>{});assert.equal(q.future[0].status,'structural-review-only');assert.equal(q.productionReady,false);assert.equal(q.fullGameReplay,false);});
for(const [label,mutate] of [
 ['future missing original onover',v=>v.first.originalOnoverCount=0],
 ['future replay divergent state',v=>v.second.stateTransitionsSha256='b'.repeat(64)],
 ['future replay omitted actual history',v=>v.second.history=0],
 ['future ranked eligibility absent',v=>v.scope.mode='ranked'],
 ['future forged seat scope',v=>v.scope.seats=2],
 ['future missing independent reviewer',v=>delete v.independentReview],
 ['future failed CI',v=>v.ci.conclusion='failure']
])test(label,()=>assert.throws(()=>future(mutate)));
