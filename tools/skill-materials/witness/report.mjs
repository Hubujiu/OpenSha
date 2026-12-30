import '../../../engine/game.ts';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
import {inputs,hash,read} from '../coverage-input.mjs';
import {basis,decisions} from './basis.mjs';
import {rivals} from './rivals.mjs';
import {projections,admissible,verdict} from './boundaries.mjs';
import {probes} from './probes.mjs';
import {surface} from './surface.mjs';
import {baseline,revision} from './links.mjs';
import {locator,prepare as locate} from './locate.mjs';
import {reviews} from './records.mjs';
import {complete,counter} from './crosscheck.mjs';
import {blind,prepare as bare} from './blind.mjs';
import {predictor,prepare as forecasts} from './calibrate.mjs';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const docs=resolve(root,'docs/unified');
const args=parseArgs({options:{work:{type:'string'},publish:{type:'boolean'}}}).values;
const csv=rows=>'\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
function anchor(path,token){
 if(!path)return '';
 const source=readFileSync(resolve(root,'engine',path),'utf8');
 const at=source.indexOf(token);
 assert(at>=0,path+' '+token);
 return 'engine/'+path+'#L'+source.slice(0,at).split('\n').length;
}
const routes=Object.entries(decisions).map(([key,[route,why,file,token]])=>{
 for(const code of route.split(' '))assert(['复用','桥接','排除'].includes(code)||basis[code]);
 return {key,route,why,path:anchor(file,token),rivals:rivals[key]};
});
assert.deepEqual(Object.keys(decisions).sort(),Object.keys(rivals).sort());
const scan=surface(),observations=probes(scan);
const contracts=Object.entries(basis).map(([code,[name,key,index,pattern,signature,reason,file,token]])=>{
 const needs=routes.filter(r=>r.route.split(' ').includes(code)).map(r=>r.key);
 assert(needs.includes(key)&&observations.some(o=>o.id===code),code);
 return {code,name,key,index,pattern:String(pattern),signature,reason,path:anchor(file,token),needs};
});
const checks=projections().map(p=>{
 const rows=admissible(p);
 assert.equal(verdict(rows,true),'difference');
 assert.equal(verdict(rows.map(r=>({...r,actual:r.expected})),true),'bounded-match');
 assert.equal(verdict([],true),'unverified');
 return {...p,rows};
});
const live={revision,routes,contracts,checks,observations,scan};
const file=resolve(docs,'witness.json');
if(!args.work){
 assert(!args.publish);
 const saved=read(file);
 assert.equal(hash(live),hash(saved.live),'Engine or evidence changed. Rebuild the audit.');
 for(const [path,digest] of Object.entries(saved.files))assert.equal(hash(readFileSync(resolve(docs,path),'utf8')),digest,path);
 console.log('Replayed',checks.length,'bindings,',checks.flatMap(p=>p.rows).length,'inputs,',observations.length,'observations');
}else await build(resolve(args.work));

async function build(dir){
 assert(!(dir+'/').startsWith(root));
 const {records,errors}=inputs(dir);
 assert(!errors.length&&records.every(r=>r.text));
 const d=baseline(dir),audit=reviews(records,dir),answers=new Map(),receipts=[...audit.receipts];
 function cached(worker,b){
   const hit=worker.cached(dir,b);
   assert(hit,'Missing '+b[0].id);
   receipts.push([hit.policy,hit.input,hit.digest]);
   return hit.answer;
 }
 for(const b of complete(records,dir)){
   const values=cached(counter,b);
   for(const r of b)answers.set(r.id,values['s'+r.id]);
 }
 const flags={},votes={},pairs=new Set(),located=new Map(),ways={};
 for(const b of locate(records,dir)){
   const values=cached(locator,b);
   for(const r of b){
     const v=values['s'+r.id];
     located.set(r.id,{...v,excerpt:r.lines[v.line]});
     ways[v.way]=(ways[v.way]??0)+1;
   }
 }
 assert.equal(located.size,audit.rows.length);
 const links=[['序号','武将','技能','原文','分类','归并','理由','核查标志','首判','建议操作（未准入）','复判','建议路径（未准入）','再审','再审理由','匹配摘录','规则指纹','定位原句','定位判断','定位理由']];
 for(const r of audit.rows){
   const v=answers.get(r.id);
   const issues=[...r.flags],location=located.get(r.id);
   assert(location.excerpt.trim()&&r.text.includes(location.excerpt));
   if(({add:'extend',existing:'existing',host:'bind',none:'irrelevant'})[location.way]!==v.decision)issues.push('后两轮分歧');
   if(v.uses.some(k=>!Object.hasOwn(basis,k)))issues.push('再审有未登记名');
   if(!r.exactQuotes.some(Boolean))issues.push('前两轮均未匹配');
   for(const f of issues)flags[f]=(flags[f]??0)+1;
   votes[v.decision]=(votes[v.decision]??0)+1;
   for(const i of r.versions){
     const a=d.rows[i];
     assert(a.adds.includes(r.key)&&!pairs.has(r.key+'/'+i));
     pairs.add(r.key+'/'+i);
     links.push([i,a.owner,a.name,a.source,r.key,...decisions[r.key].slice(0,2),issues.join(' '),r.first.verdict,
       r.first.ops.join(' '),r.second.result,r.second.via.join(' '),v.decision,v.reason,
       [r.first.quote,r.second.quote].filter((_,j)=>r.exactQuotes[j]).join(' / '),a.fingerprint,location.excerpt,location.way,location.reason]);
   }
 }
 assert.equal(pairs.size,1360);
 assert.equal(answers.size,audit.rows.length);
 const sources=contracts.map(({code,key,index})=>{
   const row=audit.rows.find(r=>r.key===key&&r.versions.includes(index));
   assert(row&&row.exactQuotes.some(Boolean)&&basis[code][3].test(row.text),code+' source');
   return {code,index,url:d.rows[index].source,fingerprint:hash(row.text)};
 });
 const experiments=[],hidden=forecasts(records),runs=await bare(records);
 const cases=[['技能','版本','观测','输入','规则预期','实际','差异','模型预测']];
 for(const [i,p] of checks.entries()){
   const a=d.rows[p.index];
   assert.equal(hash(a.gate.evidence.rows.map(({originalExpected,...r})=>r)),hash(p.rows));
   const kinds=runs.slice(i*2,i*2+2).map(b=>cached(blind,b)['s'+p.index].kind);
   const values=cached(predictor,hidden[i]);
   let correct=0;
   for(const [j,r] of p.rows.entries()){
     const pred=JSON.parse(values['s'+hidden[i][j].id].predicted);
     if(hash(pred)===hash(r.expected))correct++;
     cases.push([p.name,a.source,p.unit,...[r.input,r.expected,r.actual,r.differs,pred].map(x=>JSON.stringify(x))]);
   }
   experiments.push({name:p.name,old:a.observation.kind,kinds,correct,total:p.rows.length,differences:p.rows.filter(r=>r.differs).length});
 }
 const mapping=[['编号','候选','关联数','处置','依据','对照路径','区分条件','引擎位置']];
 for(const {key,route,why,path,rivals} of routes){
   const n=d.needs.find(n=>n.k===key);
   mapping.push([key,n.name,n.ids.length,route,why,...rivals,path]);
 }
 const summary={flags,votes,ways,experiments,sources,batches:receipts.length,digest:hash(receipts)};
 console.log(JSON.stringify({...summary,sources:undefined}));
 const dest=resolve(dir,'report');
 writeFileSync(resolve(dest,'witness-links.csv'),csv(links));
 writeFileSync(resolve(dest,'witness-cases.csv'),csv(cases));
 const out=args.publish?docs:dest;
 writeFileSync(resolve(out,'witness.csv'),csv(mapping));
 const files=Object.fromEntries(['adjudication-needs.csv','adjudication.csv','witness.csv'].map(path=>
   [path,hash(readFileSync(resolve(path==='witness.csv'?out:docs,path),'utf8'))]));
 writeFileSync(resolve(out,'witness.json'),JSON.stringify({summary,files,live},null,2)+'\n');
}
