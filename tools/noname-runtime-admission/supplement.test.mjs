// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sha256} from './admission.mjs';
import {evaluateSupplement} from './supplement.mjs';
const base=readFileSync(new URL('./reviewed-scopes.json',import.meta.url)),priorPin=process.env.REVIEWED_SOURCE_RUNTIME_SHA256;
const supplement=readFileSync(new URL('./reviewed-supplement.json',import.meta.url)),pin=process.env.REVIEWED_SOURCE_SUPPLEMENT_SHA256;
const aggregate=readFileSync(process.env.IDENTITY_AGGREGATE);
assert.match(priorPin,/^[a-f0-9]{64}$/);assert.match(pin,/^[a-f0-9]{64}$/);
const parsed=JSON.parse(supplement),rawAggregate=JSON.parse(aggregate);
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const mutate=(fn,rawFn)=>{const x=structuredClone(parsed);fn(x);let b=aggregate;if(rawFn){const a=structuredClone(rawAggregate);rawFn(a);b=bytes(a);x.rows[1].evidence.receipt.sha256=sha256(b);x.rows[1].evidence.receipt.blob=blob(b);}const s=bytes(x);return evaluateSupplement(base,priorPin,s,sha256(s),b);};
test('actual three App attempts preserved, bounded positives and strict replay failure remain distinct',()=>{
 const r=evaluateSupplement(base,priorPin,supplement,pin,aggregate);
 assert.equal(r.appAttemptScopes,3);assert.equal(r.appAttemptFailures,3);assert.equal(r.observedTerminalFlagsAcrossAppAttempts,4);assert.equal(r.distinctObservedSeeds,1);
 assert.equal(r.rows['identity-terminal-observation'].partialReplay,'divergent');
 assert.equal(r.extraRows['identity-pregame-hold'].terminalObservations,0);
 const pair=r.extraRows['identity-observed-full-history-pair'];
 assert.deepEqual(pair.localOnover,[false,false]);assert.equal(pair.rawReplayEquivalent,false);assert.equal(pair.observedBusinessProjectionEquivalent,true);
 assert.equal(pair.checkpoints.length,4);assert.ok(pair.checkpoints.every(x=>x.rawDigests[0]!==x.rawDigests[1]&&!x.clockEquivalent));
 assert.equal(pair.completeRngValueTapeIndependentlyVerified,false);assert.equal(pair.unknownResultShapes,14);assert.equal(pair.unmappedSwitchReferences,2);
 assert.equal(r.extraRows['browser-scheduler-replay-boundary'].observedHistory,70);
 assert.equal(r.extraRows['external-source-temporal-gate'].mutationsRejected,23);
 for(const k of ['strictAppReplayAccepted','fullGameReplay','identityFiveSeat','ranked','productionReady'])assert.equal(r[k],false);
 assert.equal(r.gate,'HOLD');assert.equal(r.wholeHeroAccepted,0);
});
test('missing or foreign independent supplement pin rejected',()=>{assert.throws(()=>evaluateSupplement(base,priorPin,supplement,undefined,aggregate));assert.throws(()=>evaluateSupplement(base,priorPin,supplement,'f'.repeat(64),aggregate));});
test('original raw aggregate bytes must also match pin and Git blob',()=>assert.throws(()=>evaluateSupplement(base,priorPin,supplement,pin,Buffer.concat([aggregate,Buffer.from(' ')]))));
for(const [name,fn] of [
 ['old failed App evidence cannot be removed',x=>x.rows.splice(0,1)],
 ['old base review pin must match original scope',x=>x.baseManifestSha256='f'.repeat(64)],
 ['foreign upstream ref',x=>x.rows[1].source.commit='f'.repeat(40)],
 ['stale checkout tree',x=>x.rows[2].candidate.checkoutTree='f'.repeat(40)],
 ['duplicate prior CI run',x=>x.rows[0].ci.id=52209231752],
 ['pregame hold cannot be relabeled terminal',x=>x.rows[0].evidence.over=true],
 ['pregame cannot become successful CI',x=>x.rows[0].ci.conclusion='success'],
 ['strict App failure cannot become success',x=>x.rows[1].ci.conclusion='success'],
 ['third failure cannot claim byte equality',x=>x.rows[1].evidence.canonicalByteEquivalent=true],
 ['local false onover cannot be relabeled winner/true',x=>x.rows[1].evidence.nativeLocalOnover=[true,true]],
 ['unknown results cannot disappear',x=>x.rows[1].evidence.unknownResultShapes=0],
 ['unmapped switch references cannot disappear',x=>x.rows[1].evidence.unmappedSwitchReferences=0],
 ['first context divergence cannot become equal context',x=>x.rows[1].evidence.firstRngContextDifference.second[1]='phase'],
 ['physical conservation cannot self-promote',x=>x.rows[1].evidence.physicalConservationProven=true],
 ['clock difference cannot self-promote',x=>x.rows[1].evidence.clockReplay=true],
 ['full RNG tape cannot self-promote through extra field',x=>x.rows[1].evidence.completeRngValueTape=true],
 ['browser replay cannot use wrong baseline trace',x=>x.rows[2].evidence.baselineBlob='f'.repeat(40)],
 ['browser bounded replay cannot self-promote',x=>x.rows[2].evidence.fullMatchAccepted=true],
 ['external gate cannot change native observer source trace',x=>x.rows[3].evidence.sourceTraceBlob='f'.repeat(40)],
 ['external global holds cannot vanish',x=>x.rows[3].evidence.globalHolds=0],
 ['external gate success is not production approval',x=>x.rows[3].evidence.productionEligible=true]
])test(name,()=>assert.throws(()=>mutate(fn)));
for(const [name,rawFn] of [
 ['tampered raw aggregate prior attempt',a=>a.prior[0].terminalGames=0],
 ['raw state disagreement despite reported projection equivalence',a=>a.second.checkpointStates.terminal.zoneCounts.cardPile++],
 ['raw missing onover',a=>delete a.first.nativeTerminalResult],
 ['raw clock observed equal falsely after divergent trace',a=>a.second.checkpointStates.terminal.clock=a.first.checkpointStates.terminal.clock],
 ['raw unknown result mutation',a=>delete a.second.unknownResultKeys.card],
 ['raw strict replay mislabeled',a=>a.admission.strictReplayAccepted=true],
 ['raw history truncation',a=>a.first.allHistoryTruncated=true],
 ['raw changed initial human input',a=>a.second.actions[0].id='something-else']
])test(name,()=>assert.throws(()=>mutate(()=>{},rawFn)));
