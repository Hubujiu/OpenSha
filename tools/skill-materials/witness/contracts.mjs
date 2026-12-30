import '../../../engine/game.ts';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {referenceFour} from './reference-four.mjs';
import {early} from './early.mjs';
import {middle} from './middle.mjs';
import {late} from './late.mjs';
import {hash} from '../coverage-input.mjs';
import {verdict} from './boundaries.mjs';
export const commit='72aaba5314259c2a2adc0b759d38ad483c98c2d2';
export function contracts(){
 const all=[...referenceFour(),...early(),...middle(),...late()].sort((a,b)=>a.index-b.index);
 assert.equal(all.length,19);
 assert.equal(new Set(all.map(r=>r.index)).size,19);
 for(const p of all){
  assert(p.reference&&p.path.length&&p.rows.length>1);
  assert.equal(new Set(p.rows.map(r=>hash(r.input))).size,p.rows.length,p.name);
  for(const r of p.rows){
   assert(r.expected!==undefined&&r.actual!==undefined);
   assert.equal(r.differs,!isDeepStrictEqual(r.expected,r.actual));
  }
  const controls=p.rows.map(r=>({...r,actual:r.expected}));
  assert.equal(verdict(controls,true),'bounded-match');
  assert.equal(verdict(controls,false),'unverified');
  for(const r of controls)assert.equal(verdict([{...r,actual:{mutation:true}}],true),'difference');
 }
 return all;
}
if(import.meta.main)for(const p of contracts())console.log(p.index,p.name,p.rows.length,p.rows.filter(r=>r.differs).length);
