import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {active,work,root,base} from './group.mjs';
import {initial} from './core.mjs';
import {evaluate,output,extra,sourceDigest,signature,suspended} from './verify.mjs';
import {classify,changes} from './changes.mjs';
import {atoms} from '../coverage-api.mjs';
import {basis} from '../witness/basis.mjs';
import {family} from './families.mjs';
import {read,hash} from '../coverage-input.mjs';
import {catalog} from '../closure/plans.mjs';
const input=read(resolve(work,'scope-input.json')),fresh=process.argv.includes('--fresh')?initial():null;
const old=read(resolve(work,'report/adjudication.json')).rows;
const byId=new Map(input.findings.map(f=>[f.i,f]));
const report=resolve(work,'report'),publish=process.argv.includes('--publish');
const destination=publish?resolve(root,'docs/unified'):report;
const save=(name,content)=>writeFileSync(resolve(destination,name),content);
const csv=rows=>'\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
const names=keys=>keys.map(k=>catalog[k]??k).join(' ');
const privateRows=[['序号','武将','技能','旧缺口','本地归并','源码补充','本轮 API 理由','本轮 API 预期','未采用的候选键']];
const rows=active.map(r=>{
 const i=r.i,f=byId.get(i),v=fresh?.map.get('s'+i);
 assert(f?.reason&&old[i].fingerprint===r.fp);
 const ref=f.refs.find(x=>v?x.key===v.ref:x.selected);
 const labels=classify(r,f.reason);
 const extraEvidence=(ref?.writes??[]).filter(k=>!labels.includes(k));
 const parts=v?r.parts.map((_,j)=>v['c'+j].trim().split(/\s+/)):null;
 if(v){
   assert(v.evidence.trim()&&v.reason.trim()&&!v.missing.trim()&&!parts.flat().includes('?'),'unresolved '+i);
   assert(v.ref==='-'||ref);
 }
 const delta=[...new Set(v?[...parts.flat(),...(ref?.writes??[])]:[...labels,...extraEvidence])];
 privateRows.push([i,old[i].owner,old[i].name,f.reason,names(labels),names(extraEvidence),v?.reason,v?.evidence,
  f.refs.filter(s=>s!==ref).map(s=>s.key).join(' ')]);
 return {i,fp:r.fp,lines:r.parts.flatMap((p,j)=>p.includes('?')?[j]:[]),delta,candidates:f.refs.length,
  ref:ref&&{key:ref.key,path:ref.path,line:ref.line,digest:ref.digest,writes:ref.writes},extraEvidence,
  fresh:v?{parts,digest:hash(v)}:undefined};
});
const data={origin:sourceDigest,receiptHash:input.receiptHash,signature,suspended,rows};
data.stats=evaluate(data);
const ids=new Map(rows.map(r=>[r.i,r]));
const overview=[['序号','武将','技能','模式','原文','状态','原分句待补位置（从1起）','原路径（?为历史缺口）','原附加依赖','本次依赖','源码补充','采用的参考实现']];
const holds=[overview[0].slice(0,5).concat('挂起原因')];
for(const r of base.rows){
 const i=r.i,a=old[i],x=ids.get(i),head=[i,a.owner,a.name,a.mode,a.source];
 assert.equal(a.fingerprint,r.fp);
 if(suspended.includes(i)){holds.push([...head,'材料不足']);continue}
 const ref=x?x.ref:r.reference;
 overview.push([...head,!x?'沿用':x.delta.some(extra)?'涉及扩展':'复用',x?.lines.map(n=>n+1).join(' '),
   r.parts.map(names).join(' / '),names(r.additional),x?names(x.delta):'',x?names(x.extraEvidence):'',
   ref?'https://github.com/libnoname/noname/blob/'+base.commit+'/'+ref.path+'#L'+ref.line:'']);
}
const matrix=[['编号','名称','归并方式','接入处或依赖','接口边界','替代失败示例','关联数','关联版本序号']];
for(const [k,[kind,...via]] of Object.entries(family)){
 const linked=rows.filter(r=>r.delta.includes(k)).map(r=>r.i);
 const [name,scope,reason]=changes[k];
 matrix.push([k,name,kind,names(via),scope,reason,linked.length,linked.join(' ')]);
}
writeFileSync(resolve(report,'scope-evidence.csv'),csv(privateRows),{mode:0o600});
save('scope.json',JSON.stringify(data).replaceAll('},{"i":','},\n{"i":')+'\n');
save('scope.csv',csv(overview));
save('scope-held.csv',csv(holds));
save('scope-changes.csv',csv(matrix));
// Fold all changes of an existing interface into its owner, not a new opcode.
const combined=new Map();
for(const [k,v] of Object.entries(basis))combined.set(k,[k,k[0]==='E'?'原 DSL 增补':'原运行时增补',v[1]+' '+v[0],v[4],[],v[5]]);
for(const [k,v] of Object.entries(base.catalog.bridge))combined.set(k,[k,'既有宿主接入',k,v,[],'']);
for(const [k,[kind,owner]] of Object.entries(family)){
 const [name,scope,reason]=changes[k];
 if(kind==='扩展'){
  if(!combined.has(owner))combined.set(owner,[owner,'已有原子扩展',catalog[owner],atoms[Number(owner)].boundary,[],'']);
  const target=combined.get(owner);
  target[4].push(k+' '+name+'。'+scope);
 }else combined.set(k,[k,kind,name,scope,[],reason]);
}
save('scope-merged.csv',csv([['归属','分类','名称','原要求或新边界','折入的变化','原增补区分例或新增依据'],
 ...[...combined.values()].map(([k,kind,name,desc,edits,why])=>[k,kind,name,desc,edits.join(' / '),why])]));
console.log(data.stats,'extraEvidence',rows.filter(r=>r.extraEvidence.length).length);
