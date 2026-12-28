// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sha256} from './admission.mjs';
import {evaluateProduction} from './production-app.mjs';
const base=readFileSync(new URL('./reviewed-scopes.json',import.meta.url)),bp=process.env.REVIEWED_SOURCE_RUNTIME_SHA256;
const prev=readFileSync(new URL('./reviewed-supplement.json',import.meta.url)),pp=process.env.REVIEWED_SOURCE_SUPPLEMENT_SHA256;
const prod=readFileSync(new URL('./reviewed-production-app.json',import.meta.url)),pin=process.env.REVIEWED_SOURCE_PRODUCTION_SHA256;
const old=readFileSync(process.env.IDENTITY_AGGREGATE),raw=readFileSync(process.env.PRODUCTION_APP_AGGREGATE);
for(const p of [bp,pp,pin])assert.match(p,/^[a-f0-9]{64}$/);
const p=JSON.parse(prod),a=JSON.parse(raw),bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const call=(n=prod,np=pin,r=raw)=>evaluateProduction(base,bp,prev,pp,old,n,np,r);
const mutate=(fn,rawFn)=>{const x=structuredClone(p);fn(x);let rb=raw;if(rawFn){const y=structuredClone(a);rawFn(y);rb=bytes(y);x.rows[2].evidence.receipt.sha256=sha256(rb);x.rows[2].evidence.receipt.blob=blob(rb);}const n=bytes(x);return call(n,sha256(n),rb);};
test('actual six failed App attempts, one production-built native terminal observed, strict replay and physical global hold',()=>{
 const r=call();assert.equal(r.appAttemptScopes,6);assert.equal(r.appAttemptFailures,6);assert.equal(r.observedTerminalFlagsAcrossAppAttempts,5);assert.equal(r.distinctObservedSeeds,1);assert.equal(r.productionNativeTerminalObservations,1);
 assert.equal(r.productionRows['app-attempt-4-dev-entropy'].terminalObservations,0);assert.equal(r.productionRows['app-attempt-5-native-timer'].terminalObservations,0);
 const o=r.productionRows['app-attempt-6-production-observation'];assert.equal(o.localOnover,true);assert.equal(o.phase,22);assert.equal(o.observedHistory,1813);assert.equal(o.tapeEntries,9815);assert.equal(o.observedSwitchEntries,3621);
 assert.equal(o.originalResultKeyFamilies,14);assert.equal(o.typedResultUnsupportedCount,0);assert.equal(o.unmappedInitialSwitches,2);assert.equal(o.nativeJitComplete,false);assert.equal(o.sourceAllTapeRawBytesVerified,false);
 assert.deepEqual(o.physical.changedLocations,[0,5,76]);assert.equal(o.physical.observedCardsPerCheckpoint,161);assert.equal(o.physical.observedZonesPerCheckpoint,14);
 assert.equal(o.physical.moveLedgerPresent,false);assert.equal(o.physical.globalConservationProven,false);
 assert.equal(o.strictReplay.firstFaultOrdinal,767);assert.equal(o.strictReplay.diagnosticCount,770);assert.equal(o.extraSameSeedObservation.observedRng,679);assert.equal(o.extraSameSeedObservation.expectedRng,713);
 assert.equal(r.productionRows['independent-physical-checker'].syntheticRejected,22);
 for(const k of ['strictAppReplayAccepted','fullGameReplay','identityFiveSeat','ranked','productionReady'])assert.equal(r[k],false);
 assert.equal(r.gate,'HOLD');assert.equal(r.wholeHeroAccepted,0);
});
test('external pin and raw aggregate bytes immutable',()=>{assert.throws(()=>call(prod,'f'.repeat(64)));assert.throws(()=>call(prod,pin,Buffer.concat([raw,Buffer.from(' ')])));});
for(const [name,fn] of [
 ['previous source evidence cannot be replaced',x=>x.previousCandidate='f'.repeat(40)],
 ['supplement digest must match prior',x=>x.priorSupplementPin='f'.repeat(64)],
 ['fourth failure cannot disappear',x=>x.rows.splice(0,1)],
 ['duplicate CI prior',x=>x.rows[0].ci.id=52210827814],
 ['wrong exact tree',x=>x.rows[2].candidate.tree='f'.repeat(40)],
 ['fourth preboot cannot become game',x=>x.rows[0].evidence.booted=true],
 ['fifth build success not a completed match',x=>x.rows[1].evidence.terminalFlags=1],
 ['sixth strict failure not CI success',x=>x.rows[2].ci.conclusion='success'],
 ['sixth local onover not global winner',x=>x.rows[2].evidence.nativeLocalOnover=false],
 ['raw typed families not silently removed',x=>x.rows[2].evidence.originalUnknownResultFamilies=0],
 ['unmapped initial references not silently removed',x=>x.rows[2].evidence.unmappedInitialSwitches=0],
 ['source JIT cannot become complete',x=>x.rows[2].evidence.nativeJitComplete=true],
 ['tape counts wrong',x=>x.rows[2].evidence.tapeCounts.fire++],
 ['strict first fault not later diagnostic count',x=>x.rows[2].evidence.strictReplay.firstFaultOrdinal=770],
 ['strict replay cannot become terminal',x=>x.rows[2].evidence.strictReplay.terminalFlags=1],
 ['extra divergent input window cannot be forced',x=>x.rows[2].evidence.extraSameSeedObservation.expectedRng=679],
 ['physical checker exact source blob cannot be forged',x=>x.rows[3].evidence.checkerBlob='f'.repeat(40)],
 ['observed physical counts do not confer complete universe',x=>x.rows[2].evidence.observedPhysical.independentUniverseAvailable=true],
 ['movement ledger cannot be invented',x=>x.rows[2].evidence.observedPhysical.movementReceipts=1],
 ['conservation cannot self-promote',x=>x.rows[2].evidence.physicalConservationProven=true],
 ['independent physical synthetic result not production',x=>x.rows[3].evidence.productionEligible=true],
 ['new synthetic count not silently expanded',x=>x.rows[3].evidence.syntheticControls++],
 ['full strict replay not self-promoted',x=>x.rows[2].evidence.strictReplayAccepted=true]
])test(name,()=>assert.throws(()=>mutate(fn)));
for(const [name,fn] of [
 ['raw prior production build false',x=>x.prior[1].productionBuildPassed=false],
 ['raw terminal local result omitted',x=>delete x.observedRecord.nativeTerminalResult],
 ['raw source switch lost',x=>x.observedRecord.switches.unmapped.pop()],
 ['raw tape history counts inconsistent',x=>x.observedRecord.tapeSummary.tape.counts['native-event-switch']--],
 ['raw physical missing checkpoint',x=>x.observedRecord.physical.checkpoints.pop()],
 ['raw physical coverage unknown cannot self-promote',x=>x.observedRecord.physical.checkpoints[0].coverageApproved=true],
 ['raw observed set change cannot claim equal',x=>x.observedRecord.physical.transitions[1].observedIdentitySetEqual=false],
 ['raw missing formal status',x=>x.observedRecord.physical.checks.pop()],
 ['raw strict declared successful',x=>x.admission.strictReplayAccepted=true],
 ['raw extra same seed over fabricated',x=>x.extraSeedObservation.over=true]
])test(name,()=>assert.throws(()=>mutate(()=>{},fn)));
