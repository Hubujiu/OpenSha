// The report is deliberately separate from the compiler's trust inputs.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {data,hash,inputs} from './coverage-input.mjs';
import {atoms,batches,policy,validate} from './coverage-api.mjs';
import {combined,repairPolicy} from './coverage-repair.mjs';
import {auditPolicy,prepare,audit,second,library} from './coverage-audit.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const counts=values=>Object.fromEntries([...new Set(values)].sort().map(k=>[k,values.filter(x=>x===k).length]));
const sorted=values=>[...new Set(values)].sort();
function save(path,value){
 const temp=path+'.'+process.pid+'.tmp';
 writeFileSync(temp,value,{mode:0o600});renameSync(temp,path);
}
const csvCell=value=>{
 const s=String(value??'');
 return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
};
export async function collect(dir){
 const {records,errors}=inputs(dir);
 assert.equal(errors.length,0);
 assert(records.every(x=>x.text),'Missing source');
 const lib=await library();
 const installed=new Map(lib.installed.rows.map(x=>[x.reference.material,x]));
 const compiled=new Map(lib.compiled.skills.map(x=>[x.evidence.material.materialId,x]));
 const links=data('capability-links'),evidence=data('evidence');
 const facts=new Map(evidence.analyzed.map(r=>[r.id,r.facts.atom.map(([tag])=>tag)]));
 const unresolved=new Set(links.filter(r=>r.status==='gap').map(r=>r.tag));
 const groups=batches(records),checks=await prepare(records,dir,lib);
 assert.equal(groups.length,checks.length,'Incomplete first pass');
 const result=new Map(),receipts=[];
 for(const [i,batch] of groups.entries()){
   const one=combined(dir,batch),two=second.cached(dir,checks[i]);
   assert(two,'Missing review for batch '+batch[0].id);
   const plans=validate(batch,one.answer),reviews=audit(checks[i],two.answer);
   receipts.push([one.input,one.digest,one.repair??null,two.input,two.digest]);
   for(const [j,plan] of plans.entries()){
     const review=reviews[j];
     assert(!result.has(plan.id));
     assert.equal(checks[i][j].id,plan.id);
     result.set(plan.id,{...plan,review});
   }
 }
 const rows=records.map(({row:r,index,text})=>{
   const record={id:r.id,index,page:r.source.pageId,revision:r.source.revisionId,source:r.source.revisionUrl,
     fingerprint:r.ruleFingerprint,owner:r.generalName??r.declaredOwner,name:r.name,mode:r.version,history:r.historical??null};
   const plan=result.get(index);
   if(!plan){
     assert.equal(text,'未知');assert.equal(record.page,16786);
     return {...record,status:'unavailable',issues:['source'],steps:[],tags:[],openTags:[]};
   }
   const prior=installed.get(r.id),program=compiled.get(r.id);
   const {steps,gaps,review}=plan;
   assert(steps.every(s=>s.action.trim()),'Incomplete clause');
   const tags=sorted(facts.get(r.id)),openTags=tags.filter(t=>unresolved.has(t));
   const issues=sorted([...gaps.map(x=>x.kind),review.category,...(openTags.length?['noWitness']:[])].filter(v=>v!=='none'));
   // Preserve every signed review. The model can only add hypotheses.
   const status=prior&&['narrower','different','wider'].includes(prior.status)?'known-difference':
     prior?.status==='unresolved'?'known-unresolved':
     review.verdict==='difference'?'possible-difference':
     review.verdict==='unclear'||issues.includes('ambiguity')?'unclear':
     issues.length||review.verdict==='gap'?'mapping-gap':'candidate';
   return {...record,status,issues,tags,openTags,
     installed:prior?{key:prior.key,status:prior.status,scope:prior.scope,rules:prior.programs.map(p=>p.id)}:null,
     compiled:program?hash(program.compiled):null,steps,gaps,review};
 });
 assert.equal(new Set(rows.map(r=>r.id)).size,records.length);
 assert.equal(result.size,evidence.analyzed.length);
 const mechanisms=links.map(({tag,status,remaining})=>{
   const selected=rows.filter(r=>r.tags.includes(tag));
   return {tag,status,versions:selected.length,current:selected.filter(r=>!r.history).length,
     distribution:counts(selected.map(r=>r.status)),remaining};
 }).sort((a,b)=>b.versions-a.versions);
 const summary={scope:'material-only',policy,repairPolicy,auditPolicy,plan:lib.compiled.planDigest,
   sources:rows.length,analyzed:result.size,clauses:rows.reduce((s,r)=>s+r.steps.length,0),
   installed:installed.size,compiled:compiled.size,compiledGroups:lib.compiled.heroes.length,
   compiledAndInstalled:rows.filter(x=>x.installed&&x.compiled).length,
   statuses:counts(rows.map(x=>x.status)),current:counts(rows.filter(r=>!r.history).map(r=>r.status)),
   historical:counts(rows.filter(r=>r.history).map(r=>r.status)),overlappingIssues:counts(rows.flatMap(r=>r.issues)),
   knownAtoms:atoms.length,suggested:sorted(rows.flatMap(r=>r.steps.flatMap(s=>s.atoms))).length,
   retained:sorted(rows.flatMap(r=>r.review?.accepted??[])).length,
   reviewFlags:rows.filter(r=>r.review?.invalid).length,
   batches:receipts.length,receiptDigest:hash(receipts),detailDigest:hash(rows)};
 return {summary,mechanisms,rows,receipts};
}
if(import.meta.main){
 const args=parseArgs({options:{work:{type:'string'},publish:{type:'boolean'}}}).values;
 const dir=resolve(args.work);
 if((dir+'/').startsWith(root))throw Error('Use a private directory');
 const {summary,mechanisms,rows,receipts}=await collect(dir);
 const output=resolve(dir,'report');
 mkdirSync(output,{recursive:true,mode:0o700});
 const table=[['序号','武将','技能','模式','历史','来源修订','结论','已有程序','来源编译','缺口类别','未见证机制','复核保留的候选','剔除候选','复核意见','建议','已有核对说明']];
 const ledger=rows.map(r=>{
   const kept=r.review?.accepted??[];
   table.push([r.index,r.owner,r.name,r.mode,r.history,r.source,r.status,r.installed?.rules.join(' '),r.compiled?'是':'否',
     r.issues.join(' '),r.openTags.join(' '),kept.join(' '),r.review?.rejected.join(' '),r.review?.reason,r.review?.suggestion,r.installed?.scope]);
   return [r.index,r.page,r.revision,r.status,r.issues,r.openTags,r.steps.map(s=>s.atoms.filter(a=>kept.includes(a))),r.installed?.rules??[],!!r.compiled];
 });
 const pub={summary,mechanisms,columns:['index','page','revision','status','issues','openTags','perClauseCandidates','installedRuleIds','sourceCompiled'],ledger};
 save(resolve(output,'coverage.json'),JSON.stringify({summary,mechanisms,rows,receipts},null,2)+'\n');
 save(resolve(output,'coverage.csv'),'\uFEFF'+table.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n');
 if(args.publish){
   const dest=resolve(root,'docs/unified/api-coverage');
   save(dest+'.json',JSON.stringify(pub,null,2)+'\n');
   const visible=table.map(row=>row.slice(0,13).map(csvCell).join(','));
   save(dest+'.csv',visible.join('\n')+'\n');
   const lines=['| 主结论 | 现行 | 历史 | 合计 |','| --- | ---: | ---: | ---: |'];
   for(const k of Object.keys(summary.statuses)){
     lines.push(['| '+k,summary.current[k]??0,summary.historical[k]??0,summary.statuses[k]+' |'].join(' | '));
   }
   lines.push('', '本次核对 '+summary.sources+' 个版本。其中 '+summary.analyzed+' 个有正文，共 '+summary.clauses+
     ' 个分句。覆盖 '+summary.knownAtoms+' 项登记操作的目录中，首轮引用 '+summary.suggested+
     ' 项，二次复核后保留 '+summary.retained+' 项候选。', '',
     '既有程序可对照 '+summary.installed+' 个已安装技能绑定，'+summary.compiled+
     ' 个版本可从材料复编，二者重合 '+summary.compiledAndInstalled+' 项。');
   const doc=readFileSync(dest+'.md','utf8');
   const updated=doc.replace(/<!-- counts -->[\s\S]*?(?=\n\n同一版本)/,'<!-- counts -->\n\n'+lines.join('\n'));
   save(dest+'.md',updated);
 }
 console.log(summary);
}
