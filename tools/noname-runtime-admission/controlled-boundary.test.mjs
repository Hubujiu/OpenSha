// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sha256} from './admission.mjs';
import {evaluateControlled} from './controlled-boundary.mjs';
const base=readFileSync(new URL('./reviewed-scopes.json',import.meta.url)),bp=process.env.REVIEWED_SOURCE_RUNTIME_SHA256;
const pair=readFileSync(new URL('./reviewed-supplement.json',import.meta.url)),pp=process.env.REVIEWED_SOURCE_SUPPLEMENT_SHA256;
const prod=readFileSync(new URL('./reviewed-production-app.json',import.meta.url)),pdp=process.env.REVIEWED_SOURCE_PRODUCTION_SHA256;
const scope=readFileSync(new URL('./reviewed-controlled-boundary.json',import.meta.url)),sp=process.env.REVIEWED_SOURCE_CONTROLLED_SHA256;
const old=readFileSync(process.env.IDENTITY_AGGREGATE),newRaw=readFileSync(process.env.PRODUCTION_APP_AGGREGATE),raw=readFileSync(process.env.CONTROLLED_BOUNDARY_AGGREGATE);
for(const p of [bp,pp,pdp,sp])assert.match(p,/^[a-f0-9]{64}$/);
const m=JSON.parse(scope),a=JSON.parse(raw),bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const call=(m=scope,p=sp,r=raw)=>evaluateControlled(base,bp,pair,pp,old,prod,pdp,newRaw,m,p,r);
const mutate=(fn,rawFn)=>{const x=structuredClone(m);fn(x);let b=raw;if(rawFn){const o=structuredClone(a);rawFn(o);b=bytes(o);x.aggregate.sha256=sha256(b);x.aggregate.blob=blob(b);}const s=bytes(x);return call(s,sha256(s),b);};
test('ten actual App failure scopes preserved; bounded onover with pending and six host probes not full replay',()=>{
 const r=call();assert.equal(r.appAttemptScopes,10);assert.equal(r.appAttemptFailures,10);assert.equal(r.observedTerminalFlagsAcrossAppAttempts,6);assert.equal(r.productionNativeTerminalObservations,2);assert.equal(r.distinctObservedSeeds,1);
 const x=r.controlledRecord;assert.equal(x.nativeLocalOnover,false);assert.equal(x.historyCount,341);assert.equal(x.switchCount,673);assert.equal(x.tapeCount,2549);assert.equal(x.unknownStackEntries,47);assert.equal(x.unknownStackRawIndependentlyVerified,false);
 assert.equal(x.boundary.pendingCount,15);assert.equal(x.boundary.applicationCleanup,false);assert.equal(x.nativeRafSchedules,0);assert.deepEqual(x.nativeMicrotask,[1,1]);assert.equal(x.strictReplay.firstFaultOrdinal,74);assert.equal(x.extraSameSeed.terminalObservations,0);assert.equal(x.extraSameSeed.initialCardFacesIndependentlyVerified,false);
 assert.deepEqual(x.physical.changedLocations,[0,3,20]);assert.equal(x.physical.globalConservationProven,false);assert.equal(r.boundedHostScopes.length,6);
 assert.ok(r.boundedHostScopes.every(y=>!y.fullAppAccepted));assert.equal(r.boundedGlueOnly,true);
 for(const k of ['strictAppReplayAccepted','fullGameReplay','identityFiveSeat','ranked','productionReady'])assert.equal(r[k],false);
 assert.equal(r.gate,'HOLD');assert.equal(r.wholeHeroAccepted,0);
});
test('external pin and raw aggregate independently bound',()=>{assert.throws(()=>call(scope,'f'.repeat(64)));assert.throws(()=>call(scope,sp,Buffer.concat([raw,Buffer.from(' ')])));});
for(const [name,fn] of [
 ['seventh failed App cannot disappear',z=>z.app.splice(0,1)],
 ['copy old base pin wrong',z=>z.pins.production='f'.repeat(64)],
 ['eighth preboot cannot become terminal',z=>z.app[1].terminalObservations=1],
 ['ninth setup failure cannot become App success',z=>z.app[2].ci.status='success'],
 ['tenth controlled record cannot make CI success',z=>z.app[3].ci.status='success'],
 ['glue-only cannot admit app',z=>z.glue.fullAppAccepted=true],
 ['observed local result not global winner',z=>z.record.perspective.resultKind='global-winner'],
 ['raw unknown stack cannot be evaded',z=>z.record.unknownStackCount=0],
 ['raw unknown stack digest cannot be fabricated',z=>z.record.rawStackDigest='f'.repeat(64)],
 ['pending cannot be omitted',z=>z.record.boundary.pendingCount=0],
 ['pending onover cannot claim cleanup',z=>z.record.boundary.applicationCleanup=true],
 ['RAF source fixture not actual App invocation',z=>z.record.nativeRafSchedules=9],
 ['same seat scope cannot become five',z=>z.record.seats=5],
 ['actual phase strict fault not source success',z=>z.record.strict.terminalObservations=1],
 ['unknown replay import order cannot be normalized',z=>z.record.strict.firstFaultOrdinal=0],
 ['extra same-seed initial state mismatch cannot be equal',z=>z.record.extra.initialDifference.secondDigest=z.record.extra.initialDifference.firstDigest],
 ['global physical ledger cannot be invented',z=>z.record.physical.moveLedgerPresent=true],
 ['ordinary source timer proof cannot admit full App',z=>z.host[0].fullAppAccepted=true],
 ['source bounded pending cannot claim cleanup',z=>z.host[2].proof.applicationCleanup=true],
 ['wrong native microtask helper blob',z=>z.host[3].proof.helperBlob='f'.repeat(40)],
 ['wrong source RAF helper blob',z=>z.host[4].proof.helperBlob='f'.repeat(40)],
 ['lexical fixture cannot claim actual full dist',z=>z.host[5].proof.actualFullDistVerified=true],
 ['tenth source receipt cannot self-admit',z=>z.record.productionReady=true]
])test(name,()=>assert.throws(()=>mutate(fn)));
for(const [name,fn] of [
 ['raw prior attempt omitted',v=>v.prior.pop()],
 ['raw unknown stack omitted',v=>v.observedRecord.tapeSummary.tape.unknownStackEntryCount=0],
 ['raw onover pending erased',v=>v.observedRecord.tapeSummary.tape.boundary.pending.timers.pop()],
 ['raw physical full coverage falsely approved',v=>v.observedRecord.physical.checkpoints[0].coverageApproved=true],
 ['raw strict replay falsely claimed',v=>v.admission.strictReplayAccepted=true],
 ['raw initial state mismatch erased',v=>v.extraSeedObservation.observedStates.initial.digest=v.observedRecord.observedStates.initial.digest],
 ['raw bootstrap sentinel witness forged',v=>v.observedRecord.switches.bootstrapRootWitness.exactTransition=false],
 ['raw typed unsupported omitted',v=>v.observedRecord.allHistory.unsupportedCount=1],
 ['raw seed observation falsely marked equivalent',v=>v.seedComparison.byteEquivalent=true],
 ['raw record falsely marked full runtime',v=>v.admission.fullRuntimeAccepted=true]
])test(name,()=>assert.throws(()=>mutate(()=>{},fn)));
