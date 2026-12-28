// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sha256} from './admission.mjs';
import {evaluateProduction} from './production-app.mjs';
const eq=(a,b)=>assert.deepEqual(a,b), ck40=v=>assert.match(v,/^[a-f0-9]{40}$/), ck64=v=>assert.match(v,/^[a-f0-9]{64}$/);
const pos=v=>assert.ok(Number.isSafeInteger(v)&&v>0), keys=(o,k)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));eq(Object.keys(o).sort(),k.split(' ').sort());};
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
function checkCandidate(c){keys(c,'head tree checkout checkoutTree');Object.values(c).forEach(ck40);eq(c.tree,c.checkoutTree);}
function run(p,status,used){keys(p,'run job status');eq(p.status,status);pos(p.run);pos(p.job);for(const v of [p.run,p.job]){assert.ok(!used.has(v));used.add(v);}}
const observedTerminal='actual-production-bounded-record-replay-failure';
const stages=['glue-before-production','actual-preboot-native-interval','production-built-configuration-before-app',observedTerminal];
function physical(o,e){
 keys(e,'checkpoints observedCards observedZones unknownCoverage changedLocations moveLedgerPresent globalConservationProven');
 eq(o.schema,'opensha/noname-physical-gate-report/1');eq(o.verdict,'hold');eq(o.productionEligible,false);eq(e.checkpoints,4);eq(o.checkpoints.length,e.checkpoints);eq(o.transitions.length,e.checkpoints-1);
 for(const [i,x] of o.checkpoints.entries()){eq(x.ordinal,i);eq(x.observedCards,e.observedCards);eq(x.observedZones,e.observedZones);eq(x.expectedZones,e.observedZones);eq(x.missingZones,0);eq(x.unknownCoverage,e.unknownCoverage);eq(x.observedPhysicalIdentity,{id:'observed-physical-ids',status:'observed-pass'});eq(x.universeConsistency,'hold');eq(x.independentUniverseBasis,'unavailable');eq(x.declaredUniverseCount,null);eq(x.coverageApproved,false);}
 for(const [i,x] of o.transitions.entries()){eq([x.beforeOrdinal,x.afterOrdinal],[i,i+1]);eq(x.observedCardsBefore,e.observedCards);eq(x.observedCardsAfter,e.observedCards);eq(x.observedIdentitySetEqual,true);eq(x.observedMissingAtAfter,0);eq(x.observedAddedAtAfter,0);eq(x.observedChangedLocations,e.changedLocations[i]);eq(x.declaredUniverseSetEqual,null);eq(x.movementReceiptCount,0);eq(x.moveReplay,'hold');eq(x.coverageApproved,false);}
 eq(o.checks.length,6);assert.ok(o.checks.every(x=>x.status==='hold'));pos(e.unknownCoverage);eq(e.moveLedgerPresent,false);eq(e.globalConservationProven,false);
 return {...e,observedAdjacentIdentitySetsEqual:true,globalConservationProven:false};
}
function verifyRecord(a,m){
 const e=m.record, o=a.observedRecord, s=a.strictReplay, x=a.extraSeedObservation, t=o.tapeSummary.tape, b=t.boundary;
 keys(e,'mode seats seed nodeChecks browserGlueChecks productionFiles phase onoverLocal perspective historyCount historyDigest switchCount switchDigest originalResultFamilies typedUnsupported unmappedSwitches bootstrapRootWitness tapeCount tapeDigest tapeCounts rawStackDigest unknownStackCount unknownSourceReads boundary nativeMicrotaskSchedules nativeMicrotaskFires nativeRafSchedules physical strict extra helpers fullStrictAccepted productionReady');
 eq(e.mode,'identity');eq(e.seats,2);eq(e.seed,20261228);eq(a.source.productionFiles,e.productionFiles);eq(a.source.mediaMaterialized,0);
 eq(a.candidate.nodeContractPassed,e.nodeChecks);eq(a.candidate.controlledChromeGluePassed,e.browserGlueChecks);pos(e.nodeChecks);pos(e.browserGlueChecks);
 eq(o.booted,true);eq(o.started,true);eq(o.over,true);eq(o.nativeLocalResult,e.onoverLocal);eq(e.onoverLocal,false);eq(o.phase,e.phase);eq(o.players.length,e.seats);
 eq(o.perspective,e.perspective);eq(e.perspective,{mode:'identity',perspectiveSeat:'0',identity:'fan',resultKind:'local-boolean'});eq(o.actions.map(q=>q.kind),['nativeCharacterButtonClick','nativeMulliganDecline','nativeAutoUIClick']);eq(o.inputHold,null);
 eq(o.allHistory.count,e.historyCount);pos(e.historyCount);eq(o.allHistory.digest,e.historyDigest);ck64(e.historyDigest);
 eq(o.allHistory.truncated,false);eq(o.allHistory.error,null);eq(o.allHistory.parentUnmapped,0);eq(Object.keys(o.allHistory.originalUnknownKeyFamilies).length,e.originalResultFamilies);eq(Object.keys(o.allHistory.typedUnknownDetails).length,e.originalResultFamilies);eq(o.allHistory.unsupportedCount,e.typedUnsupported);eq(e.typedUnsupported,0);
 eq(o.switches.digest,e.switchDigest);ck64(e.switchDigest);eq(o.switches.unmapped.length,e.unmappedSwitches);eq(e.unmappedSwitches,0);eq(o.switches.bootstrapRootWitness,e.bootstrapRootWitness);eq(e.bootstrapRootWitness,{source:'initialGameEvent()',nativeRoot:true,finished:true,unstarted:true,firstAnnouncement:1,exactTransition:true});
 eq(t.count,e.tapeCount);eq(t.digest,e.tapeDigest);ck64(e.tapeDigest);eq(t.counts,e.tapeCounts);eq(Object.values(e.tapeCounts).reduce((x,y)=>x+y,0),e.tapeCount);
 eq(e.tapeCounts['native-event-switch'],e.switchCount);eq(e.tapeCounts['native-onover'],1);eq(e.tapeCounts['native-input'],3);eq(e.tapeCounts['native-checkpoint'],1);
 eq(t.rawStackDigest,e.rawStackDigest);ck64(e.rawStackDigest);eq(t.unknownStackEntryCount,e.unknownStackCount);pos(e.unknownStackCount);eq(t.unknownSourceCount,e.unknownSourceReads);eq(e.unknownSourceReads,0);
 eq(t.counts['host-microtask-schedule'],e.nativeMicrotaskSchedules);eq(t.counts['host-microtask-fire'],e.nativeMicrotaskFires);eq(e.nativeMicrotaskSchedules,1);eq(e.nativeMicrotaskFires,1);
 eq(e.nativeRafSchedules,0);assert.ok(!Object.keys(t.counts).some(k=>/raf|frame/i.test(k)));
 keys(e.boundary,'kind localResult pendingCount pendingDigest intervals timeouts microtaskPending rafPending applicationCleanup fullRuntimeAccepted');
 eq(e.boundary.kind,'native-onover');eq(b.kind,e.boundary.kind);eq(b.localResult,e.onoverLocal);eq(e.boundary.localResult,e.onoverLocal);eq(b.pendingCount,e.boundary.pendingCount);eq(b.pendingDigest,e.boundary.pendingDigest);ck64(e.boundary.pendingDigest);
 eq(b.pending.timers.filter(q=>q.api==='setInterval').length,e.boundary.intervals);eq(b.pending.timers.filter(q=>q.api==='setTimeout').length,e.boundary.timeouts);eq(b.pending.timers.length,e.boundary.intervals+e.boundary.timeouts);eq(b.pending.microtasks.length,e.boundary.microtaskPending);eq(b.pending.frames.length,e.boundary.rafPending);eq(b.pendingCount,b.pending.timers.length+b.pending.microtasks.length+b.pending.frames.length);
 eq(b.applicationCleanup,false);eq(b.fullRuntimeAccepted,false);eq(e.boundary.applicationCleanup,false);eq(e.boundary.fullRuntimeAccepted,false);
 const p=physical(o.physical,e.physical);
 keys(e.strict,'firstFault firstFaultOrdinal booted terminalObservations historyCount unmappedSwitches');
 eq(e.strict.booted,false);eq(s.booted,false);eq(s.started,false);eq(s.over,false);eq(s.nativeLocalResult,null);eq(e.strict.terminalObservations,0);
 eq(s.allHistory.count,e.strict.historyCount);eq(e.strict.historyCount,0);eq(s.switches.unmapped.length,e.strict.unmappedSwitches);pos(e.strict.unmappedSwitches);
 eq(a.strictComparison,{boundedTerminalExact:false,applicationCleanup:false,fullRuntimeAccepted:false,over:false,result:null,tapeExact:false,businessExact:false,inputHold:{reason:'source tape fault or install failure'},unknownResults:0,unmappedSwitches:e.strict.unmappedSwitches,firstFault:e.strict.firstFault});
 eq(s.tapeSummary.error,e.strict.firstFault);eq(s.tapeSummary.tape,null);eq(s.tapeSummary.diagnostic.fault,true);eq(s.tapeSummary.diagnostic.count,e.strict.firstFaultOrdinal);assert.match(e.strict.firstFault,new RegExp('^source call order mismatch at '+e.strict.firstFaultOrdinal+' Math\\.random'));
 keys(e.extra,'terminalObservations phase historyCount tapeDiagnosticCount tapeError inputHold initialDifference firstSemanticRngDifference');
 eq(e.extra.terminalObservations,0);eq(x.over,false);eq(x.nativeLocalResult,null);eq(x.booted,true);eq(x.started,true);eq(x.phase,e.extra.phase);eq(x.allHistory.count,e.extra.historyCount);pos(e.extra.historyCount);
 eq(x.actions.map(q=>q.kind),['nativeCharacterButtonClick','nativeMulliganDecline']);eq(x.tapeSummary.diagnostic.count,e.extra.tapeDiagnosticCount);eq(x.tapeSummary.error,e.extra.tapeError);eq(x.inputHold,e.extra.inputHold);eq(a.seedComparison.inputHold,e.extra.inputHold);eq(e.extra.inputHold.reason,'replay auto window differs');assert.notDeepEqual(e.extra.inputHold.expected,e.extra.inputHold.observed);
 eq(a.seedComparison.differences.initial,e.extra.initialDifference);eq(a.seedComparison.firstSemanticRngDifference,e.extra.firstSemanticRngDifference);
 for(const v of [e.extra.initialDifference,e.extra.firstSemanticRngDifference]){ck64(v.firstDigest);ck64(v.secondDigest);assert.notEqual(v.firstDigest,v.secondDigest);}
 assert.notEqual(o.observedStates.initial.digest,x.observedStates.initial.digest);eq(e.extra.initialDifference.path,'/players/0/zones/h/0/name'); /* Raw card faces are not exported in this reviewed aggregate. */ eq(a.seedComparison.byteEquivalent,false);eq(a.seedComparison.secondOver,false);
 eq(a.helpers,e.helpers);keys(e.helpers,'timer microtask raf');for(const v of Object.values(e.helpers)){keys(v,'commit blob');ck40(v.commit);ck40(v.blob);}
 const d=a.admission;eq(d.nativeProductionTwoSeatBoundedRecord,true);eq(d.strictReplayAccepted,false);eq(d.applicationCleanupObserved,false);eq(d.fullRuntimeAccepted,false);eq(d.physicalConservationProven,false);eq(d.unknownReadSourceCount,e.unknownSourceReads);eq(d.unknownStackEntryCount,e.unknownStackCount);eq(d.nativeOriginRootMapped,true);eq(d.typedResultUnsupportedCount,0);eq(d.pendingObservedCount,e.boundary.pendingCount);
 eq(e.fullStrictAccepted,false);eq(e.productionReady,false);
 return {state:observedTerminal,terminalObservations:1,nativeLocalOnover:e.onoverLocal,perspective:e.perspective,historyCount:e.historyCount,switchCount:e.switchCount,tapeCount:e.tapeCount,unknownStackEntries:e.unknownStackCount,unknownStackRawIndependentlyVerified:false,initialSentinelRootMapped:true,typedUnsupportedCount:e.typedUnsupported,boundary:e.boundary,nativeMicrotask:[1,1],nativeRafSchedules:0,physical:p,strictReplay:e.strict,extraSameSeed:{terminalObservations:0,phase:e.extra.phase,historyCount:e.extra.historyCount,inputMismatch:e.extra.inputHold.reason,initialStateDiff:e.extra.initialDifference,initialCardFacesIndependentlyVerified:false},strictReplayAccepted:false,applicationCleanup:false,productionReady:false};
}
function hostScopes(m,used){
 const order=['native-timer','native-interval','bounded-pending','microtask-fifo','native-raf','resolver-lexical'];
 eq(m.host.map(x=>x.kind),order);eq(m.host.map(x=>x.pr),[193,195,196,197,198,199]);
 for(const s of m.host){
   keys(s,'pr kind candidate ci proof fullAppAccepted');checkCandidate(s.candidate);run(s.ci,'success',used);eq(s.fullAppAccepted,false);
   const p=s.proof;
   const layouts={
    'native-timer':'digest entries schedules fires cancels negative',
    'native-interval':'digest entries schedules fires intervalFires cancels negative',
    'bounded-pending':'digest entries stopOrdinal pending token handle occurrence prefixNegative strictNegative applicationCleanup helperBlob',
    'microtask-fifo':'digest schedules fires negative helperBlob receipt',
    'native-raf':'artifactId artifactSha256 schedules fires cancels frameGroups browserNegative sourceNegative helperBlob',
    'resolver-lexical':'digest entries actualResolver staticNegative browserNegative generatedWrapperSha256 actualFullDistVerified'
   };
   keys(p,layouts[s.kind]);for(const [k,v] of Object.entries(p)){if(typeof v==='number')pos(v);else if(['digest','artifactSha256','generatedWrapperSha256'].includes(k))ck64(v);else if(k==='helperBlob')ck40(v);}
   if(s.kind==='bounded-pending'){eq(p.stopOrdinal,p.entries-1);eq(p.applicationCleanup,false);eq(p.helperBlob,m.record.helpers.timer.blob);eq(s.candidate.head,m.record.helpers.timer.commit);}
   if(s.kind==='microtask-fifo'){eq(p.schedules,p.fires);eq(p.helperBlob,m.record.helpers.microtask.blob);keys(p.receipt,'ref path blob sha256');ck40(p.receipt.ref);ck40(p.receipt.blob);ck64(p.receipt.sha256);}
   if(s.kind==='native-raf'){eq(p.schedules,p.fires+p.cancels);eq(p.helperBlob,m.record.helpers.raf.blob);eq(s.candidate.head,m.record.helpers.raf.commit);}
   if(s.kind==='resolver-lexical')eq(p.actualFullDistVerified,false);
 }
 return m.host.map(s=>({pr:s.pr,kind:s.kind,run:s.ci.run,job:s.ci.job,state:'independent-bounded-host-scope-observed',fullAppAccepted:false}));
}
export function evaluateControlled(base,bp,pair,pp,old,prod,pdp,newRaw,scopeBytes,scopePin,raw){
 const prior=evaluateProduction(base,bp,pair,pp,old,prod,pdp,newRaw);ck64(scopePin);eq(sha256(scopeBytes),scopePin);const m=JSON.parse(scopeBytes.toString('utf8'));
 keys(m,'schema source priorHead pins aggregate app glue record host');eq(m.schema,'opensha-source-runtime-controlled-boundary-supplement/1');eq(m.source,prior.source);eq(m.priorHead,'1253dd90316b556e19290ba5143a3a69ecbc3f91');eq(m.pins,{base:bp,pair:pp,production:pdp});
 keys(m.aggregate,'ref tree path blob sha256');ck40(m.aggregate.ref);ck40(m.aggregate.tree);ck40(m.aggregate.blob);ck64(m.aggregate.sha256);eq(m.aggregate.path,'docs/tasks/noname/Native-Controlled-Production-Boundary-Observation.json');
 eq(sha256(raw),m.aggregate.sha256);eq(gitBlob(raw),m.aggregate.blob);const a=JSON.parse(raw.toString('utf8'));eq(a.schema,'opensha/noname-controlled-production-boundary-observation/1');eq(a.source.commit,m.source.commit);eq(a.source.tree,m.source.tree);
 const used=new Set([...Object.values(prior.rows),...Object.values(prior.extraRows),...Object.values(prior.productionRows)].flatMap(x=>[x.run,x.job]));
 eq(m.app.map(x=>x.n),[7,8,9,10]);eq(m.app.map(x=>x.stage),stages);eq(a.prior.length,4);
 for(const [i,r] of m.app.entries()){
   keys(r,'n candidate ci stage reason terminalObservations');checkCandidate(r.candidate);run(r.ci,'failure',used);
   if(i<3){const o=a.prior[[0,1,3][i]];eq(r.terminalObservations,0);eq(r.candidate.head,o.candidate);eq(r.ci.run,o.run);eq(r.ci.job,o.job);eq(o.conclusion,'failure');eq(r.reason,o.reason);}
   else{eq(r.terminalObservations,1);eq(r.candidate.head,a.candidate.commit);eq(r.candidate.tree,a.candidate.tree);eq(r.ci.run,a.candidate.run);eq(r.ci.job,a.candidate.job);eq(a.candidate.conclusion,'failure');}
 }
 keys(m.glue,'candidate ci nodeChecks browserChecks fullAppAccepted');checkCandidate(m.glue.candidate);run(m.glue.ci,'success',used);eq(m.glue.candidate.head,a.prior[2].candidate);eq(m.glue.ci.run,a.prior[2].run);eq(m.glue.ci.job,a.prior[2].job);eq(a.prior[2].conclusion,'success');eq(m.glue.nodeChecks,7);eq(m.glue.browserChecks,6);eq(m.glue.fullAppAccepted,false);eq(m.glue.candidate.head,m.app[2].candidate.head);
 const record=verifyRecord(a,m),host=hostScopes(m,used);
 return {...prior,controlledScopePin:scopePin,controlledAppRows:m.app.map(q=>({n:q.n,candidate:q.candidate.head,run:q.ci.run,job:q.ci.job,ci:q.ci.status,stage:q.stage,terminalObservations:q.terminalObservations})),boundedGlueOnly:true,controlledRecord:record,boundedHostScopes:host,appAttemptScopes:prior.appAttemptScopes+4,appAttemptFailures:prior.appAttemptFailures+4,observedTerminalFlagsAcrossAppAttempts:prior.observedTerminalFlagsAcrossAppAttempts+1,distinctObservedSeeds:1,productionNativeTerminalObservations:prior.productionNativeTerminalObservations+1,strictAppReplayAccepted:false,fullGameReplay:false,identityFiveSeat:false,ranked:false,productionReady:false,gate:'HOLD'};
}
if(import.meta.main){
 const [base,bp,pair,pp,old,prod,pdp,newRaw,scope,sp,raw,flag]=process.argv.slice(2);
 try{const e=evaluateControlled(readFileSync(base),bp,readFileSync(pair),pp,readFileSync(old),readFileSync(prod),pdp,readFileSync(newRaw),readFileSync(scope),sp,readFileSync(raw));console.log(JSON.stringify(e,null,2));if(flag==='--require-production')process.exitCode=2;else if(flag!==undefined)throw Error('unknown argument');}
 catch(e){console.error('controlled-boundary scope rejected:',e.message);process.exitCode=2;}
}
