// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {evaluate,sha256} from './admission.mjs';
const hex40=/^[0-9a-f]{40}$/,hex64=/^[0-9a-f]{64}$/;
const eq=(a,b)=>assert.deepEqual(a,b);
const keys=(o,k)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));eq(Object.keys(o).sort(),k.split(' ').sort());};
const pos=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const ck40=n=>assert.match(n,hex40),ck64=n=>assert.match(n,hex64);
const h=o=>sha256(Buffer.from(JSON.stringify(o)));
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const scopeOrder=['identity-pregame-hold','identity-observed-full-history-pair','browser-scheduler-replay-boundary','external-source-temporal-gate'];
function row(r,source,expected){
 keys(r,'kind source candidate ci evidence');eq(r.source,source);
 keys(r.candidate,'head tree checkout checkoutTree');Object.values(r.candidate).forEach(ck40);eq(r.candidate.tree,r.candidate.checkoutTree);
 keys(r.ci,'id job conclusion');pos(r.ci.id);pos(r.ci.job);eq(r.ci.conclusion,expected);
}
function checkPregame(r){
 const e=r.evidence;keys(e,'exitCode mode seats seed booted started over terminalResult active phase historyCount actualUseCard historyTruncated hold');
 eq(e.exitCode,2);eq(e.mode,'identity');eq(e.seats,2);pos(e.seed);eq(e.booted,true);eq(e.started,false);eq(e.over,false);eq(e.terminalResult,null);
 eq(e.active,'gameDraw');eq(e.phase,0);pos(e.historyCount);eq(e.actualUseCard,false);eq(e.historyTruncated,false);eq(e.hold,'native mulligan human choice not handled');
 return {state:'pregame-held',terminalObservations:0,historyCount:e.historyCount,reason:e.hold};
}
function checkPair(r,raw,baseRow,pregame){
 const e=r.evidence;keys(e,'exitCode receipt mode seats seed terminalFlags nativeLocalOnover observedHistory historyDigest switchDigest unknownResultShapes unmappedSwitchReferences rngCount rngFinalState firstRngContextDifference strictTraceDigests canonicalByteEquivalent observedBusinessProjectionEquivalent normalizedCheckpointCount clockReplay physicalConservationProven');
 eq(e.exitCode,3);keys(e.receipt,'ref path blob sha256');ck40(e.receipt.ref);ck40(e.receipt.blob);ck64(e.receipt.sha256);eq(e.receipt.path,'docs/tasks/noname/Native-Identity-Two-Seat-Actual-Observation.json');
 eq(sha256(raw),e.receipt.sha256);eq(blob(raw),e.receipt.blob);
 const a=JSON.parse(raw.toString('utf8'));eq(a.schema,'opensha/noname-full-app-observation/1');eq(a.source.commit,r.source.commit);eq(a.source.tree,r.source.tree);eq(a.source.mediaMaterialized,0);
 eq(a.candidate,{commit:r.candidate.head,tree:r.candidate.tree,run:r.ci.id,job:r.ci.job,conclusion:r.ci.conclusion});
 eq(a.prior.length,2);eq(a.prior[0].candidate,baseRow.candidate);eq(a.prior[0].run,baseRow.run);eq(a.prior[0].job,baseRow.job);eq(a.prior[0].conclusion,'failure');eq(a.prior[0].terminalGames,2);
 eq(a.prior[1].candidate,pregame.candidate.head);eq(a.prior[1].run,pregame.ci.id);eq(a.prior[1].job,pregame.ci.job);eq(a.prior[1].conclusion,'failure');eq(a.prior[1].terminalGames,0);
 eq(e.mode,'identity/normal');eq(e.seats,2);pos(e.seed);eq(a.mode,e.mode);eq(a.seatCount,e.seats);eq(a.seed,e.seed);
 eq(e.terminalFlags,2);eq(a.admission.native2SeatTerminalCompleted,true);eq(a.comparison.secondOver,true);
 eq(e.nativeLocalOnover,[false,false]);eq([a.first.nativeTerminalResult,a.second.nativeTerminalResult],e.nativeLocalOnover);
 const pair=[a.first,a.second];eq(a.first.actions,a.second.actions);eq(a.first.actions.map(x=>x.kind),['nativeCharacterButtonClick','nativeMulliganDecline','nativeAutoUIClick']);
 eq(pair.map(x=>x.allHistoryCount),e.observedHistory);e.observedHistory.forEach(pos);eq(e.observedHistory[0],e.observedHistory[1]);
 ck64(e.historyDigest);ck64(e.switchDigest);pos(e.unknownResultShapes);pos(e.unmappedSwitchReferences);
 eq(a.admission.unknownResultShapeCount,e.unknownResultShapes);eq(a.admission.unmappedNativeSwitchReferences,e.unmappedSwitchReferences);
 eq(a.first.unknownResultKeys,a.second.unknownResultKeys);
 for(const t of pair){eq(t.allHistoryDigest,e.historyDigest);eq(t.nativeSwitchDigest,e.switchDigest);eq(t.allHistoryParentUnmapped,0);eq(t.allHistoryTruncated,false);eq(t.allHistoryError,null);eq(Object.keys(t.unknownResultKeys).length,e.unknownResultShapes);eq(t.switchUnmapped,e.unmappedSwitchReferences);}
 eq(pair.map(x=>x.randomCount),e.rngCount);eq(pair.map(x=>x.randomFinalState),e.rngFinalState);e.rngCount.forEach(pos);eq(e.rngCount[0],e.rngCount[1]);eq(e.rngFinalState[0],e.rngFinalState[1]);
 pair.forEach(x=>ck64(x.randomObservationDigest));assert.notEqual(a.first.randomObservationDigest,a.second.randomObservationDigest);
 eq(a.comparison.firstRngDifference,e.firstRngContextDifference);
 const d=e.firstRngContextDifference;keys(d,'ordinal first second');pos(d.ordinal);assert.ok(d.ordinal<=e.rngCount[0]);eq(d.first.length,3);eq(d.second.length,3);eq(d.first[0],d.second[0]);assert.notEqual(d.first[1],d.second[1]);eq(d.first[2],d.second[2]);
 eq(e.strictTraceDigests,[a.comparison.first,a.comparison.second]);e.strictTraceDigests.forEach(ck64);assert.notEqual(e.strictTraceDigests[0],e.strictTraceDigests[1]);eq(e.canonicalByteEquivalent,false);eq(a.comparison.byteEquivalent,false);eq(a.admission.strictReplayAccepted,false);
 eq(e.observedBusinessProjectionEquivalent,true);eq(a.admission.observedBusinessFieldsEquivalent,true);eq(e.normalizedCheckpointCount,4);eq(e.clockReplay,false);
 // Independently derive ONLY the declared observed business-field projection,
 // excluding clocks and raw digests explicitly. Never call this strict state equality.
 const project=t=>({players:t.players,zoneCounts:t.zoneCounts,missingPhysicalIds:t.missingPhysicalIds,rng:t.rng,rngState:t.rngState,globalId:t.globalId});
 const checkpointNames=['initial','mulligan','auto','terminal'];eq(a.first.checkpointStates.initialBoundary,a.second.checkpointStates.initialBoundary);
 const checkpoints=checkpointNames.map(name=>{
   const u=a.first.checkpointStates[name],v=a.second.checkpointStates[name];
   ck64(u.digest);ck64(v.digest);assert.notEqual(u.digest,v.digest);assert.notDeepEqual(u.clock,v.clock);
   eq(project(u),project(v));
   return {name,observedBusinessProjectionSha256:h(project(u)),rawDigests:[u.digest,v.digest],clockEquivalent:false};
 });
 eq(a.comparison.differences,{initial:null,mulligan:null,auto:null,history:null,switches:null,terminal:null});
 eq(e.physicalConservationProven,false);eq(a.admission.physicalConservationProven,false);
 return {state:'two-seat-observed-projection-pair-strict-replay-divergent',terminalObservations:2,localOnover:e.nativeLocalOnover,historyDigest:e.historyDigest,observedHistory:e.observedHistory,checkpoints,
   completeSemanticHistory:false,rawReplayEquivalent:false,observedBusinessProjectionEquivalent:true,rngCountFinalStateEqual:true,completeRngValueTapeIndependentlyVerified:false,firstRngContextDifference:d,unknownResultShapes:e.unknownResultShapes,unmappedSwitchReferences:e.unmappedSwitchReferences,
   physicalConservationProven:false,clockReplay:false,localOnoverIsNotGlobalWinner:true};
}
function checkBrowser(r,baseManifest){
 const e=r.evidence;keys(e,'receiptSchema receiptDigest sourceBlobs baselineBlob baselineScenarios dynamicScenarios nativeHistories entries eventChanges skillCommits choices costs random clock schedule fire negativeControls fullMatchAccepted');
 eq(e.receiptSchema,'opensha-noname-browser-replay/1');ck64(e.receiptDigest);
 const b=baseManifest.rows.find(x=>x.kind==='paired-scheduler').evidence;eq(e.baselineBlob,b.traceBlobBrowser);eq(e.baselineScenarios,b.scenarios);
 for(const k of ['sourceBlobs','dynamicScenarios','entries','eventChanges','skillCommits','choices','costs','random','clock','schedule','fire','negativeControls'])pos(e[k]);
 eq(e.nativeHistories.length,e.baselineScenarios+e.dynamicScenarios);e.nativeHistories.forEach(pos);eq(e.nativeHistories.slice(0,e.baselineScenarios).reduce((a,b)=>a+b,0),b.nativeHistory);
 assert.ok(e.entries>=e.eventChanges+e.skillCommits+e.choices+e.costs+e.random+e.clock+e.schedule+e.fire);eq(e.fullMatchAccepted,false);
 return {state:'bounded-browser-replay-observed',actualSourceScenarios:e.nativeHistories.length,observedHistory:e.nativeHistories.reduce((a,b)=>a+b,0),entries:e.entries,negativeControls:e.negativeControls,fullMatchAccepted:false};
}
function checkExternal(r,baseManifest){
 const e=r.evidence;keys(e,'artifactId artifactSha256 sourceTraceBlob nativeFixtures events switches sourceActions controls acceptedCostBeforeContent declinedWithoutContent mutationsRejected newNegativeCases globalHolds verdict productionEligible');
 pos(e.artifactId);ck64(e.artifactSha256);
 const b=baseManifest.rows.find(x=>x.kind==='read-only-observer').evidence;eq(e.sourceTraceBlob,b.traceBlob);eq(e.nativeFixtures,b.scenarios);eq(e.events,b.events);eq(e.switches,b.switches);eq(e.sourceActions,b.actions);eq(e.controls,b.controls);
 for(const k of ['acceptedCostBeforeContent','declinedWithoutContent','mutationsRejected','newNegativeCases','globalHolds'])pos(e[k]);
 eq(e.acceptedCostBeforeContent+e.declinedWithoutContent,b.costs);assert.ok(e.mutationsRejected>=e.newNegativeCases);eq(e.globalHolds,6);eq(e.verdict,'hold');eq(e.productionEligible,false);
 return {state:'bounded-independent-temporal-check',mutationsRejected:e.mutationsRejected,newNegativeCases:e.newNegativeCases,globalHolds:e.globalHolds,productionEligible:false};
}
export function evaluateSupplement(baseBytes,basePin,supplementBytes,supplementPin,aggregateBytes){
 const base=evaluate(baseBytes,basePin);const rawBase=JSON.parse(baseBytes.toString('utf8'));
 ck64(supplementPin);eq(sha256(supplementBytes),supplementPin);
 const m=JSON.parse(supplementBytes.toString('utf8'));keys(m,'schema source baseManifestSha256 rows');eq(m.schema,'opensha-source-runtime-reviewed-supplement/1');eq(m.source,base.source);eq(m.baseManifestSha256,basePin);
 assert.ok(Array.isArray(m.rows));eq(m.rows.map(x=>x.kind),scopeOrder);const [hold,pair,browser,external]=m.rows;
 const seen=new Set(rawBase.rows.flatMap(x=>[x.ci.id,x.ci.job]));
 for(const [i,r] of m.rows.entries()){row(r,m.source,i<2?'failure':'success');assert.ok(!seen.has(r.ci.id)&&!seen.has(r.ci.job));seen.add(r.ci.id);seen.add(r.ci.job);}
 const extra=[checkPregame(hold),checkPair(pair,aggregateBytes,base.rows['identity-terminal-observation'],hold),checkBrowser(browser,rawBase),checkExternal(external,rawBase)];
 const extraRows=Object.fromEntries(m.rows.map((r,i)=>[r.kind,{candidate:r.candidate.head,ci:r.ci.conclusion,run:r.ci.id,job:r.ci.job,...extra[i]}]));
 return {...base,supplementPin,extraRows,
   observedTerminalFlagsAcrossAppAttempts:base.actualSourceTwoSeatTerminalFlags+extra[1].terminalObservations,
   appAttemptScopes:3,appAttemptFailures:3,distinctObservedSeeds:1,
   sourceAppAuthoritativeLocalOnoverObserved:true,strictAppReplayAccepted:false,
   completeRngValueTapeIndependentlyVerified:false,
   fullGameReplay:false,identityFiveSeat:false,ranked:false,productionReady:false,gate:'HOLD'};
}
if(import.meta.main){
 const [base,basePin,supp,suppPin,aggregate,flag]=process.argv.slice(2);
 try{const e=evaluateSupplement(readFileSync(base),basePin,readFileSync(supp),suppPin,readFileSync(aggregate));console.log(JSON.stringify(e,null,2));if(flag==='--require-production')process.exitCode=2;else if(flag!==undefined)throw Error('unknown argument');}
 catch(e){console.error('source runtime supplement rejected:',e.message);process.exitCode=2;}
}
