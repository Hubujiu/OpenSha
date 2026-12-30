import {work,active} from './group.mjs';
import {resolve} from 'node:path';
import {read,hash} from '../coverage-input.mjs';
import assert from 'node:assert/strict';
const norm=s=>s.replace(/（[^）]*）/g,'').replace(/^(界|谋|SP|神|疑|星|OL|TW|手杀)+/,'');
const grams=s=>new Set([...s].slice(1).map((_,i)=>s.slice(i,i+2)));
export function inputs(){
 const refs=read(resolve(work,'reference.json'));
 const facts=read(resolve(work,'facts.json')).rows;
 const reasons=read(resolve(work,'reasons.json'));
 const byName=Map.groupBy(refs,s=>s.name.replace(/（[^）]*）/g,''));
 return active.map(r=>{
  const i=r.i,f=facts[i],text=f.clauses.join(''),words=grams(text);
  assert.equal(hash(text),r.fp);
  assert.equal(r.lines.length,f.clauses.length);
  assert(f.clauses.every((s,j)=>hash(s)===r.lines[j]));
  assert(reasons[i]?.trim());
  const same=byName.get(f.name.replace(/（[^）]*）/g,''))??[];
  const candidates=(same.length?same:refs.filter(s=>s.owners.some(o=>o.endsWith(norm(f.owner))))).map(s=>{
   const b=grams(s.info),similarity=2*[...b].filter(w=>words.has(w)).length/(words.size+b.size||1);
   const match=s.owners.some(o=>o.endsWith(norm(f.owner)));
   const score=similarity+Number(s.key===r.reference?.key)*2+Number(match)*.45+Number(s.path.includes('/guozhan/')===f.mode.includes('国战'))*.24;
   return {s,score};
  }).sort((a,b)=>b.score-a.score);
  const options=candidates.slice(0,r.reference?1:3).map(({s})=>{
    assert.equal(hash(s.code),s.digest);
    return {key:s.key,name:s.name,owners:s.owners,info:s.info,code:s.code};
  });
  return {i,skill:[f.owner,f.name,f.mode,f.history],clauses:f.clauses,prior:r.parts,dependencies:r.additional,concern:reasons[i],options};
 });
}
