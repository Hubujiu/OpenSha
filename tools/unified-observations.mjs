import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';

// The host has already been checked against the independent reference.
// Retain the exact ordered workload, including rejections, across revisions.
export function observations(rows,replies) {
  assert.ok(rows.length>0,'Empty differential run');
  assert.equal(rows.length,replies.length,'Incomplete differential run');
  const cases = new Map();
  for(const [i,q] of rows.entries()){
    const r=replies[i];
    assert.match(q.domain,/^[a-z][A-Za-z0-9]*$/);
    assert.equal(typeof r.accepted,'boolean','Unclassified differential outcome');
    let entry=cases.get(q.domain);
    if(!entry){
      entry={accepted:0,rejected:0,hash:createHash('sha256')};
      cases.set(q.domain,entry);
    }
    entry[r.accepted?'accepted':'rejected']++;
    entry.hash.update(JSON.stringify([q,r])+'\n');
  }
  const domains=Object.fromEntries([...cases].map(([name,{accepted,rejected,hash}])=>
    [name,{accepted,rejected,sha256:hash.digest('hex')}]));
  return {schemaVersion:1,total:rows.length,domains};
}

export function pinObservations(mode,path,receipt) {
  if(mode==='--write')return writeFileSync(path,JSON.stringify(receipt,null,2)+'\n');
  assert.equal(mode,'--check');
  const expected=JSON.parse(readFileSync(path,'utf8'));
  // A full assertion dump of both catalogs pushes the actual difference
  // out of the CI log. Preserve strict comparison and name each change.
  if(!isDeepStrictEqual(receipt,expected)){
    const a=expected?.domains??{},b=receipt?.domains??{};
    const names=new Set([...Object.keys(a),...Object.keys(b)]);
    const changed=[...names].filter(k=>!isDeepStrictEqual(a[k],b[k])).sort();
    const detail=changed.length?changed.join(', '):'receipt metadata';
    assert.fail('Differential inputs or responses changed. Review '+detail+' before regenerating.');
  }
}
