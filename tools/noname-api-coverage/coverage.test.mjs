// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {evaluate,inputs,sha256,csvRows,stageApplicationReview} from './coverage.mjs';
const raw=readFileSync(new URL('./reviewed-inputs.json',import.meta.url)),pin=process.env.REVIEWED_API_COVERAGE_SHA256;
assert.match(pin,/^[a-f0-9]{64}$/);const files=Object.fromEntries(Object.entries(inputs).map(([k,p])=>[k,readFileSync(join(process.env.API_COVERAGE_INPUTS,p))]));
const manifest=JSON.parse(raw),clean=evaluate(raw,pin,files),bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
test('actual 9936 exact definitions, all matrix ranges grouped and all canonical reachable closures held',()=>{
 const s=clean.summary;assert.equal(s.definitionCount,9936);assert.equal(s.occurrences,297515);assert.equal(s.roleDependencyGroups,229293);assert.equal(s.qualifiedSyntaxPaths,7414);assert.equal(s.globalSyntaxGroups,23806);assert.equal(s.qualifiedOccurrences,165324);assert.equal(s.sourceIssues,6);
 assert.equal(s.heroes,2589);assert.equal(s.closureHeld,1101);assert.equal(s.closureEnumeratedNotProven,1488);assert.equal(s.candidatesApiLevel,8);
 assert.ok(s.unknownDependencyGroups>0);assert.ok(s.syntacticAtomicNameCandidateGroups>0);assert.ok(s.syntacticQueryNameCandidateGroups>0);
 assert.ok(clean.heroes.every(h=>h.ambientRegistrationUnproved&&!h.programReady&&!h.wholeHeroAccepted&&h.actualVerifiedGroups===0&&h.missingDependencyGroups===h.groups));
 assert.ok(clean.definitions.every(d=>d.sourceBehaviorProofMissing&&d.nativeProofMissing&&d.actualCoveredGroups===0&&!d.actualAccepted));
 for(const k of ['actualSourceOccurrenceBehaviorProofs','actualNativeSkillProofs','actualCoveredGroups','actualWholeSkillAccepted','wholeHeroAccepted','programReady','actualHeroMediaPlayback'])assert.equal(s[k],0);
 assert.equal(clean.gate,'HOLD');
});
test('same runtime ID top/nested source identities and held hero remain separate',()=>{
 for(const name of ['tw/twgongsun_shadow','tw/twgongsun_shadow2']){const d=clean.definitions.filter(x=>x.qualified===name);assert.equal(d.length,2);assert.notEqual(d[0].key,d[1].key);}
 const h=clean.heroes.find(x=>x.canonicalId==='tw/tw_yangyi');assert.ok(h.closureIssues.includes('dependency-ambiguous'));assert.equal(h.programReady,false);
});
test('priority static candidate metadata never promotes arguments or whole skill proofs',()=>{
 assert.ok(clean.priority.length>0);assert.ok(clean.priority.every(x=>x.candidateNameGroups>0&&!x.argumentDomainVerified&&!x.actualSourceBehaviorVerified&&!x.nativeSkillProofVerified&&!x.productionEligible));
 assert.equal(clean.summary.candidatesApiLevel,8);assert.equal(clean.summary.actualCoveredGroups,0);
});
test('strict quoted CSV preserves field commas, quotes and embedded newline; rejects malformed header',()=>{
 const f=Buffer.from('"a","b"\n"x,y","q""r\nzz"\n');assert.deepEqual([...csvRows(f,['a','b'])],[{a:'x,y',b:'q"r\nzz'}]);
 assert.throws(()=>[...csvRows(f,['b','a'])]);assert.throws(()=>[...csvRows(Buffer.from('"a","b"\n"c",bad\n'),['a','b'])]);
});
test('wrong external manifest pin rejected before interpreting input',()=>assert.throws(()=>evaluate(raw,'f'.repeat(64),files)));
test('actual source occurrence bytes tampered with old pin rejected',()=>assert.throws(()=>evaluate(raw,pin,{...files,occurrences:Buffer.concat([files.occurrences,Buffer.from(' ')])})));
const repin=(key,mutator)=>{const m=structuredClone(manifest),obj=JSON.parse(files[key]);mutator(obj);const b=bytes(obj);m.pins[key]=sha256(b);const f=bytes(m);return evaluate(f,sha256(f),{...files,[key]:b});};
test('closure root ambiguity cannot be narrowed to one resolved by self re-pin',()=>assert.throws(()=>repin('closure',x=>{const h=x.characters.find(c=>c.canonicalId==='tw/tw_yangyi');const n=x.nodes.find(n=>h.reachable.includes(n.key)&&n.references.some(r=>r.state==='ambiguous'));const r=n.references.find(r=>r.state==='ambiguous');r.state='resolved';r.candidates.splice(1);})));
test('reachable source dependency cannot silently disappear',()=>assert.throws(()=>repin('closure',x=>{x.characters.find(c=>c.reachable.length>2).reachable.pop();})));
test('ambient core registration cannot self-promote',()=>assert.throws(()=>repin('closure',x=>{x.ambient.state='accepted';})));
test('API-level actual source proposal cannot be relabeled whole replay',()=>assert.throws(()=>repin('atomicObserved',x=>{x.scope.sourceCompleteGameplayEqual=true;})));
test('actual narrow query scope cannot self-promote from source fixture',()=>assert.throws(()=>repin('queryObserved',x=>{x.productionEligible=true;})));
const sample=clean.groups.find(x=>x.atomicCandidateNameOnly),z='a'.repeat(64);
assert.ok(sample,'actual source matrix candidate exists');
const shape={schema:'opensha/noname-api-application-review/1',groupId:sample.groupId,source:{key:sample.nodeKey,role:sample.role,api:sample.api,access:sample.access,qualification:sample.qualification,category:sample.category,occurrenceSetSha256:sample.occurrenceSetSha256,count:sample.count},operation:{schema:'opensha/noname-atomic-operation/1',api:sample.api,n:1,who:'owner'},sourceBehavior:{kind:'actual-source-operation-transition',run:1,job:2,rawTraceSha256:z,positive:1,negative:1,restored:1,semanticProjectionSha256:z},nativeBehavior:{kind:'actual-native-operation-transition',run:3,job:4,rawTraceSha256:z,positive:1,negative:1,restored:1,semanticProjectionSha256:z},independentRawReview:{verifierSha256:z,receiptSha256:z,nativeProofSha256:z}};
test('synthetic future shape still necessarily held without actual independent raw verifier',()=>{const r=stageApplicationReview(shape,sample);assert.equal(r.verifiedOccurrenceCount,0);assert.match(r.state,/hold/);});
for(const [name,change] of [
 ['wrong source occurrence set',m=>m.source.occurrenceSetSha256='f'.repeat(64)],
 ['wrong owner domain',m=>m.operation.who='foreign'],
 ['unreviewed amount',m=>m.operation.n=255],
 ['proposal only not actual source operation transition',m=>m.sourceBehavior.kind='source-proposal-only'],
 ['source/native projections divergent',m=>m.nativeBehavior.semanticProjectionSha256='f'.repeat(64)],
 ['missing negative control',m=>m.sourceBehavior.negative=0],
 ['missing restore control',m=>m.nativeBehavior.restored=0]
])test(name,()=>{const a=structuredClone(shape);change(a);assert.throws(()=>stageApplicationReview(a,sample));});
test('a held dynamic group cannot use same-named shape mapping',()=>{
 const bad=clean.groups.find(x=>x.unknown);assert.ok(bad);assert.throws(()=>stageApplicationReview({...shape,groupId:bad.groupId},bad));
});
