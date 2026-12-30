import {gate,summaryFor} from './witness/gate.mjs';
import {prepare as probes,omission} from './adjudicate-omissions.mjs';
import {prepare as bindingInputs,bindingPass} from './adjudicate-bindings.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {hash,read,inputs} from './coverage-input.mjs';
import {prior,ready,api} from './adjudicate.mjs';
import {known,reviewed,check,draftCodes} from './adjudicate-review.mjs';
import {canonical,complete,finalPass} from './adjudicate-final.mjs';
import {closed,clauses} from './adjudicate-clauses.mjs';
import {annotated,fixed,audit} from './adjudicate-exceptions.mjs';
import {allNames,allDefinitions,prepare,residual} from './adjudicate-residual.mjs';

const args=parseArgs({options:{work:{type:'string'},publish:{type:'boolean'}}}).values;
const dir=resolve(args.work),root=fileURLToPath(new URL('../../',import.meta.url));
assert(!(dir+'/').startsWith(root));
const {records,errors}=inputs(dir);
assert(!errors.length&&records.every(r=>r.text));
const coverage=read(resolve(dir,'report/coverage.json')),prev=prior(dir);
assert.equal(hash(coverage.rows),prev.summary.prior);
const old=new Map(prev.rows.map(r=>[r.id,r]));
const refs=new Map(Object.entries(allNames).map(([k,n])=>[n,k]));
const unique=a=>[...new Set(a)].sort();
const stages=[],changes=new Map(),tickets=new Map();
for(const [batches,worker] of [[ready,api],[reviewed,check],[complete,finalPass],[closed,clauses],[fixed,audit],[prepare,residual]]){
 const stage=[];
 for(const b of batches(records,dir)){
   const hit=worker.cached(dir,b);
   assert(hit,'Missing response for '+b[0].id);
   stage.push([hit.policy,hit.input,hit.digest]);
   if(worker===audit||worker===residual)for(const r of b)
     (worker===audit?changes:tickets).set(r.id,hit.answer['s'+r.id]);
 }
 stages.push(stage);
}
const index=name=>readFileSync(resolve(root,'docs/unified/p0/'+name+'.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
const versions=new Map(index('versions').map(r=>[r.id,r]));
const handlers=index('handlers'),kinds=new Set(handlers.map(h=>h.kind));
const routes=new Map(index('atom-routes').map(r=>[r.id,r.native.map(e=>e.kind)]));
assert.equal(kinds.size,149);
assert.equal(routes.size,known.size);
const bindings=new Map(),bindingReceipts=[];
const bindingBatches=await bindingInputs(records,dir);
for(const b of bindingBatches){
 const hit=bindingPass.cached(dir,b);
 assert(hit,'Missing binding analysis');
 bindingReceipts.push([hit.policy,hit.input,hit.digest]);
 for(const r of b)bindings.set(r.id,hit.answer['s'+r.id]);
}
const decisions=gate(records,bindingBatches,bindings);
stages.push(bindingReceipts);
const omissions=new Map(),probeReceipts=[];
for(const b of probes(records,dir)){
 const hit=omission.cached(dir,b);
 assert(hit,'Missing signal check');
 probeReceipts.push([hit.policy,hit.input,hit.digest]);
 for(const r of b){
   const slot=r.id.slice(0,-r.key.length);
   if(!omissions.has(slot))omissions.set(slot,[]);
   omissions.get(slot).push({key:r.key,...hit.answer['s'+r.id]});
 }
}
stages.push(probeReceipts);
const drafts=annotated(records,dir),selected=new Map();
const keyFor=x=>refs.get(x);
for(const r of drafts){
 const votes=[draftCodes(r.draft).map(canonical),r.review.needs.map(n=>canonical(n.key)),r.end.add.map(n=>keyFor(n.label))];
 const parts=r.parts.map((p,i)=>{
   const slot=r.id+'p'+(i+1),change=changes.get(slot),ticket=tickets.get(slot);
   const item=change??p;
   let use=ticket?[...item.use.filter(x=>known.has(x)),...ticket.reuse.filter(x=>known.has(x)),...ticket.demand]:item.use;
   let why=ticket?.why??item.why;
   if(!/[\p{L}\p{N}]/u.test(p.text))return {number:i+1,use:['标点'],why:'仅标点，保留定位。'};
   if(use.includes('直接置血')&&/回复|恢复体力/.test(p.text)&&!/交换体力|设为|改为|设置体力/.test(p.text)){
     use=[...use.filter(x=>x!=='直接置血'),'health.recover','数量计算'];
     why+='（保留回复事件，按差值计算回复量。）';
   }
   if(ticket){
     const cited=why.match(/[a-zA-Z]+\.[a-zA-Z0-9]+/g)??[];
     use=[...use,...cited.filter(x=>known.has(x))];
   }
   const probes=omissions.get(slot)??[];
   for(const h of probes){
     if(h.answer==='yes'&&!use.includes(allNames[h.key])){
       use.push(allNames[h.key]);
       why+=' 补充：'+h.why;
     }
   }
   assert(use.length&&use.every(x=>known.has(x)||refs.has(x)||['既有语法','现有组合','规则待定','缺正文'].includes(x)));
   return {number:i+1,use:unique(use),why,probes,method:ticket?'补充':change?'复审':'逐句'};
 });
 const uses=unique(parts.flatMap(p=>p.use));
 const ops=uses.filter(x=>known.has(x)),adds=unique(uses.map(keyFor).filter(Boolean));
 const open=uses.some(x=>['规则待定','缺正文'].includes(x))||!ops.length&&!adds.length;
 const backed=adds.filter(k=>votes.some(v=>v.includes(k)));
 const declaration=uses.includes('既有语法')&&!ops.length&&!adds.length&&
    [r.draft.plan,r.review.reason,r.end.plan].every(s=>s.includes('静态映射'));
 const status=declaration?'静态声明':open?'待核':adds.some(k=>k.startsWith('A'))?'原子候选':adds.length?'DSL候选':'复用候选';
 const quotes=r.draft.proof.map(p=>({...p,matched:!!p.quote&&r.text.includes(p.quote),known:known.has(p.near)}));
 for(const id of r.ids){
   assert(!selected.has(id)&&old.get(id).status==='待核');
   selected.set(id,{group:r.id,parts,ops,adds,backed,status,quotes,
    linked:r.links.map(x=>x[0]),checks:[r.draft.plan,r.review.reason,r.end.plan]});
 }
}
assert.equal(selected.size,642);
const legacy={candidate:'复用候选','known-difference':'已知差异','possible-difference':'疑似差异','known-unresolved':'待释义',unavailable:'缺正文'};
const type={'复用':'复用候选','扩展DSL':'DSL候选','新增原子':'原子候选'};
const rows=coverage.rows.map(r=>{
 const v=versions.get(r.id),g=old.get(r.index),fresh=selected.get(r.index);
 assert.equal(v.ruleFingerprint,r.fingerprint);
 const {ops,adds,status}=fresh??(g?{ops:g.ops,adds:[...g.syntax,...g.atom],status:type[g.status]}:
   {ops:r.review?.accepted??[],adds:[],status:legacy[r.status]});
 assert(status&&ops.every(o=>routes.has(o))&&adds.every(k=>allNames[k]));
 const effects=unique(ops.flatMap(o=>routes.get(o)));
 assert(effects.every(k=>kinds.has(k)));
 return {id:r.index,material:r.id,owner:r.owner,name:r.name,mode:r.mode,history:r.history,source:r.source,
  fingerprint:r.fingerprint,previous:g?.status??r.status,status,ops,adds,effects,binding:v.status,scope:r.installed?.scope,gate:decisions.get(r.index),observation:bindings.get(r.index),...fresh};
});
assert.equal(rows.length,2648);
const subset=rows.filter(r=>r.parts);
const count=rs=>Object.fromEntries(unique(rs.map(r=>r.status)).map(k=>[k,rs.filter(r=>r.status===k).length]));
const summary={batches:stages.map(s=>s.length),receiptHash:hash(stages),groups:drafts.length,
 segments:drafts.flatMap(r=>r.parts).length,exceptions:changes.size,supplements:tickets.size,
 current:count(subset.filter(r=>!r.history)),historical:count(subset.filter(r=>r.history)),total:count(subset),
 all:count(rows),allGaps:count(rows.filter(r=>old.has(r.id)))};
console.log(summary);
const needs=Object.keys(allNames).map(k=>{
 const matches=rows.filter(r=>r.adds.includes(k)),recent=matches.filter(r=>r.parts);
 const repeated=recent.filter(r=>r.backed.includes(k));
 return {k,name:allNames[k],definition:allDefinitions[k],n:matches.length,current:matches.filter(r=>!r.history).length,
   previous:matches.length-recent.length,repeated:repeated.length,texts:new Set(repeated.map(r=>r.fingerprint)).size,
   ids:matches.map(r=>r.id),examples:repeated.map(r=>r.id)};
}).filter(n=>n.n).sort((a,b)=>b.n-a.n);
console.log(needs.map(n=>n.k+'='+n.n+'/'+n.repeated).join(' '));
const cell=x=>{const s=String(x??'');return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'};
const csv=t=>'\uFEFF'+t.map(row=>row.map(cell).join(',')).join('\n')+'\n';
const save=(p,x)=>writeFileSync(p,x,{mode:0o600});
const header=['序号','武将','技能','模式','历史','原文','前轮','本轮','已有操作候选','增量候选','多轮支持的增量','关联Effect线索','程序登记','分句映射'];
const fields=r=>[r.id,r.owner,r.name,r.mode,r.history,r.source,r.previous,r.status,r.ops.join(' '),r.adds.join(' '),r.backed?.join(' '),
 r.effects.join(' '),r.binding,r.parts?.map(p=>p.number+'='+p.use.join('+')).join(' / ')];
const dest=resolve(dir,'report/adjudication');
save(dest+'.json',JSON.stringify({summary,stages,needs,rows},null,2));
save(dest+'.csv',csv([[...header,'分句理由','同文组','引用版本序号'],...subset.map(r=>[...fields(r),r.parts.map(p=>p.number+' '+p.why).join(' / '),r.group,r.linked.join(' ')])]));
const directions={host:'核对宿主',ruling:'查规则释义',different:'定位差异',consistent:'模型未发现差异'};
const issues=rows.filter(r=>r.observation);
assert.equal(issues.length,19);
save(dest+'-bindings.csv',csv([['序号','武将','技能','模式','原文','登记状态','现有审核依据','程序核对','模型判断','原文含义','程序证据','最小分辨场景','建议','候选操作','增量线索'],
 ...issues.map(r=>{const v=r.observation;return [r.id,r.owner,r.name,r.mode,r.source,r.status,r.scope,summaryFor(r.gate),directions[v.kind],v.rule,v.actual,v.example,v.action,v.ops.join(' '),v.more.join(' ')];})]));
const table=csv([header,...rows.map(fields)]);
const matrix=csv([['编号','名称','接口范围','现行','全部','上轮保留','本轮多次支持','多次支持去重正文','本轮多次支持序号','全部序号'],
 ...needs.map(n=>[n.k,n.name,n.definition,n.current,n.n,n.previous,n.repeated,n.texts,n.examples.join(' '),n.ids.join(' ')])]);
save(dest+'-all.csv',table);
save(dest+'-needs.csv',matrix);
if(args.publish){
 const path=resolve(root,'docs/unified/adjudication');
 save(path+'.csv',table);
 save(path+'-needs.csv',matrix);
}
if(args.publish){
 const columns=['复用候选','DSL候选','原子候选','静态声明','待核'];
 const section=(k,v)=>'| '+k+' | '+columns.map(c=>v[c]??0).join(' | ')+' |';
 const nA=needs.filter(n=>n.k.startsWith('A')).length;
 const list=[
 '# P0 逐句需求与版本总表','',
 '[全库 2,648 个版本](adjudication.csv) · [从能力反查版本](adjudication-needs.csv) · [原操作及 Effect 路径](p0/README.md)','',
 '本次从[上轮归并](gap-reduction.md)的 642 个待核版本开始。同一武将、同一技能、同一模式、同一正文指纹共形成 '+summary.groups+' 组，切分出 '+summary.segments+' 段（含纯标点）。逐版本展开时保留历史修订、原序号和来源。其余版本沿用已有证据。','',
 '| 范围 | '+columns.join(' | ')+' |','| --- | ---: | ---: | ---: | ---: | ---: |',
 section('本轮现行',summary.current),section('本轮历史',summary.historical),section('本轮合计',summary.total),section('原 1,948 项合计',summary.allGaps),
 '','原子候选优先于 DSL 候选。一个版本可以同时引用多个增量。静态声明指只提供命名对照的材料。全库另有 680 个前轮复用候选、下表 19 个登记特例，以及只有“未知”的窥目（序号 887）。这些状态均未自动改判。','',
 '## 需求列表','',
 '汇总后有 '+nA+' 类原子候选和 '+(needs.length-nA)+' 类 DSL 候选。每个编号在清单中只列一次。上轮只用已归类的版本提议了 18 类，旧清单未纳入这批待核项。候选可能通过扩展现有操作或模板合并，数量不能当作必须新增的运行时操作数。','',
 '多轮支持指分句结论也曾被前三轮之一提出。同一模型的重复判断仍可能有共同错误。优先检查多份独立正文共同要求的接口，先用现有后端尝试表达。没有足够证据说明这些接口彼此不可替代或已经达到全局最小。','',
 '| 编号 | 候选能力 | 现行 | 含历史 | 本轮多轮支持的不同正文 | 例证序号 |',
 '| --- | --- | ---: | ---: | ---: | --- |',
 ...needs.map(n=>'| '+[n.k,n.definition,n.current,n.n,n.texts,(n.examples.length?n.examples:n.ids).slice(0,3).join('、')].join(' | ')+' |'),
 '','## 已绑定程序特例','',
 '单独提供对应程序及材料给模型，生成分辨场景。模型没有发现差异不表示审核通过。按固定原文指纹和程序运行[有界核对](contracts.md)，不把无反例或模型同意当作通过。原登记状态单独保留。','',
 '| 序号 | 武将 | 技能 | 登记状态 | 程序核对 |','| --- | --- | --- | --- | --- |',
 ...issues.map(r=>'| '+[r.id,r.owner,r.name,r.status,summaryFor(r.gate)].join(' | ')+' |'),
 '','## 证据范围和重建','',
 '总表用材料 ID 和正文指纹连接版本登记，用操作 ID 连接 298 条原子路径并校验关联的 Effect 均在 149 类处理器中。关联仅代表候选操作可能使用的原生后端。完整路径另见 [handlers.jsonl](p0/handlers.jsonl)。空栏可能是纯查询或没有可关联的原生路径。','',
 '在前两轮同一私有工作目录运行。需要固定页面、coverage.json、gaps.json 和通过环境提供的 OPENAI_API_KEY。仅向 API 提交公开规则及程序资料。分析结果不进入引擎。批次与预算可按实际使用量调整，预算按目录内回执累计估算。前四步遇到截断时设置 P0_SPLIT=1 重跑对应步骤，仅拆分未完成的批次。最后一行可完全离线重建。','',
 '```sh',...['adjudicate','adjudicate-review','adjudicate-final','adjudicate-clauses','adjudicate-exceptions','adjudicate-residual','adjudicate-bindings','adjudicate-omissions'].map(n=>'node tools/skill-materials/'+n+'.mjs --work ../api-p0 --send --budget-micros 14600000'),
 'node tools/skill-materials/adjudicate-report.mjs --work ../api-p0 --publish','```','',
 '私有 report/adjudication.csv 含逐句理由，adjudication-bindings.csv 含 19 项规则、程序、场景与建议，adjudication.json 保存候选证据和回执摘要。仅发布结构化索引。','',
 '有效批次数依次为 '+summary.batches.join('、')+'。本轮 '+summary.exceptions+' 个分句另做例外检查，'+summary.supplements+' 个分句补充判读。另按显式规则术语独立检查 '+omissions.size+' 个分句的可能遗漏，术语本身不授予能力。回执摘要 `'+summary.receiptHash+'`。',''];
 save(resolve(root,'docs/unified/adjudication.md'),list.join('\n'));
}
