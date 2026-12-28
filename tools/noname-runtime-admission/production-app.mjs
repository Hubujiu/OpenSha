// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sha256} from './admission.mjs';
import {evaluateSupplement} from './supplement.mjs';
const eq=(a,b)=>assert.deepEqual(a,b), pos=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const hex40=/^[a-f0-9]{40}$/,hex64=/^[a-f0-9]{64}$/;
const ck40=x=>assert.match(x,hex40),ck64=x=>assert.match(x,hex64);
const keys=(o,k)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));eq(Object.keys(o).sort(),k.split(' ').sort());};
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const scopeOrder=['app-attempt-4-dev-entropy','app-attempt-5-native-timer','app-attempt-6-production-observation','independent-physical-checker'];
function row(r,source,status){
 keys(r,'kind source candidate ci evidence');eq(r.source,source);keys(r.candidate,'head tree checkout checkoutTree');Object.values(r.candidate).forEach(ck40);eq(r.candidate.tree,r.candidate.checkoutTree);
 keys(r.ci,'id job conclusion');pos(r.ci.id);pos(r.ci.job);eq(r.ci.conclusion,status);
}
function early(r,p,build){
 const e=r.evidence;keys(e,build?'smallTapeContractPass productionBuildPassed productionOutputFiles booted terminalFlags reason':'smallTapeContractPass booted terminalFlags reason');
 eq(p.commit,r.candidate.head);eq(p.run,r.ci.id);eq(p.job,r.ci.job);eq(p.conclusion,'failure');pos(e.smallTapeContractPass);eq(p.smallTapeContractPass,e.smallTapeContractPass);
 eq(e.booted,false);eq(e.terminalFlags,0);eq(p.reason,e.reason);
 if(build){eq(e.productionBuildPassed,true);eq(p.productionBuildPassed,true);pos(e.productionOutputFiles);}
 return {state:build?'production-build-observed-native-timer-held-before-boot':'dev-entropy-held-before-boot',smallContractPass:e.smallTapeContractPass,terminalObservations:0,reason:e.reason};
}
function checker(r,prevManifest){
 const e=r.evidence;keys(e,'artifactId artifactSha256 checkerBlob syntheticControls rejected held oldActualGames oldActualCountOnlyCheckpoints oldActualObservedCards oldActualMissingIDs globalVerdict productionEligible');
 pos(e.artifactId);ck64(e.artifactSha256);ck40(e.checkerBlob);for(const k of ['syntheticControls','rejected','held','oldActualGames','oldActualCountOnlyCheckpoints','oldActualObservedCards'])pos(e[k]);
 eq(e.rejected+e.held,e.syntheticControls);eq(e.oldActualCountOnlyCheckpoints,4*e.oldActualGames);eq(e.oldActualMissingIDs,0);eq(e.globalVerdict,'hold');eq(e.productionEligible,false);
 eq(prevManifest.rows.find(x=>x.kind==='identity-observed-full-history-pair').evidence.terminalFlags,e.oldActualGames);
 return {state:'count-only-old-actual-evidence-and-synthetic-physical-negative-controls',syntheticControls:e.syntheticControls,syntheticRejected:e.rejected,syntheticHeld:e.held,oldActualCountOnlyCheckpoints:e.oldActualCountOnlyCheckpoints,globalConservationProven:false};
}
function verifyPhysical(p,v,checkerBlob){
 keys(v,'checkpointCount observedCards observedZones unknownCoverage changedLocations independentUniverseAvailable movementReceipts globalConservationProven checkerBlob');eq(v.checkerBlob,checkerBlob);
 eq(p.schema,'opensha/noname-physical-gate-report/1');eq(p.verdict,'hold');eq(p.productionEligible,false);
 eq(v.checkpointCount,4);eq(p.checkpoints.length,v.checkpointCount);eq(p.transitions.length,v.checkpointCount-1);
 pos(v.observedCards);pos(v.observedZones);pos(v.unknownCoverage);
 p.checkpoints.forEach((c,i)=>{
   eq(c.ordinal,i);eq(c.observedCards,v.observedCards);eq(c.observedZones,v.observedZones);eq(c.expectedZones,v.observedZones);eq(c.missingZones,0);eq(c.unknownCoverage,v.unknownCoverage);
   eq(c.observedPhysicalIdentity,{id:'observed-physical-ids',status:'observed-pass'});
   eq(c.independentUniverseBasis,'unavailable');eq(c.declaredUniverseCount,null);eq(c.universeConsistency,'hold');eq(c.coverageApproved,false);
 });
 p.transitions.forEach((t,i)=>{
   eq([t.beforeOrdinal,t.afterOrdinal],[i,i+1]);eq(t.observedCardsBefore,v.observedCards);eq(t.observedCardsAfter,v.observedCards);eq(t.observedIdentitySetEqual,true);
   eq(t.observedMissingAtAfter,0);eq(t.observedAddedAtAfter,0);eq(t.observedChangedLocations,v.changedLocations[i]);eq(t.declaredUniverseSetEqual,null);
   eq(t.movementReceiptCount,0);eq(t.moveReplay,'hold');eq(t.coverageApproved,false);
 });
 eq(v.changedLocations.length,3);eq(p.checks.map(x=>x.id),['physical-card-uniqueness','physical-zone-conservation','payment-idempotence','authenticated-legal-command-revision','legal-terminal-result','formal-equivalence']);
 assert.ok(p.checks.every(x=>x.status==='hold'));eq(v.independentUniverseAvailable,false);eq(v.movementReceipts,0);eq(v.globalConservationProven,false);
 return {checkpoints:v.checkpointCount,observedCardsPerCheckpoint:v.observedCards,observedZonesPerCheckpoint:v.observedZones,unknownCoverage:v.unknownCoverage,observedAdjacentIdentitySetsEqual:true,changedLocations:v.changedLocations,moveLedgerPresent:false,independentUniverseAvailable:false,globalConservationProven:false,observedUniquenessIsNotGlobalProof:true};
}
function sixth(r,raw,a,checkerEvidence){
 const e=r.evidence;keys(e,'receipt smallTapeContractPass materializedCodeStyleBuildInputs productionOutputFiles originalSourceMediaMaterialized nativeJitComplete seed seatCount phase terminalFlags nativeLocalOnover historyCount historyDigest switchDigest switchCount unmappedInitialSwitches originalUnknownResultFamilies typedUnsupportedCount tapeCount tapeDigest tapeCounts randomCount unknownSourceReads observedPhysical strictReplay extraSameSeedObservation strictReplayAccepted physicalConservationProven productionEligible');
 keys(e.receipt,'ref path blob sha256');ck40(e.receipt.ref);ck40(e.receipt.blob);ck64(e.receipt.sha256);
 eq(e.receipt.path,'docs/tasks/noname/Native-Production-App-Tape-Observation.json');eq(sha256(raw),e.receipt.sha256);eq(gitBlob(raw),e.receipt.blob);
 eq(a.schema,'opensha/noname-production-app-tape-observation/1');eq(a.source.commit,r.source.commit);eq(a.source.tree,r.source.tree);
 eq(a.candidate,{commit:r.candidate.head,tree:r.candidate.tree,run:r.ci.id,job:r.ci.job,conclusion:'failure',smallTapeContractPass:e.smallTapeContractPass});pos(e.smallTapeContractPass);
 eq(a.source.materializedCodeStyleBuildInputs,e.materializedCodeStyleBuildInputs);pos(e.materializedCodeStyleBuildInputs);
 eq(a.source.productionOutputFiles,e.productionOutputFiles);pos(e.productionOutputFiles);eq(a.source.mediaMaterialized,e.originalSourceMediaMaterialized);eq(e.originalSourceMediaMaterialized,0);
 eq(a.admission.nativeJitComplete,false);eq(e.nativeJitComplete,false);pos(e.seed);eq(e.seed,20261228);
 const o=a.observedRecord;eq(o.players.length,e.seatCount);eq(e.seatCount,2);eq(o.booted,true);eq(o.started,true);eq(o.over,true);
 eq(o.phase,e.phase);pos(e.phase);eq(e.terminalFlags,1);eq(o.nativeTerminalResult,e.nativeLocalOnover);eq(e.nativeLocalOnover,true);
 eq(o.actions.map(x=>x.kind),['nativeCharacterButtonClick','nativeMulliganDecline','nativeAutoUIClick']);eq(o.inputHold,null);
 eq(o.allHistory.count,e.historyCount);pos(e.historyCount);eq(o.allHistory.digest,e.historyDigest);ck64(e.historyDigest);eq(o.allHistory.parentUnmapped,0);
 eq(Object.keys(o.allHistory.unknownDetails).length,e.originalUnknownResultFamilies);pos(e.originalUnknownResultFamilies);eq(o.allHistory.unsupportedCount,e.typedUnsupportedCount);eq(e.typedUnsupportedCount,0);
 eq(a.admission.unknownOriginalResultKeyFamilies,e.originalUnknownResultFamilies);eq(a.admission.typedResultUnsupportedCount,e.typedUnsupportedCount);
 eq(o.switches.digest,e.switchDigest);ck64(e.switchDigest);eq(o.switches.unmapped.length,e.unmappedInitialSwitches);pos(e.unmappedInitialSwitches);
 eq(o.switches.unmapped.map(x=>x.ordinal),[1,2]);eq(a.admission.unmappedNativeInitialSwitches,e.unmappedInitialSwitches);
 const tape=o.tapeSummary.tape;eq(tape.count,e.tapeCount);pos(e.tapeCount);eq(tape.digest,e.tapeDigest);ck64(e.tapeDigest);
 eq(tape.counts,e.tapeCounts);eq(Object.values(e.tapeCounts).reduce((a,b)=>a+b,0),e.tapeCount);eq(e.tapeCounts['native-event-switch'],e.switchCount);
 eq(e.tapeCounts['native-input'],3);eq(e.tapeCounts['native-onover'],1);eq(e.tapeCounts['native-checkpoint'],1);
 eq(e.tapeCounts['Math.random'],e.randomCount);eq(o.random.count,e.randomCount);eq(o.tapeSummary.diagnostic.fault,false);
 eq(tape.unknownSourceCount,e.unknownSourceReads);eq(e.unknownSourceReads,0);eq(a.admission.unknownSourceReadCount,0);
 const phys=verifyPhysical(o.physical,e.observedPhysical,checkerEvidence.checkerBlob);eq(a.admission.observedPhysicalIdentitySetsConsistent,true);eq(a.admission.globalConservationProven,false);eq(e.physicalConservationProven,false);
 const strict=a.strictReplay,s=e.strictReplay;keys(s,'terminalFlags phase historyCount firstFaultOrdinal firstFaultKind firstFault diagnosticCount');
 eq(s.terminalFlags,0);eq(strict.booted,true);eq(strict.started,false);eq(strict.over,false);eq(strict.nativeTerminalResult,null);eq(strict.phase,s.phase);eq(s.phase,0);eq(strict.allHistory.count,s.historyCount);pos(s.historyCount);
 eq(a.strictComparison,{over:false,result:null,tapeExact:false,businessExact:false,inputHold:{reason:'source tape fault or install failure'},unknownResults:0,unmappedSwitches:e.unmappedInitialSwitches,firstFault:s.firstFault});
 eq(strict.tapeSummary.error,s.firstFault);eq(s.firstFault,'replay mismatch at '+s.firstFaultOrdinal+' '+s.firstFaultKind+' expectedKind='+s.firstFaultKind);eq(s.firstFaultKind,'fire');pos(s.firstFaultOrdinal);
 eq(strict.tapeSummary.tape,null);eq(strict.tapeSummary.diagnostic.fault,true);eq(strict.tapeSummary.diagnostic.count,s.diagnosticCount);assert.ok(s.firstFaultOrdinal<s.diagnosticCount);
 eq(strict.actions.map(x=>x.kind),['nativeCharacterButtonClick']);
 const extra=a.extraSeedObservation,x=e.extraSameSeedObservation;keys(x,'terminalFlags phase historyCount tapeCount observedRng expectedRng expectedGlobalId observedGlobalId');
 eq(x.terminalFlags,0);eq(extra.booted,true);eq(extra.started,false);eq(extra.over,false);eq(extra.nativeTerminalResult,null);eq(extra.phase,x.phase);eq(x.phase,0);eq(extra.allHistory.count,x.historyCount);pos(x.historyCount);
 eq(extra.tapeSummary.tape.count,x.tapeCount);pos(x.tapeCount);eq(extra.actions.map(v=>v.kind),['nativeCharacterButtonClick']);
 eq(extra.inputHold.reason,'replay mulligan window differs');eq(extra.inputHold.expected.rng,x.expectedRng);eq(extra.inputHold.observed.rng,x.observedRng);assert.notEqual(x.expectedRng,x.observedRng);
 eq(extra.inputHold.expected.globalId,x.expectedGlobalId);eq(extra.inputHold.observed.globalId,x.observedGlobalId);assert.notEqual(x.expectedGlobalId,x.observedGlobalId);
 eq(a.seedComparison.inputHold,extra.inputHold);eq(a.seedComparison.byteEquivalent,false);eq(a.seedComparison.secondOver,false);eq(a.seedComparison.firstEvents,e.historyCount);eq(a.seedComparison.secondEvents,x.historyCount);
 ck64(a.seedComparison.first);ck64(a.seedComparison.second);assert.notEqual(a.seedComparison.first,a.seedComparison.second);
 eq(a.admission.completeProductionNative2SeatMatch,true);eq(a.admission.strictReplayAccepted,false);eq(a.admission.productionEligible,false);eq(e.strictReplayAccepted,false);eq(e.productionEligible,false);
 return {state:'production-code-build-and-one-native-terminal-observed-strict-replay-held',terminalObservations:1,localOnover:true,phase:e.phase,observedHistory:e.historyCount,historyDigest:e.historyDigest,tapeEntries:e.tapeCount,tapeDigest:e.tapeDigest,observedSwitchEntries:e.switchCount,typedResultUnsupportedCount:e.typedUnsupportedCount,originalResultKeyFamilies:e.originalUnknownResultFamilies,unmappedInitialSwitches:e.unmappedInitialSwitches,nativeJitComplete:false,physical:phys,strictReplay:s,extraSameSeedObservation:x,strictReplayAccepted:false,sourceFullModeReplay:false,localOnoverIsNotGlobalWinner:true,sourceAllTapeRawBytesVerified:false,productionEligible:false};
}
export function evaluateProduction(base,basePin,prev,prevPin,oldAggregate,newBytes,newPin,raw){
 const prior=evaluateSupplement(base,basePin,prev,prevPin,oldAggregate);ck64(newPin);eq(sha256(newBytes),newPin);
 const m=JSON.parse(newBytes.toString('utf8'));keys(m,'schema source basePin priorSupplementPin previousCandidate rows');
 eq(m.schema,'opensha-source-runtime-production-app-supplement/1');eq(m.source,prior.source);eq(m.basePin,basePin);eq(m.priorSupplementPin,prevPin);eq(m.previousCandidate,'e605f6782e6797af6e2e7186cf24ad49bf96d3ab');eq(m.rows.map(x=>x.kind),scopeOrder);
 const used=new Set([...Object.values(prior.rows),...Object.values(prior.extraRows)].flatMap(x=>[x.run,x.job]));
 for(const [i,r] of m.rows.entries()){row(r,m.source,i<3?'failure':'success');assert.ok(!used.has(r.ci.id)&&!used.has(r.ci.job));used.add(r.ci.id);used.add(r.ci.job);}
 const a=JSON.parse(raw.toString('utf8'));eq(a.prior.length,2);const [r4,r5,r6,c]=m.rows;
 const scopes=[early(r4,a.prior[0],false),early(r5,a.prior[1],true),sixth(r6,raw,a,c.evidence),checker(c,JSON.parse(prev.toString('utf8')))];
 eq(r5.evidence.productionOutputFiles,r6.evidence.productionOutputFiles);
 const productionRows=Object.fromEntries(m.rows.map((r,i)=>[r.kind,{candidate:r.candidate.head,ci:r.ci.conclusion,run:r.ci.id,job:r.ci.job,...scopes[i]}]));
 return {...prior,productionSupplementPin:newPin,productionRows,appAttemptScopes:prior.appAttemptScopes+3,appAttemptFailures:prior.appAttemptFailures+3,
   observedTerminalFlagsAcrossAppAttempts:prior.observedTerminalFlagsAcrossAppAttempts+scopes[2].terminalObservations,distinctObservedSeeds:1,productionBuildObserved:true,productionNativeTerminalObservations:1,strictAppReplayAccepted:false,fullGameReplay:false,identityFiveSeat:false,ranked:false,productionReady:false,gate:'HOLD'};
}
if(import.meta.main){
 const [base,bp,prev,pp,old,supp,sp,raw,flag]=process.argv.slice(2);
 try{const e=evaluateProduction(readFileSync(base),bp,readFileSync(prev),pp,readFileSync(old),readFileSync(supp),sp,readFileSync(raw));console.log(JSON.stringify(e,null,2));if(flag==='--require-production')process.exitCode=2;else if(flag!==undefined)throw Error('unknown argument');}
 catch(e){console.error('source production supplement rejected:',e.message);process.exitCode=2;}
}
