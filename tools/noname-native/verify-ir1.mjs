// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lowerIR1} from './ir1-lower.mjs';
import {fingerprint} from './ir-lower.mjs';
const parse=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const old=parse('./lowering-receipt.json'),next=parse('./ir1-fixtures.json');
assert.equal(next.upstream,old.upstream);
let rejected=0;
const deny=(ir,binding)=>{assert.throws(()=>lowerIR1(ir,binding),/Unsupported skill IR/);rejected++};
for(const s of next.samples){
  const expected=old.compiled.find(x=>x.ir.skill===s.ir.skill);
  const actual=lowerIR1(s.ir,s.binding);
  assert.deepEqual(actual,s.lowered);
  assert.deepEqual(actual.rule,expected.lowered.rule);
  assert.deepEqual(actual.caption,expected.lowered.caption);
  assert.equal(actual.source.sourceIRDigest,fingerprint(s.ir));
  assert.deepEqual(actual.sourceMetadata,s.ir.staticMetadata);
  assert.equal(actual.productionEligible,false);
  for(const mutate of [
    x=>{x.staticMetadata.push({field:'content',sha256:'0'.repeat(64)})},
    x=>{x.staticMetadata.push(x.staticMetadata[0])},
    x=>{x.staticMetadata[0].sha256='bad'},
    x=>{x.requirements.push('sourceTargetPolicy')},
    x=>{x.requirements=x.requirements.filter(r=>r!=='sourceDecisionPolicy')},
    x=>{x.usage={max:1,scope:'sourceTurnUsage'}},
    x=>{x.guard={op:'not',arg:{ref:'eventNumFixed'}}},
    x=>{x.effect=[{op:'addDrawCount',delta:1}]},
    x=>{x.metadata.aiNotTranslated=!x.metadata.aiNotTranslated},
    x=>{x.productionEligible=true},
  ]){const ir=structuredClone(s.ir);mutate(ir);deny(ir,{...s.binding,sourceIRDigest:fingerprint(ir)});}
  const ir=structuredClone(s.ir);ir.staticMetadata[0].sha256='0'.repeat(64);deny(ir,s.binding);
}
for(const s of next.denied)deny(s.ir,s.binding);
console.log(`IR/1: ${next.samples.length} exact native mechanics; ${rejected} rejections; source metadata retained; no new gameplay approval`);
