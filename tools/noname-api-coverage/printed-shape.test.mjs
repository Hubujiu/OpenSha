// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sha256} from './coverage.mjs';
import {evaluateShape,readShapeFiles} from './printed-shape.mjs';
const base=readFileSync(new URL('./reviewed-inputs.json',import.meta.url)),bp=process.env.REVIEWED_API_COVERAGE_SHA256,pin=process.env.REVIEWED_PRINTED_SHAPE_SHA256;
const manifest=readFileSync(new URL('./reviewed-shape.json',import.meta.url)),files=readShapeFiles(process.env.SHAPE_COVERAGE_INPUTS);
const m=JSON.parse(manifest),clean=evaluateShape(base,bp,manifest,pin,files);
test('actual 11,120 exact selected call occurrences and 185 root closures joined, not whole skills',()=>{
 const s=clean.summary;assert.equal(s.selectedOccurrences,11120);assert.equal(s.awaitedLiteralCandidates,186);assert.equal(s.rootCandidates,185);assert.equal(s.producerShapeOnlyHeld,1);
 assert.equal(s.conservativeShapeOnlyHeld,1);assert.equal(s.completeSkillAccepted,0);assert.equal(s.wholeHeroAccepted,0);assert.equal(s.programReady,0);assert.equal(s.sourceOccurrenceProofs,0);assert.equal(s.boundedActualSourceOccurrences,1);assert.equal(s.sourceNativeOccurrenceParityProofs,0);
 assert.ok(clean.rootRows.every(r=>!r.productionEligible&&!r.triggerOwnershipProof&&!r.sourceBehaviorProof&&!r.nativeFormalProof));assert.equal(clean.gate,'HOLD');
});
test('first candidate exact Acorn property and actual literal source call digest, contextual checks remain',()=>{
 const r=clean.firstCandidate;assert.equal(r.qualified,'sp2/nhguizhu');assert.equal(r.source.propertySha256,'08075224bf90858f5eebbc0402a6f3eafbbda5225aae59573b34eb335cdc21db');assert.equal(r.source.blob,'8fe489477be18d6cb7b6dcb1095acd9b80b42e12');
 assert.equal(r.exactMatchedRootOccurrences.length,1);assert.equal(r.exactMatchedRootOccurrences[0].api,'player.draw');assert.equal(r.exactMatchedRootOccurrences[0].literal,2);
 assert.equal(r.exactMatchedRootOccurrences[0].callSha256,'879cb203125f9b28f0dfefd19b05887d16379a0b0c638d12ebb14da79bbf004a');
 assert.equal(r.requirements.length,5);assert.equal(r.boundedActualSourceBehavior.actualChoices,3);assert.equal(r.boundedActualSourceBehavior.ownerPhysicalDraws,4);assert.equal(r.boundedActualSourceBehavior.sourceNativeParity,false);const registry=JSON.parse(files.registry),closure=JSON.parse(files.closure); const roles=closure.characters.flatMap(h=>h.roots.filter(x=>x.candidates.includes(r.key)).map(x=>({id:h.canonicalId,state:x.state,mode:registry.characters.find(c=>c.canonicalId===h.canonicalId).mode.identity}))); assert.deepEqual(r.printedRoleUsers.map(x=>x.canonicalId).sort(),roles.map(x=>x.id).sort()); assert.deepEqual(r.eligiblePrintedUsers.map(x=>x.canonicalId).sort(),roles.filter(x=>x.state==='resolved'&&x.mode.startsWith('eligible-')).map(x=>x.id).sort());assert.equal(r.productionEligible,false);
});
const bytes=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
test('wrong manifest digest and altered original matrix are rejected',()=>{
 assert.throws(()=>evaluateShape(base,bp,manifest,'f'.repeat(64),files));
 assert.throws(()=>evaluateShape(base,bp,manifest,pin,{...files,occurrences:Buffer.concat([files.occurrences,Buffer.from(' ')])}));
});
function mutateManifest(fn){const x=structuredClone(m);fn(x);const b=bytes(x);return evaluateShape(base,bp,b,sha256(b),files);}
function mutateFile(k,fn,adjust){
 const x=structuredClone(m),o=JSON.parse(files[k]);fn(o);const b=bytes(o);x.pins[k]=sha256(b);adjust?.(x,b);const r=bytes(x);
 return evaluateShape(base,bp,r,sha256(r),{...files,[k]:b});
}
for(const [name,change] of [
 ['base pin cannot be replaced',x=>x.base.pin='0'.repeat(64)],
 ['mapping future acceptance cannot self-promote',x=>x.futureSourceNativeProofAccepted=1],
 ['first candidate source blob cannot change',x=>x.requiredFirst.blob='0'.repeat(40)],
 ['first candidate trigger requirements cannot disappear',x=>x.requiredFirst.requirements.pop()],
 ['source shape matrix pin cannot be replaced',x=>x.pins.occurrences='0'.repeat(64)]
])test(name,()=>assert.throws(()=>mutateManifest(change)));
for(const [name,k,fn] of [
 ['shape artifact receipt cannot be modified','receipt',o=>o.actual.completeAccepted=1],
 ['candidate dependency omission under self pin rejected','candidates',a=>a[0].dependencies.pop()],
 ['literal source call replaced without matching artifact evidence','shapes',a=>a.find(r=>r.potential==='awaited-content-literal-1-or-2').args[0].value=255],
 ['wrong source occurrence hash rejected','shapes',a=>a[0].occurrenceId='0'.repeat(64)],
 ['source receipt context hold cannot become accepted','summary',a=>a.completeAccepted=1],
 ['original bounded source receipt cannot become full native parity','nhSourceReceipt',a=>a.scope.openshaParity=true]
])test(name,()=>assert.throws(()=>mutateFile(k,fn)));
test('browser/primitive name proofs not enough to clear source trigger and native formal checks',()=>{
 assert.equal(clean.firstCandidate.triggerOwnershipProof,false);assert.equal(clean.firstCandidate.sourceBehaviorProof,false);assert.equal(clean.firstCandidate.nativeFormalProof,false);
 assert.equal(clean.summary.sourceOccurrenceProofs,0);
});
