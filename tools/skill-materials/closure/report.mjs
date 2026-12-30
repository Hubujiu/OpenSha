import {docs,verify,effects,expand,group} from './check.mjs';
import {read,hash} from '../coverage-input.mjs';
import {variants} from './variants.mjs';
import {loadAnswers,words,gaps} from './review.mjs';

import {catalog,extra,bridge} from './plans.mjs';
import {commit} from '../witness/contracts.mjs';
import {entity} from './entity.mjs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir=resolve(process.argv[2]);
assert(!(dir+'/').startsWith(fileURLToPath(new URL('../../../',import.meta.url))));
const {first,review,fixed,final,jobs}=variants(dir);
const revised=loadAnswers(dir,jobs);
const options=new Map(jobs.map(j=>[j.text.format.schema.required[0],JSON.parse(j.input).options.map(o=>o[0])]));
const referenceIndex=new Map(read(resolve(dir,'reference.json')).map(r=>[r.key,r]));
const {rows:source,disputes:links}=read(resolve(dir,'facts.json'));
const prior=read(resolve(dir,'report/adjudication.json')).rows;
const receipts=[first,review,fixed,final,revised].flatMap(r=>r.receipts);
const csv=rows=>'\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
const detail=[['序号','武将','技能','模式','原文','分句','内容','操作组合','Effect线索','最强依赖','版本缺口类别','版本缺口说明','对照实现','裁决附加依赖']];
const decisions=[['编号','版本','裁决','路径','参考实现','区分行为','理由','原模型分类']];
const outcomes={absent:'无此需求',reuse:'直接复用',bridge:'宿主接入',extend:'增补',outside:'清单外',source:'材料不足'};
const link=r=>'https://github.com/libnoname/noname/blob/'+commit+'/'+r.path+'#L'+r.line;
const disputes=Object.entries(links).map(([id,{ids}])=>{
 const revisedRow=revised.map.get('s'+ids[0]);
 const v=revisedRow?.[id]??final.map.get(id);
 assert(v.behavior.trim()&&v.reason.trim(),id);
 const outcome=['reuse','bridge','extend'].includes(v.class)?group(v.via):v.class;
 const refs=revisedRow?.[id]?revisedRow.selected.map(k=>link(referenceIndex.get(k))):
    v.use?[...new Set(ids.map(i=>source[i].ref).filter(Boolean).map(link))]:[];
 assert(!v.use||refs.length,id);
 decisions.push([id,ids.join(' '),outcomes[outcome],expand(v.via).join(' '),refs.join(' '),v.behavior,v.reason,v.class]);
 return {id,ids,outcome,via:v.via,refs};
});
const byId=new Map(disputes.map(d=>[d.id,d]));
const rows=source.map((r,i)=>{
 const key='s'+i,a=revised.map.get(key)??fixed.map.get(key)??review.map.get(key),old=prior[i];
 assert(r.i===i&&r.fp===old.fingerprint&&hash(r.clauses.join(''))===r.fp,'fingerprint '+i);
 assert.equal(a.group==='ok',!a.gap.trim(),key);
 const parts=r.clauses.map((_,j)=>words(a['c'+j]));
 const obligations=r.groups.map(k=>byId.get(k));
 const additional=[...new Set(obligations.flatMap(d=>d.via))].filter(k=>!parts.flat().includes(k));
 const via=[...parts.flat(),...additional],path=group(via);
 if(a.selected)assert(a.selected.every(k=>options.get(key).includes(k)),key+' selected '+a.selected.join());
 const ref=a.selected?referenceIndex.get(a.selected[0]):a.use?r.ref:null;
 assert(!a.use||ref);
 const reference=ref?{path:ref.path,key:ref.key,line:ref.line,digest:ref.digest}:undefined;
 const blockers=obligations.filter(d=>d.outcome==='outside');
 const gap=a.group==='ok'&&blockers.length?'outside':a.group;
 const note=[a.gap,...blockers.map(d=>d.id+' '+decisions.find(row=>row[0]===d.id)[6])].filter(Boolean).join(' / ');
 for(const [j,p] of parts.entries()){
  detail.push([i,r.owner,r.name,r.mode,old.source,j+1,r.clauses[j],expand(p).join(' '),effects(p).join(' '),
    outcomes[path],gaps[gap]??outcomes[gap]??'未报缺口',note,reference?link(reference):'',expand(additional).join(' ')]);
 }
 return {i,id:old.material,rev:Number(old.source.split('oldid=')[1]),fp:r.fp,lines:r.clauses.map(c=>hash(c)),parts,
   additional,effects:effects(via),reference,groups:r.groups,path,gap,firstGap:!!first.map.get(key).gap};
});
const data={commit,catalog:{catalog,extra,bridge},entity:entity(),contractDigest:hash(read(resolve(docs,'contracts.json'))),
 receipts:{count:receipts.length,digest:hash(receipts)},rows,disputes};
const stats=verify(data);
data.stats=stats;
const save=(name,s)=>writeFileSync(resolve(dir,'report',name),s,{mode:0o600});
save('closure-clauses.csv',csv(detail));
save('closure-disputes.csv',csv(decisions));
const out=process.argv.includes('--publish')?docs:resolve(dir,'report');
writeFileSync(resolve(out,'closure.json'),JSON.stringify(data).replace(',"rows":[',',\n"rows":[').replaceAll('},{','},\n{')+'\n');
writeFileSync(resolve(out,'closure.csv'),csv([['序号','武将','技能','模式','原文','分句数','最强依赖','复核缺口','操作组合','裁决附加依赖','Effect线索','参考实现'],
 ...rows.map(r=>[r.i,prior[r.i].owner,prior[r.i].name,prior[r.i].mode,prior[r.i].source,r.parts.length,outcomes[r.path],
 gaps[r.gap]??outcomes[r.gap]??'未报缺口',r.parts.map(p=>expand(p).join(' ')).join(' / '),expand(r.additional).join(' '),r.effects.join(' '),r.reference?link(r.reference):''])]));
writeFileSync(resolve(out,'closure-decisions.csv'),csv(decisions.map(r=>r.slice(0,5))));
console.log(stats,data.receipts);
