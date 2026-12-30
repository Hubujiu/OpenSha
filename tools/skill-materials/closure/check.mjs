import '../../../engine/game.ts';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash,read} from '../coverage-input.mjs';
import {atomicCapabilities} from '../../../engine/atomic/registry.ts';
import {contracts,commit} from '../witness/contracts.mjs';
import {catalog,extra,bridge} from './plans.mjs';
import {allowed,gaps} from './review.mjs';
import {entity} from './entity.mjs';
export const docs=fileURLToPath(new URL('../../../docs/unified/',import.meta.url));
const index=name=>readFileSync(resolve(docs,'p0/'+name+'.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
// The material index is keyed by its immutable ID, not by display name.
const versions=new Map(index('versions').map(v=>[v.id,v]));
const routes=new Map(index('atom-routes').map(r=>[r.id,r]));
const handlers=new Map(index('handlers').map(r=>[r.kind,r]));
export const group=via=>via.some(k=>Object.hasOwn(extra,k))?'extend':via.some(k=>Object.hasOwn(bridge,k))?'bridge':'reuse';
export const counts=xs=>Object.fromEntries([...Map.groupBy(xs,x=>x)].map(([k,v])=>[k,v.length]));
export const expand=via=>via.map(k=>catalog[k]??k);
export const effects=via=>[...new Set(expand(via).flatMap(k=>routes.get(k)?.native.map(e=>e.kind)??[]))];
const eq=(a,b,label)=>assert.equal(hash(a),hash(b),label);
function codes(via){
 assert(Array.isArray(via)&&via.every(k=>typeof k==='string'&&allowed.has(k)));
}
export function verify(data){
 assert.equal(data.commit,commit);
 eq(data.catalog,{catalog,extra,bridge},'catalogue changed');
 assert.equal(atomicCapabilities.length,298);
 assert.equal(routes.size,298);assert.equal(handlers.size,149);
 for(const a of atomicCapabilities){
  const route=routes.get(a.id);
  assert(route&&route.boundary===a.boundary,a.id);
  assert(route.native.every(e=>handlers.has(e.kind)));
 }
 assert.equal(data.rows.length,2648);
 assert.equal(new Set(data.rows.map(r=>r.id)).size,2648);
 const pairs=new Set(),byId=new Map(data.disputes.map(d=>[d.id,d]));
 assert.equal(byId.size,624);
 for(const [i,r] of data.rows.entries()){
  const source=versions.get(r.id);
  assert(r.i===i&&source?.ruleFingerprint===r.fp&&source.revision===r.rev,'material '+i);
  assert(r.lines.every(x=>/^[0-9a-f]{64}$/.test(x)));
  assert(r.parts.length&&r.parts.length===r.lines.length);
  for(const plan of r.parts){codes(plan);assert(plan.length>0)}
  const required=r.groups.map(k=>byId.get(k));
  assert(required.every(Boolean),"missing dispute");
  const missing=[...new Set(required.flatMap(d=>d.via))].filter(k=>!r.parts.flat().includes(k));
  eq(r.additional,missing,'missing dispute dependencies '+i);
  if(required.some(d=>d.outcome==='outside'))assert.notEqual(r.gap,'ok');
  const via=[...r.parts.flat(),...r.additional];
  assert(!via.includes('?')||r.gap!=='ok');
  assert(r.gap==='ok'||r.gap==='outside'||Object.hasOwn(gaps,r.gap));
  if(r.reference)assert(r.reference.path.startsWith('apps/core/')&&r.reference.key&&r.reference.digest.length===64);
  eq(r.effects,effects(via),'routes '+i);
  assert.equal(r.path,group(via));
  for(const id of r.groups)pairs.add(id+'@'+i);
 }
 assert.equal(data.disputes.length,624);
 assert.equal(new Set(data.disputes.map(r=>r.id)).size,624);
 for(const r of data.disputes){
  codes(r.via);
  assert(r.ids.length&&r.ids.every(i=>pairs.delete(r.id+'@'+i)));
  assert(r.ids.every(i=>data.rows[i].fp===data.rows[r.ids[0]].fp));
  if(r.outcome==='absent')assert(!r.via.length);
  else if(!['outside','source'].includes(r.outcome))assert(r.via.length&&r.outcome===group(r.via),r.id);
 }
 assert.equal(pairs.size,0);
 eq(data.entity,entity(),'material authority changed');
 const pinned=read(resolve(docs,'contracts.json'));
 eq(contracts(),pinned.rows,'replay changed');
 eq(data.contractDigest,hash(pinned),'contracts changed');
 assert.equal(data.rows[887].reference,undefined);
 assert.equal(data.rows[492].reference.key,'mbquchong');
 const stats={versions:data.rows.length,clauses:data.rows.reduce((s,r)=>s+r.parts.length,0),
  disputes:counts(data.disputes.map(r=>r.outcome)),gaps:counts(data.rows.map(r=>r.gap)),
  paths:counts(data.rows.filter(r=>r.gap==='ok').map(r=>r.path)),
  references:data.rows.filter(r=>r.reference).length,
  admitted:data.rows.every(r=>r.gap==='ok')&&data.disputes.every(r=>!['outside','source'].includes(r.outcome))
   &&data.entity.fresh==='commit'&&pinned.rows.every(p=>p.rows.every(r=>!r.differs))};
 return stats;
}
if(import.meta.main){
 const d=read(resolve(docs,'closure.json'));
 const stats=verify(d);
 eq(d.stats,stats,'tally');
 console.log(stats);
}
