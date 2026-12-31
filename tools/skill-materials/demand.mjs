import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {families} from './rule-families.mjs';
import {checkPublished,unavailable,vocabulary,fingerprint} from './evidence.mjs';
import {auditCapabilityLinks,readCapabilityInputs} from './capabilities.mjs';
import {verifySnapshot} from './verify.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const source=resolve(root,'content/skill-materials');
const report=resolve(root,'docs/unified/rule-demand.md');
const read=name=>JSON.parse(readFileSync(resolve(source,name+'.json'),'utf8'));
const compare=(a,b)=>a<b?-1:a>b?1:0;
const distinct=xs=>[...new Set(xs)].sort(compare);
const dimensions=Object.keys(vocabulary);
function unique(rows,what,key='id'){
  const map=new Map();
  for(const row of rows){
    assert(row[key]&&!map.has(row[key]),'Duplicate or missing '+what+' '+row[key]);
    map.set(row[key],row);
  }
  return map;
}

// Every rule family has a disjoint effect vocabulary. Inputs are source
// observations, never executable programs. Preserve multiple uses of the
// same label at distinct positions and distinguish the type field (0).
export function partition(definitions){
  unique(definitions,'family');
  const mapping=new Map();
  for(const d of definitions){
    assert(d.title&&d.check&&d.parameters.length&&d.atoms.length,'Empty contract '+d.id);
    assert.equal(distinct(d.parameters).length,d.parameters.length,'Repeated slot '+d.id);
    for(const tag of d.atoms){
      assert(!mapping.has(tag),'Ambiguous family '+tag);
      mapping.set(tag,d.id);
    }
  }
  assert.deepEqual(distinct(mapping.keys()),distinct(vocabulary.atom),'Incomplete evidence partition');
  return mapping;
}
export function byClause(facts){
  const parts=new Map();
  for(const group of dimensions)for(const [label,positions] of facts[group])for(const n of positions){
    if(!parts.has(n))parts.set(n,{position:n});
    (parts.get(n)[group]??=[]).push(label);
  }
  return [...parts.values()].sort((a,b)=>a.position-b.position);
}
function availability(m){
  if(m.status==='gap')return 'gap';
  assert(m.status==='candidate'&&m.witnesses?.length,'Missing bounded witness '+m.tag);
  return m.witnesses.some(w=>Number.isSafeInteger(w.rule))?'candidate':'lowering';
}
function compileOne(skill,decision,absent,map,atoms,owners){
  const inclusion=skill.generalId?owners.get(skill.generalId)?.inclusion:'unlinked';
  assert(['included','reference','unlinked'].includes(inclusion),'Invalid material owner '+skill.id);
  const row={
    id:skill.id,page:skill.source.pageId,revision:skill.source.revisionId,
    inclusion,owner:skill.generalId??null,ownerName:skill.generalName??skill.declaredOwner,
    name:skill.name,version:skill.version,historical:skill.historical??null,
    derived:skill.derived,ruleFingerprint:skill.ruleFingerprint,
  };
  if(absent){
    assert(!decision&&absent.reason==='source-unavailable'&&unavailable(skill),'False source gap '+row.id);
    return {...row,missing:absent.reason,flags:[],clauses:[],needs:[],blocked:[]};
  }
  assert(skill.index,'No clause index '+row.id);
  checkPublished(decision,skill);
  const clauses=byClause(decision.facts);
  const needs=decision.facts.atom.map(([tag,positions])=>({
    tag,positions,family:map.get(tag),evidence:availability(atoms.get(tag)),
  }));
  const blocked=distinct(needs.filter(x=>x.evidence!=='candidate').map(x=>x.family));
  return {...row,flags:decision.flags,clauses,needs,blocked};
}
function counts(rows){
  const historical=rows.filter(r=>r.historical).length;
  return {
    versions:rows.length,current:rows.length-historical,historical,
    derived:rows.filter(r=>r.derived).length,
    generals:new Set(rows.filter(r=>r.inclusion==='included').map(r=>r.owner)).size,
    referenceVersions:rows.filter(r=>r.inclusion==='reference').length,
    unlinked:rows.filter(r=>!r.owner).length,
    texts:new Set(rows.map(r=>r.ruleFingerprint)).size,
    flagged:rows.filter(r=>r.flags.length).length,
  };
}

// Count a version once per family even if it needs multiple atoms or
// occurrences. A same-clause context is a lead for review, not a dependency
// edge. Only a separate checked compiler can establish execution order.
function summarize(d,rows,atoms){
  const members=rows.filter(r=>r.needs.some(n=>n.family===d.id));
  const gaps=members.filter(r=>r.blocked.includes(d.id));
  const contexts=new Map();
  for(const r of members){
    const seen=new Set();
    for(const clause of r.clauses){
      if(!clause.atom?.some(tag=>d.atoms.includes(tag)))continue;
      for(const dim of dimensions)if(dim!=='atom')
        for(const label of clause[dim]??[])seen.add(dim+'.'+label);
    }
    for(const key of seen)contexts.set(key,(contexts.get(key)??0)+1);
  }
  const cooccurs=[...contexts].sort(([a,n],[b,m])=>m-n||compare(a,b));
  const labels=d.atoms.map(tag=>{
    const evidence=availability(atoms.get(tag));
    const selected=members.filter(r=>r.needs.some(n=>n.tag===tag));
    const cites=selected.flatMap(r=>r.needs.find(n=>n.tag===tag).positions);
    const {witnesses,scope,remaining}=atoms.get(tag);
    return {tag,evidence,...counts(selected),citations:cites.length,
      rules:distinct((witnesses??[]).flatMap(w=>w.rule?[w.rule]:[])),
      operations:distinct((witnesses??[]).flatMap(w=>w.atoms.map(a=>a.id))),
      scope,remaining};
  });
  return {...d,atoms:labels,...counts(members),cooccurs,gaps:gaps.length,
    single:gaps.filter(r=>r.blocked.length===1).length};
}

// A greedy, reproducible build order. Ties favor the family touching more
// distinct versions, then its stable name. It is not an optimality claim.
export function orderByMissing(rows){
  const pending=rows.filter(r=>r.blocked.length).map(r=>new Set(r.blocked)),order=[];
  while(pending.some(p=>p.size)){
    const steps=new Map();
    for(const p of pending)for(const key of p){
      const s=steps.get(key)??{family:key,only:0,affected:0};
      s.affected++;s.only+=Number(p.size===1);
      steps.set(key,s);
    }
    const best=[...steps.values()].sort((a,b)=>b.only-a.only||b.affected-a.affected||compare(a.family,b.family))[0];
    for(const p of pending)p.delete(best.family);
    order.push({...best,remaining:pending.filter(p=>p.size).length});
  }
  return order;
}
export function deriveDemand(skills,evidence,mechanisms,generals){
  const owners=unique(generals,"general");
  const map=partition(families),atoms=unique(mechanisms,'atom','tag');
  assert.deepEqual(distinct(atoms.keys()),distinct(map.keys()),'Incomplete capability links');
  const known=unique(skills,'source'),analyzed=unique(evidence.analyzed,'analysis'),missing=unique(evidence.missing,'gap');
  assert.equal(known.size,evidence.total);
  assert.equal(analyzed.size+missing.size,known.size);
  const rows=distinct(known.keys()).map(id=>compileOne(known.get(id),analyzed.get(id),missing.get(id),map,atoms,owners));
  const groups=families.map(d=>summarize(d,rows,atoms));
  const status=kind=>rows.filter(r=>r.needs.some(n=>n.evidence===kind)).length;
  const pending=rows.filter(r=>r.blocked.length);
  const summary={...counts(rows),analyzed:analyzed.size,missing:missing.size,
    noTrigger:rows.filter(r=>!r.missing&&!r.clauses.some(c=>c.trigger)).length,
    atoms:map.size,families:groups.length,gap:status('gap'),lowering:status('lowering'),
    either:pending.length,both:status('gap')+status('lowering')-pending.length,
    multiple:pending.filter(r=>r.blocked.length>1).length,
    clauses:rows.reduce((n,r)=>n+r.clauses.length,0),
    citations:rows.reduce((n,r)=>n+r.needs.reduce((x,a)=>x+a.positions.length,0),0)};
  const order=orderByMissing(rows);
  assert.equal(order.reduce((n,a)=>n+a.only,0),summary.either);
  return {schema:1,admission:'material-only',reviewStatus:'unreviewed',
    summary,order,groups,rows};
}
export async function demand(){
  await verifySnapshot(source);
  const inputs=readCapabilityInputs();
  const {mechanisms,versions}=auditCapabilityLinks(inputs);
  const report=deriveDemand([...read('skills'),...read('unlinked')],inputs.evidence,mechanisms,read('generals'));
  assert.equal(report.summary.gap,versions.selectingGap);
  assert.equal(report.summary.lowering,versions.selectingLoweringOnly);
  for(const {tag,counts} of mechanisms){
    const atom=report.groups.flatMap(g=>g.atoms).find(a=>a.tag===tag);
    assert.equal(atom.versions,counts.selected,tag);
  }
  return report;
}
const fmt=n=>n.toLocaleString('en-US');
const code=s=>'`'+s+'`';
export function renderDemand({summary:s,groups,order,rows}){
  const names=new Map(groups.map(g=>[g.id,g.title]));
  const md=[
    '# 全库规则需求与优先次序','',
    '从 [分句证据](../../content/skill-materials/evidence.json) 和 [实现核对表](../../content/skill-materials/capability-links.json) 离线生成。每一项是待核实的规则需求，不能直接作为可执行指令或准入凭证。','',
    '## 范围','',
    '覆盖 '+fmt(s.generals)+' 位纳入的武将，共 '+fmt(s.versions)+' 个技能版本。其中现行 '+fmt(s.current)+' 个，历史 '+fmt(s.historical)+' 个。'+fmt(s.derived)+' 个衍生版本已计入总数。资料页的 '+s.referenceVersions+' 个版本及无武将主页的 '+s.unlinked+' 个版本也在总数内，未据此增列武将。保留 '+fmt(s.texts)+' 个不同的规则指纹。','',
    '已验证 '+fmt(s.analyzed)+' 份标签及分句位置。未解析 '+s.missing+' 份，另有 '+s.flagged+' 份带复核标志，'+s.noTrigger+' 份未选出触发标签。保留 '+fmt(s.clauses)+' 个有证据的位置，包含 '+fmt(s.citations)+' 次原子需求引用。类型栏的序号为 0，正文从 1 开始。','',
    '缺少已安装见证的版本共 **'+s.either+'** 个。其中 '+s.gap+' 个涉及无见证标签，'+s.lowering+' 个涉及仅能编译的标签，重叠 '+s.both+' 个。'+s.multiple+' 个版本同时涉及多个有缺口的类别。已有见证只证明某条已安装规则能执行局部操作，不能推出同类技能已完整实现。','',
    '## 按版本去重的规则需求','',
    '每个标签只属于一个类别。同一个技能版本在每一类最多计一次，可跨多类出现。末列只计算当前缺口集中于本类的版本。','',
    '| 规则 | 标签 | 版本 | 武将 | 历史 | 待复核标志 | 有缺口 | 仅本类 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...groups.slice().sort((a,b)=>b.versions-a.versions||compare(a.id,b.id))
      .map(g=>'| '+[g.title,g.atoms.length,fmt(g.versions),g.generals,g.historical,g.flagged,g.gaps,g.single].join(' | ')+' |'),
    '','## 实现顺序的估计','',
    '每轮假设补齐整个类别，优先选出能使最多版本不再缺少局部见证的类别。相同数量时优先影响范围更大的类别，再按固定标识排序。表中余量是假设值，实际验收仍以源码、回放和证明为准。','',
    '| 顺序 | 规则 | 涉及版本 | 本轮可消除最后一类缺口 | 假设剩余 |',
    '| ---: | --- | ---: | ---: | ---: |',
    ...order.map((g,i)=>'| '+[i+1,names.get(g.family),g.affected,g.only,g.remaining].join(' | ')+' |'),
    '','## 每类规则的参数与验收','',
    '标签旁为选中该标签的版本数。已安装局部见证、仅编译和无见证分列。常见上下文只取与该类标签同一分句的其他维度，按版本去重。共现不代表因果或先后次序。',
  ];
  for(const g of groups){
    md.push('','### '+g.title+' '+code(g.id),'','参数包括'+g.parameters.join('、')+'。'+g.check,'');
    for(const [level,label] of [['candidate','局部见证'],['lowering','仅编译'],['gap','无见证']]){
      const selected=g.atoms.filter(a=>a.evidence===level);
      if(selected.length)md.push('- '+label+'涉及 '+selected.map(a=>code(a.tag)+'（'+a.versions+'）').join('、')+'。');
    }
    if(g.cooccurs.length)md.push('- 常见上下文包括 '+g.cooccurs.slice(0,4).map(([k,n])=>code(k)+'（'+n+'）').join('、')+'。');
  }
  md.push('','## 核验与追溯','',
    '运行 '+code('node tools/skill-materials/demand.mjs --check')+' 复核本表。用 '+code('--details')+' 输出全部版本的来源、八维分句、依赖及见证边界。用 '+code('--family use')+' 只查看一个类别的相关版本。保留每个版本的完整上下文，禁止把跨句标签自动拼成规则。','',
    '全部版本、证据位置和需求映射的 SHA-256 为 '+code(fingerprint(JSON.stringify(rows)))+'。','');
  return md.join('\n');
}
export function selectFamily(data,id){
  const group=data.groups.find(g=>g.id===id);
  assert(group,'Unknown family '+id);
  return {schema:data.schema,admission:data.admission,reviewStatus:data.reviewStatus,group,
    rows:data.rows.filter(r=>r.needs.some(n=>n.family===id))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  assert(args.length===1&&['--check','--write','--details'].includes(args[0])||
    args.length===2&&args[0]==='--family','Usage: demand.mjs --check|--write|--details|--family ID');
  const data=await demand();
  if(args[0]==='--family')console.log(JSON.stringify(selectFamily(data,args[1])));
  else if(args[0]==='--details')console.log(JSON.stringify(data));
  else{
    const expected=renderDemand(data);
    if(args[0]==='--write')writeFileSync(report,expected);
    assert(readFileSync(report,'utf8').replaceAll('\r\n','\n')===expected,'Rule demand report out of date');
    console.log('MATERIAL_DEMAND '+JSON.stringify(data.summary));
  }
}
