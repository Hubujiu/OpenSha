import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {hash,read,inputs} from '../coverage-input.mjs';
import {baseline} from '../witness/links.mjs';
import {complete,counter} from '../witness/crosscheck.mjs';
import {prepare,locator} from '../witness/locate.mjs';
const dir=resolve(process.argv[2]);
assert(!(dir+'/').startsWith(fileURLToPath(new URL('../../../',import.meta.url))));
const {records,errors}=inputs(dir);
assert(!errors.length);
const prior=baseline(dir),index=new Map(),disputes=new Map();
for(const b of complete(records,dir)){
 const hit=counter.cached(dir,b);
 for(const r of b)index.set(r.id,hit.answer['s'+r.id]);
}
for(const b of prepare(records,dir)){
 const hit=locator.cached(dir,b);
 for(const r of b){
  const v=hit.answer['s'+r.id],a=index.get(r.id);
  if(({add:'extend',existing:'existing',host:'bind',none:'irrelevant'})[v.way]===a.decision)continue;
  const [key,i]=r.id.split('v'),fp=prior.rows[i].fingerprint;
  const ids=prior.needs.find(n=>n.k===key).ids.filter(j=>prior.rows[j].fingerprint===fp);
  disputes.set(r.id,{ids,third:a.reason,fourth:v.reason});
 }
}
assert.equal(disputes.size,624);
const refs=read(resolve(dir,'reference.json'));
const grams=s=>new Set(Array.from(s).slice(1).map((_,i)=>s.slice(i,i+2)));
function select(a,t){
 const words=grams(t),owner=a.owner.replace(/^(界|谋|SP|神|疑|星|OL|TW)+/,'');
 return refs.filter(r=>r.name===a.name).map(r=>{
   const b=grams(r.info),sim=2*[...b].filter(x=>words.has(x)).length/(b.size+words.size||1);
   const exact=r.owners.includes(a.owner),related=r.owners.some(x=>x.endsWith(owner));
   const mode=r.path.includes('/guozhan/')===a.mode.includes('国战');
   const score=sim+Number(exact)*.35+Number(related)*.25+Number(mode)*.14;
   return {...r,score,sim,exact,related};
 }).filter(r=>r.related||r.sim>.28).sort((x,y)=>y.score-x.score)[0];
}
const rows=prior.rows.map(a=>{
 const text=records[a.id].text;
 assert(hash(text)===a.fingerprint);
 const ref=select(a,text);
 const groups=[...disputes].filter(([,v])=>v.ids.includes(a.id)).map(([k])=>k);
 const clauses=text.split(/(?<=[。；！？\n])/u).filter(x=>x.trim());
 assert(clauses.length);
 return {i:a.id,owner:a.owner,name:a.name,mode:a.mode,history:a.history,fp:a.fingerprint,ops:a.ops,adds:a.adds,groups,clauses,ref};
});
console.log(rows.length,rows.filter(r=>r.ref).length,rows.filter(r=>r.groups.length).length);
writeFileSync(resolve(dir,'facts.json'),JSON.stringify({rows,disputes:Object.fromEntries(disputes)}),{mode:0o600});
