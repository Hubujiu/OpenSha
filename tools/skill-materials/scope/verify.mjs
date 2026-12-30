import {read,hash} from '../coverage-input.mjs';
import {allowed} from '../closure/review.mjs';
import {base,root,active} from './group.mjs';
import {changes} from './changes.mjs';
import {family} from './families.mjs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const suspended=base.rows.filter(r=>r.gap==='source').map(r=>r.i);
const known=k=>k!=='?'&&allowed.has(k);
export const extra=k=>Object.hasOwn(changes,k);
const ids=active.map(r=>r.i);
const anchors=new Map([['C1',[20,2219,415,918,941,1800]],['T4',[673]],['T7',[1618,2169,2170]],['C10',[843]],['C4',[492]]]);
export const signature=hash({changes,family});
export const sourceDigest=hash(base);
const before=new Set(base.rows.filter(r=>r.gap==='ok').map(r=>r.i));
export function evaluate(report){
 assert.equal(report.origin,sourceDigest);
 assert.equal(report.signature,signature);
 assert.equal(report.receiptHash,base.receipts.digest);
 assert.deepEqual(report.suspended,suspended);
 assert.equal(suspended.length,38);
 assert.equal(before.size,1773);
 assert.deepEqual(report.rows.map(r=>r.i),ids);
 assert.deepEqual(Object.keys(changes).sort(),Object.keys(family).sort());
 for(const [k,[kind,...via]] of Object.entries(family)){
  assert(['新增','扩展','交互','展示','组合'].includes(kind)&&via.length);
  assert(via.every(v=>known(v)||extra(v)&&v!==k));
  assert.equal(changes[k].length,3);
 }
 const seen=new Set(before),uses={},classes={},held=new Set(suspended);
 let runtimeOnly=0,priorOnly=0,referenceAdditions=0;
 const obligations=Object.fromEntries(Object.keys(changes).map(k=>[k,[]]));
 let selected=0,offered=0,fresh=0;
 for(const row of report.rows){
  const {i,delta,lines,ref,candidates}=row,r=base.rows[i];
  assert(!held.has(i)&&!seen.has(i));
  assert.equal(row.fp,r.fp);
  const holes=r.parts.flatMap((part,j)=>part.includes('?')?[j]:[]);
  assert.deepEqual(lines,holes);
  assert(holes.length||r.gap==='outside');
  assert(delta.length&&new Set(delta).size===delta.length&&delta.every(k=>known(k)||extra(k)),String(i));
  if(row.fresh){
   fresh++;
   assert.equal(row.fresh.parts.length,r.parts.length);
   assert(row.fresh.parts.every(p=>p.length&&p.every(k=>known(k)||extra(k))));
   assert(row.fresh.parts.flat().every(k=>delta.includes(k)||r.parts.flat().includes(k)||r.additional.includes(k)));
  }
  if(candidates)offered++;
  if(ref){
   selected++;
   assert(candidates&&ref.path.startsWith('apps/core/')&&/^[0-9a-f]{64}$/.test(ref.digest));
   if(!row.fresh)assert.equal(ref.digest,r.reference?.digest);
   assert(ref.writes.every(k=>delta.includes(k)));
   assert(row.extraEvidence.every(k=>ref.writes.includes(k)));
   if(row.extraEvidence.length)referenceAdditions++;
  }else if(!row.fresh)assert(!r.reference);
  const required=delta.filter(extra);
  if(!required.length){
   priorOnly++;
   if(delta.every(k=>!Object.hasOwn(base.catalog.extra,k)&&!Object.hasOwn(base.catalog.bridge,k)))runtimeOnly++;
  }
  const category=required.length?required.some(k=>family[k][0]==='新增')?'新增实体或生命契约':'扩展或组合':'复用';
  classes[category]=(classes[category]??0)+1;
  for(const k of required)obligations[k].push(i);
  for(const k of delta)uses[k]=(uses[k]??0)+1;
  seen.add(i);
 }
 for(const [key,versions] of anchors)for(const i of versions)assert(obligations[key].includes(i),key+' '+i);
 for(const [k,arr] of Object.entries(obligations))assert(arr.length,k);
 assert.equal(seen.size+held.size,base.rows.length);
 for(const r of base.rows){
  assert(seen.has(r.i)!==held.has(r.i));
  assert(r.parts.every(p=>p.length&&p.every(k=>k==='?'?!before.has(r.i):known(k))));
  assert(r.additional.every(known));
 }
 return {scope:seen.size,before:before.size,assigned:report.rows.length,classes,selected,offered,fresh,
  previousVocabulary:before.size+priorOnly,deltaUsesRegistryOnly:runtimeOnly,referenceAdditions,
  newBatchComplete:fresh===ids.length,
  counts:Object.fromEntries(Object.keys(family).map(k=>[k,uses[k]]))};
}
export const output=resolve(root,'docs/unified/scope.json');
if(import.meta.main){
 const data=read(output);
 const actual=evaluate(data);
 assert.deepEqual(actual,data.stats);
 for(const alter of [
  d=>d.suspended.pop(),d=>d.suspended[0]=492,d=>d.rows.pop(),
  d=>d.rows[1]=d.rows[0],d=>d.rows[0].delta=['?'],d=>d.rows[0].delta=['nonexistent'],
  d=>d.rows.find(r=>r.i===492).delta=['A36'],d=>d.rows.find(r=>r.i===673).delta=['R6'],
  d=>d.rows.find(r=>r.i===843).delta=['226'],d=>d.rows.find(r=>r.i===20).delta=['E1'],
  d=>{const r=d.rows.find(r=>r.extraEvidence.length);r.delta=r.delta.filter(k=>!r.extraEvidence.includes(k))},
  d=>d.rows.find(r=>r.i===1618).delta=['287'],d=>d.rows.find(r=>r.ref).ref.digest='bad'
 ]){
  const copy=structuredClone(data);alter(copy);assert.throws(()=>evaluate(copy),assert.AssertionError);
 }
 console.log(actual,'Rejected 13 invalid reports');
}
