import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {read,hash} from '../coverage-input.mjs';
import {allowed} from '../closure/review.mjs';
import {catalog,bridge,extra} from '../closure/plans.mjs';
import {effects,verify} from '../closure/check.mjs';
import {family} from '../scope/families.mjs';
import {changes} from '../scope/changes.mjs';
import {basis} from '../witness/basis.mjs';
import {bounds} from './bounds.mjs';
const here=fileURLToPath(new URL('.',import.meta.url)),docs=resolve(here,'../../../docs/unified');
const scope=read(resolve(docs,'scope.json')),base=read(resolve(docs,'closure.json'));
const sources=read(resolve(here,'sources.json'));
const same=(a,b)=>assert.equal(hash(a),hash(b));
same(scope.origin,hash(base));same(base.commit,sources.commit);
same(verify(base),base.stats);
const batches=['first','second','third','fourth'].map(name=>read(resolve(here,name+'.json')));
const rows=batches.flat();
const old=new Map(scope.rows.map(r=>[r.i,r]));
const versions=new Map(readFileSync(resolve(docs,'p0/versions.jsonl'),'utf8').trim().split('\n').map(s=>{const v=JSON.parse(s);return [v.id,v]}));
const variants=new Map([[1093,[['A13','A36'],['C4','A36']]],[1099,[['A13','A36'],['C4','A36']]]]);
const mandatory={recast:'C5',directHit:'U4',excluded:'U3',addCount:'U2',createCard2:'C4',turnOver:'T5',unreal:'T2',chooseJunlingFor:'M3',die:'T3'};
const excludes=(r,op)=>op==='addCount'&&r.key==='mbweizhuang'&&[743,744].includes(r.i) // Xiuge, a different branch
 ||op==='excluded'&&r.key==='sptaoluan'&&r.via.includes('R5'); // judgment event, not a card target
const anchors={C1:[20,2219,415,918,941,1800],T4:[673],T7:[1618,2169,2170],C10:[843],C4:[492],T3:[2517],T2:[2522]};
const known=k=>k!=='?'&&typeof k==='string'&&(allowed.has(k)||Object.hasOwn(changes,k));
const names=ks=>ks.map(k=>catalog[k]??k).join(' ');
const unique=values=>[...new Set(values)];
const diff=(a,b)=>a.filter(k=>!b.includes(k));
const csv=rows=>'\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
function validate(items){
 assert.equal(items.length,837);
 assert.equal(new Set(items.map(r=>r.i)).size,837);
 assert.equal(Object.keys(sources.skills).length,new Set(items.map(r=>r.key).filter(Boolean)).size);
 const seen=new Map();
 for(const r of items){
  assert(old.has(r.i)&&old.get(r.i).fp===base.rows[r.i].fp);
  assert(r.why.trim().length>=6&&r.missing===''&&r.via.length&&r.via.every(known),String(r.i));
  assert.equal(unique(r.via).length,r.via.length);
  seen.set(r.i,r.via);
  if(!r.key)continue;
  const s=sources.skills[r.key];
  assert(s&&s.line>=1&&/^[a-f0-9]{64}$/.test(s.digest)&&s.path.startsWith('apps/core/'),r.key);
  for(const [op,k] of Object.entries(mandatory)){
   if(s.ops[op]&&!excludes(r,op))assert(r.via.includes(k),r.i+' '+op);
  }
 }
 for(const [k,ids] of Object.entries(anchors))for(const i of ids)assert(seen.get(i).includes(k),i+' '+k);
 for(const paths of variants.values())for(const p of paths)assert(p.every(known));
}
validate(rows);
same(batches.map(b=>b.length),[210,210,210,207]);
same(scope.suspended,base.rows.filter(r=>r.gap==='source').map(r=>r.i));
assert.equal(scope.suspended.length,38);
for(const mutate of [
 a=>a.pop(),a=>a[0]=a[1],a=>a[0].via=['unregistered'],a=>a[0].via=['?'],a=>a[0].why='',
 a=>a[0].missing='unresolved',a=>a[0].key='unregistered',
 ...Object.entries(anchors).map(([k,ids])=>a=>{const r=a.find(r=>r.i===ids[0]);r.via=r.via.filter(v=>v!==k).concat('guard')})
]){
 const altered=structuredClone(rows);mutate(altered);assert.throws(()=>validate(altered),assert.AssertionError);
}
const byId=new Map(rows.map(r=>[r.i,r]));
const used=new Map(),tiers={},reviewTypes={};
const table=[['序号','武将','技能','版本','原文','复核依据','参考实现','技能键','旧增量','新增量','去掉','补入','判定依据','来源分支','完整依赖集合（无序）','Effect 关联']];
const edits=[['序号','技能','移除','补入','与原分句去重后仍需','判定依据']];
let linked=0,changed=0,fewer=0,more=0,removed=0,added=0,checked=0;
const tier=p=>p.some(k=>family[k]?.[0]==='新增')?'新增契约':p.some(k=>family[k])?'接口扩展或组合':
 p.some(k=>extra[k])?'原增补':p.some(k=>bridge[k])?'宿主接入':'登记能力与语法';
for(const v of base.rows){
 if(scope.suspended.includes(v.i))continue;
 const source=versions.get(v.id),r=byId.get(v.i);
 assert(source&&source.ruleFingerprint===v.fp&&!!r===(v.gap!=='ok'));
 const before=old.get(v.i)?.delta??[],via=r?.via??[],paths=variants.get(v.i)??[];
 const inherited=unique([...v.parts.flat(),...v.additional].filter(k=>k!=='?'&&!(paths.length&&k==='A13')));
 const required=unique([...inherited,...via]);
 assert(required.length&&required.every(known));
 const t=tier(required);tiers[t]=(tiers[t]??0)+1;
 const drop=diff(before,via),add=diff(via,before);
 if(r){
  const stage=tier(via);reviewTypes[stage]=(reviewTypes[stage]??0)+1;
  if(r.key)linked++;
  if(Object.keys(sources.skills[r.key]?.ops??{}).some(k=>mandatory[k]&&!excludes(r,k)))checked++;
  if(drop.length||add.length)changed++;
  if(via.length<before.length)fewer++;
  if(via.length>before.length)more++;
  removed+=drop.length;added+=add.length;
  if(drop.length||add.length)edits.push([v.i,source.name,names(drop),names(add),names(diff(via,inherited)),r.why]);
 }
 for(const k of required){
  if(!used.has(k))used.set(k,[]);
  used.get(k).push(v.i);
 }
 const ref=r?sources.skills[r.key]:v.reference;
 table.push([v.i,source.ownerName,source.name,source.version,'https://wiki.biligame.com/msgs/index.php?oldid='+v.rev,
  r?r.key?'源码复核':'按材料复核':'沿用上轮',ref?'https://github.com/libnoname/noname/blob/'+base.commit+'/'+ref.path+'#L'+ref.line:'',
  ref?r?.key??ref.key:'',names(before),names(via),names(drop),names(add),r?.why,paths.map(names).join(' 或 '),names(required),effects(required).join(' ')]);
}
assert.equal(table.length,2611);
const summary={reviewed:rows.length,linked,material:rows.length-linked,checked,changed,fewer,more,removed,added,tiers,reviewTypes,held:scope.suspended.length,
 paths:table.length-1,sourceAlternatives:[...variants.keys()],evidence:hash([rows,sources]),bounds:bounds()};
const matrix=[['归属接口','处置','原编号','语义','边界','区分观测','关联版本数','版本序号','单独依赖样本','样本依据']];
const consolidated=new Map();
for(const [k,[name,,, ,definition]] of Object.entries(basis))consolidated.set(k,[k,k.startsWith('E')?'原 DSL 增补':'原运行时增补',name,definition,[]]);
for(const [k,definition] of Object.entries(bridge))consolidated.set(k,[k,'宿主接入',k,definition,[]]);

for(const [k,[kind,owner,...rest]] of Object.entries(family)){
 if(!used.has(k))continue;
 const [name,boundary,why]=changes[k];
 const effective=k==='T5'?boundary+' 国战叠置独立记位，单独判断解除。':boundary;
 const one=rows.filter(r=>r.via.includes(k)&&r.via.filter(v=>Object.hasOwn(changes,v)).length===1);
 const sample=one.find(r=>r.key)??one[0];
 assert(sample,'No stand-alone review example for '+k);
 matrix.push([names([owner,...rest]),kind,k,name,effective,why,used.get(k).length,used.get(k).join(' '),sample.i,sample.why]);
 if(kind==='扩展'){
  if(!consolidated.has(owner))consolidated.set(owner,[owner,'已有原子扩展',catalog[owner],'沿用已登记的操作边界',[]]);
  consolidated.get(owner)[4].push(k+' '+name+'。'+effective+(rest.length?' 依赖 '+names(rest)+'。':''));
 }else consolidated.set(k,[k,kind,name,effective,['依赖 '+names([owner,...rest])]]);
}
summary.facets=matrix.length-1;
const merged=[['编号','类型','名称','原用途或新职责','折入的增补与依赖'],...[...consolidated.values()].map(([k,t,n,d,e])=>[k,t,n,d,e.join(' / ')])];
summary.interfaceCount=merged.length-1;
summary.priorCoverage=table.length-1-Object.entries(tiers).filter(([t])=>t==='接口扩展或组合'||t==='新增契约').reduce((s,[,n])=>s+n,0);
summary.mappingAccepted=table.length===2611&&rows.length===837&&rows.every(v=>!v.missing);
summary.bindingProjections=read(resolve(docs,'contracts.json')).rows.length;
summary.removedRedundancies=rows.reduce((n,r)=>n+r.via.filter(k=>[...base.rows[r.i].parts.flat(),...base.rows[r.i].additional].includes(k)).length,0);

for(const [name,body] of [['peer.csv',csv(table)],['peer-merged.csv',csv(merged)],['peer-edits.csv',csv(edits)],['peer-changes.csv',csv(matrix)],['peer.json',JSON.stringify(summary,null,2)+'\n']]){
 const path=resolve(docs,name);
 if(process.argv.includes('--write'))writeFileSync(path,body);
 else same(readFileSync(path,'utf8'),body);
}
console.log(summary);
