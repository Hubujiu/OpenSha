import {supported} from './gap-evidence.mjs';
import {adjustments,normalized,normal} from './normalize-gaps.mjs';
import {ready,fourth,concepts} from './resolve-gaps.mjs';
import {verified,fifth,keyOf} from './verify-gaps.mjs';
import {inputs,hash,read} from './coverage-input.mjs';
import {recovered,first} from './consolidate.mjs';
import {groupsReady,second} from './reduce-gaps.mjs';
import {challengeReady,reviewed,third} from './challenge-gaps.mjs';
import {writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const args=parseArgs({options:{work:{type:'string'},publish:{type:'boolean'}}}).values;
const dir=resolve(args.work),root=fileURLToPath(new URL('../../',import.meta.url));
assert(!(dir+'/').startsWith(root));
const {records,errors}=inputs(dir);
assert.equal(errors.length,0);
const prior=read(resolve(dir,'report/coverage.json'));
const receipts=[],extra=new Map(),adjudicated=new Map(),checks=new Map();
for(const [batches,pass] of [[recovered,first],[groupsReady,second],[challengeReady,third],[ready,fourth],[normalized,normal],[verified,fifth]]){
 const stage=[];
 for(const b of batches(records,dir)){
   const hit=pass.cached(dir,b);
   assert(hit,'Incomplete stage '+(receipts.length+1)+' batch '+b[0].id);
   stage.push([hit.policy,hit.input,hit.digest]);
   if(pass===fourth)for(const r of b)adjudicated.set(r.id,hit.answer['s'+r.id]);
   if(pass===fifth)for(const r of b)checks.set(r.id+':'+keyOf(r.check),hit.answer['s'+r.id]);
   if(pass===third)for(const {id} of b)extra.set(id,hit.answer['s'+id]);
 }
 receipts.push(stage);
}
const uniq=a=>[...new Set(a)].sort();
const adjust=adjustments(records,dir);
const rows=reviewed(records,dir).map(({id,review})=>{
 const old=prior.rows[id],v={...adjudicated.get(id),...adjust.get(id)};
 const trials=uniq(v.primitive.map(keyOf)).map(key=>{
   const check=checks.get(id+':'+key);
   assert(check);
   const backend=extra.get(id)?.atom.find(a=>a.key===concepts[key])?.backend;
   return {...check,key,backend,aligned:supported(key,records[id].text,check.why)};
 });
 // A resource is a scoped counter with a floor, not a separate store.
 const evidence=trials.filter(a=>a.decision==='need'&&a.aligned).map(a=>({...a,key:a.key==='A35'?'A08':a.key}));
 const atom=uniq(evidence.map(a=>a.key)),syntax=uniq(v.grammar.map(keyOf));
 const ops=uniq([...v.ops,...trials.filter(a=>a.decision==='reuse').flatMap(a=>a.replace)]);
 const flags=[];
 if(trials.some(a=>a.decision==='need'&&!a.aligned))flags.push('原子与原文或理由缺少共同证据');
 if(v.unknown.trim())flags.push('前提待核');
 if(!ops.length&&!atom.length)flags.push('缺操作依据');
 if(trials.some(a=>a.decision==='uncertain'||(a.decision==='reuse'&&!a.replace.length)))flags.push('替代依据不足');
 if(!syntax.length&&!atom.length&&!trials.length&&/缺少|无法|需扩展|未能表达|不支持|未覆盖|未体现/.test(v.why))flags.push('复用理由存在保留');
 return {id,owner:old.owner,name:old.name,mode:old.mode,history:old.history,source:old.source,
  fingerprint:old.fingerprint,prior:old.status,ops,syntax,atom,flags,review,challenge:extra.get(id),trials,evidence,reason:[v.why,v.note].filter(Boolean).join(" / "),block:v.unknown};
});
assert.equal(rows.length,1948);
const peers=Map.groupBy(rows,r=>JSON.stringify([r.fingerprint,r.mode,r.owner,r.name]));
for(const list of peers.values()){
 if(new Set(list.map(r=>JSON.stringify([r.syntax,r.atom]))).size>1)
   for(const r of list)r.flags.push('同人同模式同文结论冲突');
}
for(const r of rows)r.status=r.flags.length?'待核':r.atom.length?'新增原子':r.syntax.length?'扩展DSL':'复用';
const counts=rs=>Object.fromEntries(['复用','扩展DSL','新增原子','待核'].map(s=>[s,rs.filter(r=>r.status===s).length]));
const current=rows.filter(r=>!r.history);
const flags=uniq(rows.flatMap(r=>r.flags)).map(f=>[f,rows.filter(r=>r.flags.includes(f)).length]);
const summary={prior:prior.summary.detailDigest,receiptHash:hash(receipts),batches:receipts.map(s=>s.length),
 challenged:extra.size,total:counts(rows),current:counts(current),history:counts(rows.filter(r=>r.history)),
 bySource:Object.fromEntries(['mapping-gap','unclear'].map(s=>[s,counts(rows.filter(r=>r.prior===s))]))};
const demand=(r,k)=>r.atom.includes(k)||r.syntax.includes(k);
const needs=Object.entries({...concepts,A08:"按来源、持有者和作用域读写具名标记或资源，校验余额下限"}).map(([key,label])=>{
 const hits=rows.filter(r=>demand(r,key)),ok=hits.filter(r=>!r.flags.length);
 const eligible=ok.filter(r=>!r.history),sample=eligible[0]??ok[0];
 return {key,label,current:eligible.length,historical:ok.length-eligible.length,open:hits.length-ok.length,
  texts:new Set(ok.map(r=>r.fingerprint)).size,sample:sample?.id,near:sample?.evidence.find(a=>a.key===key)?.near};
}).filter(n=>n.current+n.historical+n.open).sort((a,b)=>b.current-a.current||b.historical-a.historical);
console.log(summary);
console.log(needs.map(n=>n.key+'='+n.current+'+'+n.historical).join(' '));
const cell=x=>{
 const s=String(x??'');
 return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
};
const header=['序号','武将','技能','模式','历史','原文修订','原分类','归并结论','可复用原子','DSL候选','原子候选','待核原因','最近原子','后端线索'];
const fields=r=>[r.id,r.owner,r.name,r.mode,r.history,r.source,r.prior,r.status,r.ops.join(' '),
 r.syntax.join(' '),r.atom.join(' '),r.flags.join(' '),r.evidence.map(a=>a.key+'='+a.near).join(' '),
 r.evidence.filter(a=>a.backend).map(a=>a.key+'='+a.backend).join(' ')];
const csv=table=>'\uFEFF'+table.map(row=>row.map(cell).join(',')).join('\n')+'\n';
const save=(path,s)=>writeFileSync(path,s,{mode:0o600});
const matrix=csv([['编号','能力','现行','历史','独立正文','待核','样例序号','最近原子','非待核序号'],
 ...needs.map(n=>[n.key,n.label,n.current,n.historical,n.texts,n.open,n.sample,n.near,
   rows.filter(r=>!r.flags.length&&demand(r,n.key)).map(r=>r.id).join(' ')])]);
save(resolve(dir,'report/increments.csv'),matrix);
save(resolve(dir,'report/gaps.json'),JSON.stringify({summary,needs,rows,receipts},null,2));
save(resolve(dir,'report/gaps.csv'),csv([[...header,'归并依据','按能力复核理由','未决前提','前轮理由'],
 ...rows.map(r=>[...fields(r),r.reason,r.trials.map(a=>a.key+' '+a.decision+' '+a.why).join(' / '),r.block,r.review.reason])]));
if(args.publish){
 const path=resolve(root,'docs/unified/gap-reduction');
 save(path+'-needs.csv',matrix);
 save(path+'.csv',csv([header,...rows.map(fields)]));
 const lines=['# P0 映射缺口归并','',
 '[逐版本清单](gap-reduction.csv)沿用[全库解析](api-coverage.md)的序号和修订。仅纳入此前的 1,399 项映射缺口与 549 项不明确版本。其余 700 项不改判。','',
 '| 范围 | 复用候选 | 仅需扩展 DSL | 涉及新增原子 | 待核 |',
 '| --- | ---: | ---: | ---: | ---: |',
 ...Object.entries({...summary.bySource,现行:summary.current,历史:summary.history,合计:summary.total}).map(([k,v])=>'| '+k+' | '+Object.values(v).join(' | ')+' |'),
 '','上两行按来源分组，接着两行按版本分组。每行四列互斥。待核优先，其次新增原子、DSL、复用。一个版本可能同时需要多个增量。复用表示模型给出现有操作组合，未编译或证明等价。','',
 '## 待核原因','', '下列原因可重叠。证据不足的需求仍留在私有报告的 trials 中，不自动降级为可复用。','',
 ...flags.map(([f,n])=>'- '+f+'（'+n+'）'),'',
 '## 候选增补清单','',
 '[按能力反查版本](gap-reduction-needs.csv)。按操作语义编号去重。每个保留项至少有一个非待核版本明确要求它。删去该项会留下该版本的需求未分配。这个最小性仅对本次选定的组合成立，其他等价分解可能进一步缩减。按现行版本数降序，现行为零的只用于历史兼容。待核列不计入增补依据。','',
 '| 编号 | 所需能力 | 现行 | 历史 | 不同正文 | 待核 | 例证序号 | 最近但疑似不足的操作 |',
 '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |',
 ...needs.filter(n=>n.sample!=null).map(n=>'| '+[n.key,n.label,n.current,n.historical,n.texts,n.open,n.sample,n.near??''].join(' | ')+' |'),
 '','A35 的自定义标记和 A08 的资源余额合并为 A08，资源扣减额外检查余额下限。D 编号只组合已有数据与动作。A 编号要求暴露运行时读写或结算能力，可能有现成 Effect 可封装。最近原子和后端线索均由模型提出，已校验名称，未验证行为等价。仅待核版本提到的候选如下。','',
 ...needs.filter(n=>n.sample==null).map(n=>'- '+n.key+' '+n.label+'（'+n.open+'）'),
 '','## 回执与复用','',
 '六轮有效批次数分别为 '+summary.batches.join('、')+'。第一轮与第二轮均覆盖全部 1,948 项。第三轮复查 '+extra.size+' 项，包括前两轮任一建议增加原子、第二轮仍缺操作依据或有疑问的版本。第四轮将全量原文、已筛选的候选操作和疑点重新归类。第五轮补充缺口编号，排除明确表示无新增需求或前轮未提示短板的提议，保留 '+adjust.size+' 条补充记录。第六轮按原子聚合，对照完整目录逐条反驳。新增原子需要第六轮逐条支持，并在原文和反例理由两边均命中对应[术语](../../tools/skill-materials/gap-evidence.mjs)。直接写体力与回复至某值、技能状态切换与技能类别查询等容易混淆的操作需另行排除。术语筛选可能错过同义表达，也无法排除所有误判。最终仍有未决前提、缺少操作或替代依据、复用理由带有缺失提示、同武将同模式同文增量冲突时，整项待核。','',
 '沿用全库解析的私有工作目录及 report/coverage.json。前六条需要 OPENAI_API_KEY，按同一目录累计估算费用。去掉 --send 可查看缺失批次。若有不完整回复，设置 P0_SPLIT=1 重跑对应阶段，首轮缺失批次拆成每批五条，第五轮每批五条，其余每批四条。第三轮若仍有截断，加 P0_SINGLE=1 仅补缺失单项。第三轮单项或第五轮拆分仍截断时，加 P0_BRIEF=1 请求简短理由。最后一条离线生成公开清单，私有 report/gaps.csv 和 gaps.json 另含详细理由。','',
 '```sh',...['consolidate','reduce-gaps','challenge-gaps','resolve-gaps','normalize-gaps','verify-gaps'].map(n=>'node tools/skill-materials/'+n+'.mjs --work ../api-p0 --send --budget-micros 8100000'),
 'node tools/skill-materials/gap-report.mjs --work ../api-p0 --publish','```','',
 '输入明细摘要 `'+summary.prior+'`','', '有效回执摘要 `'+summary.receiptHash+'`',''];
 save(path+'.md',lines.join('\n'));
}
