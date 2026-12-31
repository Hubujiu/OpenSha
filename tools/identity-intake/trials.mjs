import assert from 'node:assert/strict';
import {compilePlan} from './compile.mjs';
import {screen,selectBatch} from './screen.mjs';

// Partition by the ordinal of a nonempty subset in canonical catalog
// order. Reversing CLI arguments must not change the cases in a shard.
export function* combinations(keys,{index,total}){
  assert(keys.length&&new Set(keys).size===keys.length,'Expected distinct new candidates');
  const count=(1n<<BigInt(keys.length))-1n;
  assert(Number.isSafeInteger(index)&&Number.isSafeInteger(total)&&
    index>0&&index<=total&&BigInt(total)<=count,'Invalid or empty trial partition');
  for(let mask=BigInt(index);mask<=count;mask+=BigInt(total)){
    yield {id:String(mask),keys:keys.filter((_,i)=>mask&(1n<<BigInt(i)))};
  }
}

// Always reconstruct from the same immutable source snapshot. Each case
// requires a new staged build. Neither a prior report nor a subset of its
// artifacts is evidence that the smaller catalog compiles and plays.
export function* trialPlans(snapshot,{versions,part}){
  const eligible=screen(snapshot).eligible;
  const full=compilePlan(snapshot,selectBatch(snapshot,versions??eligible));
  assert(full.additions.length===full.checks.length&&full.additions.every(key=>eligible.includes(key)),
    'Subset trials accept new version keys only');
  for(const {id,keys} of combinations(full.additions,part)){
    const plan=compilePlan(snapshot,selectBatch(snapshot,keys));
    assert.deepEqual(plan.baseline,full.baseline);
    assert.deepEqual(plan.additions,keys);
    assert.deepEqual(plan.checks,full.checks.filter(c=>keys.includes(c.versionKey)));
    yield {id,plan,source:full.source};
  }
}
