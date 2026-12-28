// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sha40=/^[0-9a-f]{40}$/, sha64=/^[0-9a-f]{64}$/;
const source={commit:'8bacf20aa4be118c50b573678a53b12bf7e34280',tree:'295b698d6407be077fbb1d3b25c6d5237e4f1490'};
const kinds=['module-import','paired-scheduler','read-only-observer','rng-clock-boundary','identity-terminal-observation'];
const keys=(o,k)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),k.split(' ').sort(),'unknown or missing evidence field');};
const check40=x=>assert.match(x,sha40);
const check64=x=>assert.match(x,sha64);
const positive=x=>assert.ok(Number.isSafeInteger(x)&&x>0,'actual positive observation required');
const nonnegative=x=>assert.ok(Number.isSafeInteger(x)&&x>=0);
const exact=(a,b)=>assert.deepEqual(a,b);
function candidate(c){keys(c,'head tree checkout checkoutTree');Object.values(c).forEach(check40);exact(c.tree,c.checkoutTree);}
function ci(c,expected){keys(c,'id job conclusion');positive(c.id);positive(c.job);exact(c.conclusion,expected);}
function receipt(r){keys(r,'ref path blob sha256');check40(r.ref);check40(r.blob);check64(r.sha256);assert.match(r.path,/^docs\/tasks\/noname\/[A-Za-z0-9-]+\.json$/);}
function stableSource(r){exact(r.source,source);candidate(r.candidate);}
function classify(r){
  keys(r,'kind source candidate ci evidence');stableSource(r); const e=r.evidence;
  switch(r.kind){
    case 'module-import':
      ci(r.ci,'success');keys(e,'marker browser fullApplicationBootstrap');
      exact(e,{marker:'NATIVE_IMPORT_OK',browser:true,fullApplicationBootstrap:false});
      return {state:'observed-bounded',proof:'original module import only'};
    case 'paired-scheduler':
      ci(r.ci,'success');keys(e,'receipt nodeCI nodeCandidate traceBlobNode traceBlobBrowser nativeModules nativeDOMPlayers nativeChoiceResult syntheticSkillsAndScriptedControlInput fullApplicationBootstrap scenarios nativeHistory contentCommits controls costs cancelled');
      receipt(e.receipt);ci(e.nodeCI,'success');candidate(e.nodeCandidate);check40(e.traceBlobNode);exact(e.traceBlobNode,e.traceBlobBrowser);
      for(const f of ['nativeModules','nativeDOMPlayers','nativeChoiceResult','syntheticSkillsAndScriptedControlInput'])exact(e[f],true);
      exact(e.fullApplicationBootstrap,false); for(const f of ['scenarios','nativeHistory','contentCommits','controls','costs','cancelled'])positive(e[f]);
      return {state:'observed-bounded',proof:'paired original scheduler on synthetic seats/skills; no full app',scenarios:e.scenarios,nativeHistory:e.nativeHistory};
    case 'read-only-observer':
      ci(r.ci,'success');keys(e,'receipt observerOffBlob observerOnBlob priorBlob traceBlob scenarios events switches actions contentFinished cancelled controls costs negativeCases foreignChoicesExposed publicDisclosures syntheticScope');
      receipt(e.receipt);[e.observerOffBlob,e.observerOnBlob,e.priorBlob,e.traceBlob].forEach(check40);
      exact(e.observerOffBlob,e.observerOnBlob);exact(e.priorBlob,e.observerOnBlob);exact(e.syntheticScope,true);
      for(const f of ['scenarios','events','switches','actions','contentFinished','cancelled','controls','costs','negativeCases'])positive(e[f]);
      exact(e.actions,e.contentFinished+e.cancelled);exact(e.foreignChoicesExposed,0);exact(e.publicDisclosures,0);
      return {state:'observed-bounded',proof:'observer noninterference; zero public disclosure in synthetic fixture, not full opponent privacy',events:e.events,rejections:e.negativeCases};
    case 'rng-clock-boundary':
      ci(r.ci,'success');keys(e,'receiptSchema receiptDigest runtime sourceBlobs tests inputs entries random clock publications fullMatchAccepted syntheticScope');
      exact(e.receiptSchema,'opensha-noname-replay-boundary/1');check64(e.receiptDigest);assert.match(e.runtime,/^Node\d+\.\d+\.\d+$/);
      for(const f of ['sourceBlobs','tests','inputs','entries','random','clock','publications'])positive(e[f]);
      assert.ok(e.entries>=e.random+e.clock+e.publications);exact(e.fullMatchAccepted,false);exact(e.syntheticScope,true);
      return {state:'observed-bounded',proof:'bounded actual-source deterministic inputs/clock/events; not full app history',entries:e.entries};
    case 'identity-terminal-observation':{
      keys(e,'failedStep exitCode fullApplicationBootstrap started mode seatCount seed actualNativeUIInputs first second partialByteEquivalent historyScope authoritativeOnoverCaptured completeInitialState completeInputTape fullStateReplay');
      exact(e.fullApplicationBootstrap,true);exact(e.started,true);exact(e.mode,'identity');exact(e.seatCount,2);positive(e.seed);
      exact(e.actualNativeUIInputs,['nativeCharacterButtonClick','nativeAutoUIClick']);
      for(const x of [e.first,e.second]){keys(x,'terminalFlag observedEvents observedRngCalls partialDigest');exact(x.terminalFlag,true);positive(x.observedEvents);positive(x.observedRngCalls);check64(x.partialDigest);}
      const equal=e.first.partialDigest===e.second.partialDigest;exact(e.partialByteEquivalent,equal);
      exact(e.historyScope,'terminal-window-only');for(const f of ['authoritativeOnoverCaptured','completeInitialState','completeInputTape','fullStateReplay'])exact(e[f],false);
      if(!equal){ci(r.ci,'failure');exact(e.exitCode,3);exact(e.failedStep,'Attempt actual identity boot, native UI selection and built-in AI to terminal');}
      else {ci(r.ci,'success');exact(e.exitCode,0);exact(e.failedStep,null);}
      // A failed same-seed repeat does not erase terminal observations. A passing
      // partial repeat still cannot establish an authoritative full-match replay.
      return {state:'terminal-observed',seatCount:2,terminalFlags:2,partialReplay:equal?'equal-but-incomplete':'divergent',proof:'source app native UI/AI reached over=true; no authoritative full result/state replay'};
    }
    default:throw Error('unsupported evidence scope');
  }
}
function reviewFull(r){
  // Future independent producer/runner receipt. This validates shape only. An external
  // reviewed pin does not, by itself, establish that raw histories really were complete.
  keys(r,'schema source candidate ci scope first second independentReview');
  exact(r.schema,'opensha-source-full-replay-review/1');stableSource(r);ci(r.ci,'success');
  keys(r.scope,'mode seats configurationSha256 eligibilitySha256');
  assert.ok(['identity','ranked'].includes(r.scope.mode));positive(r.scope.seats);check64(r.scope.configurationSha256);
  if(r.scope.mode==='identity'){exact(r.scope.seats,5);exact(r.scope.eligibilitySha256,null);}
  else check64(r.scope.eligibilitySha256);
  for(const x of [r.first,r.second]){
    keys(x,'originalModuleRuntime terminal originalOnoverCount initialSha256 normalizedHistorySha256 inputTapeSha256 rngClockTapeSha256 stateTransitionsSha256 terminalResultSha256 rawTraceSha256 restoreEvidenceSha256 inputs history transitions');
    exact(x.originalModuleRuntime,true);exact(x.terminal,true);exact(x.originalOnoverCount,1);
    for(const f of ['initialSha256','normalizedHistorySha256','inputTapeSha256','rngClockTapeSha256','stateTransitionsSha256','terminalResultSha256','rawTraceSha256','restoreEvidenceSha256'])check64(x[f]);
    positive(x.inputs);positive(x.history);positive(x.transitions);
  }
  for(const f of ['initialSha256','normalizedHistorySha256','inputTapeSha256','rngClockTapeSha256','stateTransitionsSha256','terminalResultSha256','inputs','history','transitions'])exact(r.first[f],r.second[f]);
  keys(r.independentReview,'reviewerId rawTraceVerifierSha256 reviewReceiptSha256');
  assert.match(r.independentReview.reviewerId,/^[A-Za-z0-9_-]{8,128}$/);check64(r.independentReview.rawTraceVerifierSha256);check64(r.independentReview.reviewReceiptSha256);
  return {mode:r.scope.mode,seats:r.scope.seats,candidate:r.candidate.head,status:'structural-review-only',hold:'independent raw full-history/state replay verifier and evidence authentication not implemented'};
}
export function evaluate(bytes,independentManifestSha256){
  assert.ok(Buffer.isBuffer(bytes));check64(independentManifestSha256);
  exact(sha256(bytes),independentManifestSha256);const m=JSON.parse(bytes.toString('utf8'));
  keys(m,'schema source rows fullReplayReviews');exact(m.schema,'opensha-source-runtime-reviewed-scopes/1');exact(m.source,source);
  assert.ok(Array.isArray(m.rows)&&Array.isArray(m.fullReplayReviews));
  exact(m.rows.map(r=>r.kind),kinds);const runs=new Set(),rows={};
  for(const r of m.rows){
    assert.ok(!runs.has(r.ci.id)&&!runs.has(r.ci.job),'reused CI evidence');runs.add(r.ci.id);runs.add(r.ci.job);
    rows[r.kind]={candidate:r.candidate.head,ci:r.ci.conclusion,run:r.ci.id,job:r.ci.job,...classify(r)};
  }
  const scheduler=m.rows[1].evidence,observer=m.rows[2].evidence;
  exact(observer.priorBlob,scheduler.traceBlobBrowser);exact(observer.events,scheduler.nativeHistory);exact(observer.contentFinished,scheduler.contentCommits);
  const future=m.fullReplayReviews.map(reviewFull);
  const seen=new Set();for(const r of future){const key=r.mode+':'+r.seats+':'+r.candidate;assert.ok(!seen.has(key),'duplicate future scope');seen.add(key);}
  return {
    schema:'opensha-source-runtime-admission/1',source,pin:independentManifestSha256,rows,future,
    sourceModuleImport:true,boundedScheduler:true,boundedObservation:true,boundedRngClockReplay:true,
    actualSourceTwoSeatTerminalFlags:2,fullGameReplay:false,identityFiveSeat:false,ranked:false,
    productionReady:false,wholeHeroAccepted:0,actualHeroMediaPlayback:0,gate:'HOLD',
    blockers:['authoritative onover and outcome','complete initial state and legal input tape','complete native history and RNG/clock/state replay','actual five-seat identity','separate ranked eligibility + actual matches','opponent-private physical state and legal command negative controls','independent formal proof','per-hero media/rights/actual playback and independent acceptance']
  };
}
if(import.meta.main){
  const [path,pin,flag]=process.argv.slice(2);
  try {const out=evaluate(readFileSync(path),pin);console.log(JSON.stringify(out,null,2));if(flag==='--require-production')process.exitCode=2;else if(flag!==undefined)throw Error('unknown argument');}
  catch(e){console.error('source-runtime admission rejected:',e.message);process.exitCode=2;}
}
