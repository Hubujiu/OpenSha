import {verify,docs} from './check.mjs';
import {read} from '../coverage-input.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';

const saved=read(resolve(docs,'closure.json'));
const clean=verify(saved);
assert.deepEqual(clean,saved.stats);
const mutations=[
 d=>d.rows.pop(),
 d=>d.rows[0].fp=d.rows[1].fp,
 d=>d.rows[0].parts[0].push('unknown-operation'),
 d=>d.disputes.pop(),
 d=>d.rows.find(r=>r.additional.length).additional.pop(),
 d=>d.rows.find(r=>r.gap==='outside').gap='ok',
 d=>d.rows[0].effects.push('nonexistent-effect'),
 d=>d.entity.fresh='commit'
];
for(const mutate of mutations){
 const changed=structuredClone(saved);
 mutate(changed);
 assert.throws(()=>verify(changed),assert.AssertionError);
}
console.log('Rejected',mutations.length,'corrupted reports');
