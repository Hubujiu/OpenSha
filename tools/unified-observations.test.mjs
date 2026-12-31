import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {observations,pinObservations} from './unified-observations.mjs';

test('evidence retains rejected inputs and catches substitutions at constant counts',()=>{
  const tmp=mkdtempSync(join(tmpdir(),'opensha-observations-')),path=join(tmp,'summary.json');
  try {
    const requests=[{domain:'turn',k:0},{domain:'turn',k:1},{domain:'cell',k:2}];
    const a={accepted:true,value:5},b={accepted:false};
    const receipt=observations(requests,[a,b,a]);
    assert.equal(receipt.domains.turn.rejected,1);
    assert.equal(receipt.domains.turn.accepted,1);
    pinObservations('--write',path,receipt);
    for(const r of [
      observations(requests,[b,a,a]),observations(requests,[a,b,{...a,value:6}]),
      observations(requests.with(1,{domain:'turn',k:8}),[a,b,a]),
      observations([requests[1],requests[0],requests[2]],[b,a,a]),
      observations(requests.slice(0,1),[a]),
    ]) assert.throws(()=>pinObservations('--check',path,r),/Differential inputs/);
    assert.throws(()=>pinObservations('--check',path,observations(requests,[b,a,a])),/Review turn before/);
    assert.throws(()=>pinObservations('--check',path,
      observations(requests.with(2,{domain:'other',k:2}),[a,b,a])),/Review cell, other before/);
    assert.throws(()=>pinObservations('--check',path,{...receipt,total:4}),/Review receipt metadata/);
    assert.throws(()=>observations([],[]),/Empty/);
    assert.throws(()=>observations(requests,[a,b]),/Incomplete/);
    assert.throws(()=>observations(requests,[a,b,{}]),/Unclassified/);
    pinObservations('--check',path,observations(requests,[a,b,a]));
  }finally{rmSync(tmp,{recursive:true,force:true});}
});
