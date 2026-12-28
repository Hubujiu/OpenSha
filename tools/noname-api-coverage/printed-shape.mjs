// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {sha256,csvRows} from './coverage.mjs';
const eq=(a,b)=>assert.deepEqual(a,b),sort=(a,b)=>a<b?-1:a>b?1:0;
const ck64=x=>assert.match(x,/^[a-f0-9]{64}$/),ck40=x=>assert.match(x,/^[a-f0-9]{40}$/);
const json=b=>JSON.parse(b.toString('utf8')),hash=x=>sha256(Buffer.from(x));
const keys=(o,k)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));eq(Object.keys(o).sort(),k.split(' ').sort());};
const TARGET=new Set(['player.draw','player.loseHp','player.recover','player.damage','player.loseMaxHp','player.insertPhase','player.countCards','player.getCards','player.chooseBool','player.chooseTarget','get.owner','get.position','get.type','get.type2']);
const QUAL=new Set(['named-root','named-parameter','const-alias']),UNKNOWN=new Set(['unknown-receiver','dynamic-member','derived-receiver']);
const OCC=['key','qualified','parent','pack','core','path','blob','definitionLine','propertySha256','role','api','root','access','category','qualification','line','column','endLine','endColumn','extra'];
const inputNames={registry:'registry.json',closure:'closure.json',occurrences:'occurrences.csv',sourceIssues:'source-issues.json',shapes:'call-shapes.json',candidates:'shape-closure-candidates.json',summary:'shape-summary.json',receipt:'shape-actual-receipt.json',nhSourceReceipt:'nhguizhu-source-receipt.json'};
const pick=(r,fields)=>Object.fromEntries(fields.map(k=>[k,r[k]]));
const position=r=>[r.line,r.column,r.endLine,r.endColumn].join(':');
const location=r=>[r.key,r.path,r.line,r.column,r.endLine,r.endColumn,r.api].join('\0');
function awaitShape(r){return r.potential==='awaited-content-literal-1-or-2';}
function checkedShape(r,n){
 eq(r.qualified,n.qualified);assert.ok(r.parent===null||typeof r.parent==='string');eq(r.pack,n.pack);eq(r.core,String(n.core));eq(r.path,n.source.path);eq(r.blob,n.source.blob);eq(r.definitionLine,String(n.source.line));eq(r.propertySha256,n.source.propertySha256);
 eq(r.access,'call');assert.ok(QUAL.has(r.qualification)&&TARGET.has(r.api));ck64(r.calleeSha256);ck64(r.callSha256);ck64(r.occurrenceId);
 eq(r.occurrenceId,hash([r.key,r.role,r.path,r.blob,position(r),r.calleeSha256].join('\0')));
 assert.match(r.callRange,/^[1-9][0-9]*:[1-9][0-9]*:[1-9][0-9]*:[1-9][0-9]*$/);
 const [ls,cs,le,ce]=r.callRange.split(':').map(Number);eq([ls,cs],[Number(r.line),Number(r.column)]);assert.ok(le>Number(r.endLine)||le===Number(r.endLine)&&ce>=Number(r.endColumn));
 eq(r.args.length,r.argCount);assert.ok(Array.isArray(r.chain));assert.equal(typeof r.awaited,'boolean');
 if(awaitShape(r)){assert.ok(['player.draw','player.loseHp'].includes(r.api));eq(r.role,'content');eq(r.receiver,'player');assert.notEqual(r.qualification,'const-alias');eq(r.argCount,1);eq(r.args[0].kind,'number');assert.ok([1,2].includes(r.args[0].value));eq(r.chain,[]);eq(r.awaited,true);eq(r.parent,'AwaitExpression');}
}
function walk(nodes,start,conservative){
 const seen=new Set(),issues=new Set(),todo=[start];
 while(todo.length){const key=todo.pop();if(seen.has(key))continue;seen.add(key);const n=nodes.get(key);if(!n){issues.add('missing');continue;}
  if(n.unknown.length)issues.add('closure-dynamic-reference');if(n.core)issues.add('core-specialist');
  for(const r of n.references){const targets=!conservative&&r.declaredKey?[r.declaredKey]:r.candidates;if(targets.length!==1)issues.add(targets.length?'ambiguous-reference':'missing-reference');for(const k of targets)if(nodes.has(k))todo.push(k);else issues.add('missing');}
 }
 return {keys:[...seen].sort(sort),issues:[...issues].sort(sort)};
}
function rollup(rows,proven){
 const calls=rows.filter(r=>r.access==='call'),exact=calls.filter(r=>proven.has(location(r))),unmatched=calls.filter(r=>!proven.has(location(r)));
 const unresolved=rows.filter(r=>UNKNOWN.has(r.qualification)),rawWrites=rows.filter(r=>['write','read-write','delete'].includes(r.access)),otherReads=rows.filter(r=>r.access==='read'&&!['player.draw','player.loseHp'].includes(r.api));
 return {matchingCalls:exact.length,unmatchedCalls:unmatched.length,unresolved:unresolved.length,rawWrites:rawWrites.length,otherReads:otherReads.length};
}
function verifyNhSource(bytes,m,candidate){
 const s=json(bytes),e=m.nhSource;keys(e,'ref path blob candidate tree run job aggregateSha256');ck40(e.ref);ck40(e.blob);ck40(e.candidate);ck40(e.tree);ck64(e.aggregateSha256);
 eq(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),e.blob);eq(s.schema,'opensha/noname-original-global-dying-usable-receipt/1');
 eq(s.upstream.commit,m.source.commit);eq(s.upstream.tree,m.source.tree);eq(s.candidate,{commit:e.candidate,tree:e.tree,run:e.run,job:e.job,conclusion:'success',aggregateSha256:e.aggregateSha256});
 const p=s.upstream.actualPropertySlice,c=s.upstream.canonicalASTProperty,d=s.upstream.drawCall;
 eq(p.qualified,candidate.qualified);eq(p.file,candidate.source.path);eq(p.blob,candidate.source.blob);eq(c.sha256,candidate.source.propertySha256);
 eq(c,{utf16Start:269620,utf16EndExclusive:269792,byteStart:277493,byteEndExclusive:277665,sha256:'08075224bf90858f5eebbc0402a6f3eafbbda5225aae59573b34eb335cdc21db'});
 eq([p.byteStart,p.byteEndExclusive],[277492,277666]);eq(p.propertySha256,'5fbcb3c550e0174c28f153c208cec922593f3ff8f10e74989bc210ff6a88cbab');
 eq(d.utf16Start,269769);eq(d.utf16EndExclusive,269783);eq(candidate.exactMatchedRootOccurrences.length,1);eq(candidate.exactMatchedRootOccurrences[0].callSha256,d.sha256);eq(candidate.exactMatchedRootOccurrences[0].literal,2);
 for(const f of ['actualOriginalSkillBody','originalRuntimeScheduler','realDOMConfirmation','noMedia','syntheticOuterPlayers','incomingLethalHpFixture','rescuePolicySyntheticActualRecover','cancelPhaseAfterNativeReset'])eq(s.scope[f],true);
 for(const f of ['fullApplication','AI','online','automaticFrequentMode','fullTurn','restore','openshaParity','heroAdmission'])eq(s.scope[f],false);
 eq(s.scope.deniedExternal,0);eq(s.scope.deniedMedia,0);
 const a=s.actual,cases=a.cases;eq(cases.map(x=>x.case),['healthy no event','dying-B-false','dying-C-true','dying-B-null','dying-C-null','actual phase reset before synthetic stop','dying-B-true','dying-C-null']);
 const decline=cases[1];eq(decline.choice,false);eq(decline.chooser,'A');eq(decline.after.usage,0);eq(decline.after.zone,decline.before.zone);eq(decline.after.logs,decline.before.logs);
 for(const [i,target] of [[2,'C'],[6,'B']]){const x=cases[i];eq(x.choice,true);eq(x.chooser,'A');eq(x.frequent,'nhguizhu');eq(x.before.usage,0);eq(x.after.usage,1);
   eq(x.after.logs,[{skill:'nhguizhu',targets:[target],owner:'A',sourceSkill:'nhguizhu',type:'player'}]);const drawn=x.before.zone.pile.slice(0,2);
   eq(x.after.zone.pile,x.before.zone.pile.slice(2));eq(x.after.zone.players.A.h,[...drawn,...x.before.zone.players.A.h]);
   for(const p of ['B','C'])eq(x.after.zone.players[p].h,x.before.zone.players[p].h);
 }
 for(const i of [3,4,7]){const x=cases[i];eq(x.choice,null);eq(x.chooser,null);eq(x.before.usage,1);eq(x.after.usage,1);eq(x.after.zone,x.before.zone);eq(x.after.logs,x.before.logs);}
 eq(cases[5].before.usage,1);eq(cases[5].after.usage,0);eq(a.phaseObservations,[{name:'phaseBefore',active:'B',usage:1,stats:[1,1,1]},{name:'phaseBeforeStart',active:'B',usage:0,stats:[2,2,2]}]);
 eq(a.reentrant.length,6);assert.ok(a.reentrant.every(x=>x.reentrantBlocked&&x.isDying));
 eq(a.physicalUniverse,{count:17,distinctIds:17});eq(a.history.length,96);
 const hc=name=>a.history.filter(x=>x.name===name).length;eq([hc('dying'),hc('recover'),hc('chooseBool'),hc('nhguizhu'),hc('draw'),hc('phase')],[6,6,3,2,2,1]);
 const expected=['drawBefore','drawBegin','gainBefore','gainBegin','gainAfter','drawAfter'];eq(a.triggerObservations.map(x=>x.trigger),[...expected,...expected]);assert.ok(a.triggerObservations.every(x=>x.actor==='A'));
 eq(s.summary,{cases:8,history:96,drawGainTriggerObservations:12,physicalDistinct:17,actualChoices:3,accepted:2,declined:1,blockedUsed:3,reentrantSameDyingBlocked:6,sourceLogTargets:['C','B'],phaseBeforeOldUsage:1,phaseBeforeStartNewUsage:0,allPlayerStatFrames:[1,2]});
 return {state:'actual-original-source-bounded-context-observed-native-parity-pending',sourcePropertySliceSha256:p.propertySha256,canonicalASTPropertySha256:c.sha256,sourceCallSha256:d.sha256,scope:{originalBody:true,actualScheduler:true,localExplicitDOM:true,syntheticLethalHPAndRescue:true,partialPhaseReset:true,noSourceAI:true,noSourceRestore:true,noFullTurn:true,noMedia:true},actualChoices:3,accepted:2,declined:1,blockedUsed:3,ownerPhysicalDraws:4,reentrantSameTargetBlocked:6,sourceLogTargets:['C','B'],phaseReset:[1,0],boundedOccurrenceObserved:1,sourceNativeParity:false,completeSkillAccepted:false};
}
export function evaluateShape(baseBytes,basePin,manifestBytes,pin,files){
 ck64(basePin);eq(sha256(baseBytes),basePin);ck64(pin);eq(sha256(manifestBytes),pin);
 const b=json(baseBytes),m=json(manifestBytes);keys(m,'schema source base matrix shape pins requiredFirst futureSourceNativeProofAccepted nhSource');eq(m.schema,'opensha/noname-printed-shape-coverage-review/1');eq(m.source,b.source);eq(m.base.pin,basePin);eq(m.futureSourceNativeProofAccepted,0);
 eq(Object.keys(files).sort(),Object.keys(inputNames).sort());eq(Object.keys(m.pins).sort(),Object.keys(inputNames).sort());for(const k of Object.keys(files)){ck64(m.pins[k]);eq(sha256(files[k]),m.pins[k]);}
 for(const k of ['registry','closure','occurrences','sourceIssues'])eq(m.pins[k],b.pins[k]);
 const registry=json(files.registry),c=json(files.closure),receipt=json(files.receipt),summary=json(files.summary),shapes=json(files.shapes),shortlist=json(files.candidates);
 eq(c.registrySha256,m.pins.registry);eq(c.upstream,m.source);eq(registry.upstream.commit,m.source.commit);eq(registry.upstream.tree,m.source.tree);eq(c.summary.accepted,0);
 eq(receipt.candidate,m.shape.candidate);eq(receipt.tree,m.shape.tree);eq(receipt.run,m.shape.run);eq(receipt.job,m.shape.job);eq(receipt.files,m.shape.files);
 eq(receipt.files['call-shapes.json'],m.pins.shapes);eq(receipt.files['shape-closure-candidates.json'],m.pins.candidates);eq(receipt.files['shape-summary.json'],m.pins.summary);
 eq(createHash('sha1').update('blob '+files.receipt.length+'\0').update(files.receipt).digest('hex'),m.shape.receipt.blob);
 eq(summary.sourceArtifact,m.matrix.artifactId);eq(summary.sourceMatrixSha256,m.pins.occurrences);eq(summary.upstream,m.source.commit);eq(summary.definitions,c.nodes.length);eq(summary.completeAccepted,0);
 eq(shapes.length,summary.selectedOccurrences);eq(shortlist.length,summary.rootCandidates);eq(summary.shapeOnlyContextHeld,shortlist.filter(x=>x.state==='shape-only-candidate-context-unproven').length);
 const nodes=new Map(c.nodes.map(n=>[n.key,n]));eq(nodes.size,c.nodes.length);
 const map=new Map(),ids=new Set(),proven=new Set(),roots=new Map();
 function root(k){const seen=new Set();for(;;){assert.ok(!seen.has(k));seen.add(k);const n=nodes.get(k);assert.ok(n);if(!n.parent)return n.key;k=n.parent;}}
 for(const r of shapes){
   const n=nodes.get(r.key);assert.ok(n);checkedShape(r,n);const loc=location(r);assert.ok(!map.has(loc)&&!ids.has(r.occurrenceId));map.set(loc,r);ids.add(r.occurrenceId);
   if(awaitShape(r)){proven.add(loc);const k=root(r.key);if(!roots.has(k))roots.set(k,[]);roots.get(k).push(r);}
 }
 eq(roots.size,shortlist.length);
 const perApi=new Map();for(const r of shapes){if(!perApi.has(r.api))perApi.set(r.api,[]);perApi.get(r.api).push(r);}
 for(const v of summary.perApi){const s=perApi.get(v.api)||[];eq(s.length,v.occurrences);eq(new Set(s.map(x=>x.key)).size,v.uniqueDefinitions);for(const p of v.shapes){const g=s.filter(r=>r.potential===p.potential);eq(g.length,p.occurrences);eq(new Set(g.map(x=>x.key)).size,p.uniqueDefinitions);}}
 const rootScope=new Map(),needed=new Set();
 for(const k of roots.keys()){const declared=walk(nodes,k,false),conservative=walk(nodes,k,true);rootScope.set(k,{declared,conservative});for(const d of [...declared.keys,...conservative.keys])needed.add(d);}
 const byDef=new Map(),seenOccurrences=new Set();let total=0;
 for(const r of csvRows(files.occurrences,OCC)){
   total++;if(needed.has(r.key)){if(!byDef.has(r.key))byDef.set(r.key,[]);byDef.get(r.key).push(r);}
   if(r.access==='call'&&QUAL.has(r.qualification)&&TARGET.has(r.api)){const loc=location(r),s=map.get(loc);assert.ok(s&&!seenOccurrences.has(loc),'selected call missing or duplicate');eq(r.parent,nodes.get(r.key).parent??'');eq({...pick(s,OCC),parent:nodes.get(r.key).parent??''},r);seenOccurrences.add(loc);}
 }
 eq(total,297515);eq(seenOccurrences.size,map.size);
 const issues=json(files.sourceIssues),hmap=new Map(registry.characters.map(h=>[h.canonicalId,h])),users=new Map();
 for(const cHero of c.characters){const h=hmap.get(cHero.canonicalId);assert.ok(h);eq(cHero.profileSource,h.source);eq(cHero.playability,'unimplemented-not-accepted');
   for(const r of cHero.roots)for(const k of r.candidates){if(!users.has(k))users.set(k,[]);users.get(k).push({canonicalId:h.canonicalId,identity:h.mode.identity,ranked:h.mode.ranked,exactRootResolved:r.state==='resolved',characterClosureState:cHero.staticState,printedSkillCount:h.skills?.length??null});}}
 const rows=[],unique=new Set();
 for(const s of shortlist){
   assert.ok(roots.has(s.key)&&!unique.has(s.key));unique.add(s.key);const node=nodes.get(s.key);
   eq(node.parent,null);eq(s.qualified,node.qualified);eq(s.source,node.source);const rs=rootScope.get(s.key);
   eq(s.dependencies,rs.declared.keys);eq(s.closureDefinitions,rs.declared.keys.length);eq(s.closureIssues,rs.declared.issues);
   eq(s.matchingRootOccurrences,roots.get(s.key).map(r=>r.occurrenceId));
   const dr=rs.declared.keys.flatMap(k=>byDef.get(k)??[]),cr=rs.conservative.keys.flatMap(k=>byDef.get(k)??[]);
   const producer=rollup(dr,proven),strict=rollup(cr,proven);for(const [k,v] of Object.entries(producer))eq(s[k],v);
   const producerClean=!producer.unmatchedCalls&&!producer.unresolved&&!producer.rawWrites&&!producer.otherReads&&!s.closureIssues.length;
   eq(s.state,producerClean?'shape-only-candidate-context-unproven':'held-other-dependencies');
   const sourceIssueCount=issues.filter(i=>i.key?rs.conservative.keys.includes(i.key):rs.conservative.keys.some(k=>nodes.get(k).source.path===i.path)).length;
   const conservativeClean=!strict.unmatchedCalls&&!strict.unresolved&&!strict.rawWrites&&!strict.otherReads&&!rs.conservative.issues.length&&!sourceIssueCount;
   const printed=users.get(s.key)??[],eligible=printed.filter(x=>x.exactRootResolved&&String(x.identity).startsWith('eligible-'));
   rows.push({key:s.key,qualified:s.qualified,source:s.source,producerCandidateState:s.state,printedRoleUsers:printed,eligiblePrintedUsers:eligible,
      conservativeClosureDefinitions:rs.conservative.keys.length,extraReachableAlternatives:rs.conservative.keys.filter(k=>!rs.declared.keys.includes(k)).length,conservativeClosureIssues:rs.conservative.issues,sourceIssueCount,conservativeDependencyCounts:strict,
      conservativeShapeOnly:conservativeClean&&producerClean,exactMatchedRootOccurrences:roots.get(s.key).map(r=>({occurrenceId:r.occurrenceId,key:r.key,role:r.role,api:r.api,callRange:r.callRange,calleeSha256:r.calleeSha256,callSha256:r.callSha256,literal:r.args[0].value})),
      triggerOwnershipProof:false,sourceBehaviorProof:false,nativeFormalProof:false,productionEligible:false});
 }
 eq(unique.size,roots.size);
 const candidate=rows.find(x=>x.key===m.requiredFirst.key);assert.ok(candidate);eq(candidate.qualified,m.requiredFirst.qualified);eq(candidate.source.blob,m.requiredFirst.blob);eq(candidate.source.propertySha256,m.requiredFirst.propertySha256);
 eq(receipt.sourceFirstCandidate.requirements,m.requiredFirst.requirements);eq(candidate.conservativeShapeOnly,true);
 const nhBounded=verifyNhSource(files.nhSourceReceipt,m,candidate);
 const priority=rows.slice().sort((a,b)=>Number(b.conservativeShapeOnly&&b.eligiblePrintedUsers.length>0)-Number(a.conservativeShapeOnly&&a.eligiblePrintedUsers.length>0)||Number(b.conservativeShapeOnly)-Number(a.conservativeShapeOnly)||a.conservativeDependencyCounts.unmatchedCalls-b.conservativeDependencyCounts.unmatchedCalls||a.conservativeDependencyCounts.unresolved-b.conservativeDependencyCounts.unresolved||sort(a.key,b.key));
 return {schema:'opensha/noname-printed-shape-coverage/1',source:m.source,reviewPin:pin,summary:{selectedOccurrences:seenOccurrences.size,awaitedLiteralCandidates:proven.size,rootCandidates:rows.length,printedRootCandidates:rows.filter(x=>x.printedRoleUsers.length).length,eligiblePrintedRootCandidates:rows.filter(x=>x.eligiblePrintedUsers.length).length,producerShapeOnlyHeld:summary.shapeOnlyContextHeld,conservativeShapeOnlyHeld:rows.filter(x=>x.conservativeShapeOnly).length,eligiblePrintedConservativeShapeOnlyHeld:rows.filter(x=>x.conservativeShapeOnly&&x.eligiblePrintedUsers.length).length,rootsWithAdditionalConservativeVariants:rows.filter(x=>x.extraReachableAlternatives).length,boundedActualSourceOccurrences:nhBounded.boundedOccurrenceObserved,sourceNativeOccurrenceParityProofs:0,sourceOccurrenceProofs:0,completeSkillAccepted:0,wholeHeroAccepted:0,programReady:0},
    firstCandidate:{...candidate,requirements:m.requiredFirst.requirements,boundedActualSourceBehavior:nhBounded},priority:priority.slice(0,20),rootRows:rows,gate:'HOLD'};
}
export function readShapeFiles(dir){return Object.fromEntries(Object.entries(inputNames).map(([k,v])=>[k,readFileSync(join(dir,v))]));}
if(import.meta.main){
 const [dir,base,bp,review,pin,out,flag]=process.argv.slice(2);
 try{const r=evaluateShape(readFileSync(base),bp,readFileSync(review),pin,readShapeFiles(dir));if(out&&out!=='-')writeFileSync(out,JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({schema:r.schema,summary:r.summary,firstCandidate:r.firstCandidate,priority:r.priority,gate:r.gate},null,2));if(flag==='--require-complete')process.exitCode=2;else if(flag!==undefined)throw Error('unknown argument');}
 catch(e){console.error('printed shape coverage rejected:',e.message);process.exitCode=2;}
}
