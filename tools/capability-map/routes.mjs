import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeReferences} from './native-references.mjs';
import {programScope} from './program-scope.mjs';
import {clauseReviews,componentReviews,expressionPlan} from './clause-review.mjs';
import {index,exact} from './shared.mjs';

const roster=JSON.parse(readFileSync(new URL('../../content/skill-materials/generals.json',import.meta.url)));
const lookup=(map,id)=>{
  assert(map.has(id),'Unknown route reference '+id);
  return map.get(id);
};

export function versionRoutes({materials,skills,effects,operations}){
  const runtime=index(skills,s=>s.key,'skill');
  const ops=index(operations,o=>o.id,'operation');
  const kinds=index(effects,e=>e.kind,'effect');
  const sources=index(materials.rows,r=>r.id,'source');
  const owners=Object.groupBy(materials.rows,r=>r.owner);
  const generals=roster.filter(g=>g.inclusion==='included').map(({id,name})=>{
    assert(owners[id]?.length&&owners[id].every(r=>r.inclusion==='included'),id);
    return {id,name,versions:owners[id].map(r=>r.id)};
  });
  exact(generals.flatMap(g=>g.versions),materials.rows.filter(r=>r.inclusion==='included').map(r=>r.id),'roster');
  assert.equal(generals.length,materials.summary.generals);
  assert.equal(sources.size,materials.summary.versions);

  // A typed producer may belong to several rules of one skill. Keep that
  // evidence separate from a discriminator explicitly naming this rule.
  function edge(kind,key,id){
    const e=lookup(kinds,kind);
    const refs=runtime.get(key)?.producerRefs[kind]??[];
    const branches=[],sites=[];
    for(const s of e.shapes){
      const matches=s.branches.filter(b=>b.rules?.some(r=>r.key===key&&r.id===id));
      for(const b of matches)branches.push([s.id,b.field,b.value]);
      const producers=[...s.sites.direct,...s.sites.factory.map(([i])=>i)].filter(i=>refs.includes(i));
      if(producers.length)sites.push([s.id,...new Set(producers)]);
    }
    return {kind,...(e.shapes.length===1?{unique:e.shapes[0].id}:{}),
      ...(branches.length?{branches}:{}),...(sites.length?{skillSites:sites}:{}),
      ...(e.shapes.length>1&&!branches.length?{unresolvedShape:true}:{})};
  }
  function route(key,rule){
    const {id,point,dispatcher,continuations,origin,capabilities,backend,context=[]}=rule;
    const scope=dispatcher?programScope(key,rule):undefined;
    const ownBackend=scope?.ownBackend??backend;
    const atoms=(scope?.ownAtoms??capabilities).map(atom=>{
      const op=lookup(ops,atom);
      return {atom,effects:op.nativeBackendKinds.filter(k=>ownBackend.includes(k))};
    });
    return {key,id,programKind:rule.kind,point,origin,dispatcher,scope,
      continuations:scope?continuations.filter(h=>scope.ownHandlers.includes(h.function)):continuations,
      requiresSpent:rule.requiresSpent,inline:dispatcher?runtime.get(key)?.inline:undefined,atoms,
      backend:ownBackend.map(k=>edge(k,key,id)),context:context.map(k=>edge(k,key,id))};
  }
  function installed(key,id){
    const rule=lookup(runtime,key).executableRules.find(r=>r.id===id);
    assert(rule?.dispatcher,key+'#'+id);
    return route(key,rule);
  }
  const reviews=clauseReviews(materials,operations);
  // Only the native lowering belongs to the atom. Other effects and
  // continuation windows remain scoped to the referencing rule.
  const programs=new Map();
  const atoms=operations.map(({id,boundary,nativeBackendKinds,rules})=>{
    const references=rules.flatMap(({key,id:ruleId})=>{
      const ref=JSON.stringify([key,ruleId]);
      if(!programs.has(ref))programs.set(ref,installed(key,ruleId));
      const program=programs.get(ref);
      if(program.scope?.role==='source'&&program.scope.grantOnly.includes(id))return [];
      assert(program.atoms.some(a=>a.atom===id),ref+' '+id);
      return [[key,ruleId]];
    });
    return {id,boundary,native:nativeBackendKinds.map(kind=>edge(kind)),references};
  });
  const demands=index(materials.demands,d=>d.tag,'demand');
  const examples=materials.demands.map(({tag,evidence,scope,remaining,witnesses,capabilities})=>({
    tag,evidence,scope,remaining,capabilities,
    witnesses:witnesses.map(w=>w.rule===undefined?w:{selected:w.capabilities,...installed(w.key,w.rule)})
  }));
  const gaps=examples.filter(d=>d.evidence!=='candidate').map(({tag,evidence,remaining})=>({
    tag,evidence,remaining,versions:[]}));
  const issues=index(gaps,d=>d.tag,'gap');
  const byText=Object.groupBy(materials.rows.filter(r=>r.binding),r=>r.ruleFingerprint);
  const versions=materials.rows.map(r=>{
    const {id,owner,ownerName,inclusion,name,version,historical,revision,ruleFingerprint,binding,reviewedProgram}=r;
    const status=binding?'installed':reviewedProgram?'offline':r.missing?'source-unavailable':'unbound';
    const rules=binding?binding.ruleIds.map(i=>installed(binding.key,i)):
      reviewedProgram?.rules.map(rule=>route(reviewedProgram.key,rule))??[];
    const needs=r.needs.map(({tag,positions})=>{
      const d=lookup(demands,tag);
      assert(positions.length&&positions.every(p=>r.clauses.find(c=>c.position===p)?.atom?.includes(tag)),id+' '+tag);
      issues.get(tag)?.versions.push({id,positions});
      // Intersection is evidence of shared vocabulary, not clause execution.
      const overlap=rules.flatMap(rule=>rule.atoms.filter(a=>d.capabilities.includes(a.atom)).map(a=>[rule.id,a.atom]));
      return {tag,positions,...(overlap.length?{overlap}:{})};
    });
    assert(needs.length||r.missing,id);
    const parallels=(byText[ruleFingerprint]??[]).filter(v=>v.id!==id).map(v=>v.id);
    const review=reviews.get(id);
    const typeTags=r.clauses.find(c=>c.position===0)?.atom??[];
    const expression=expressionPlan(r.expression,rules);
    const training=nativeReferences(r);
    for(const t of training)if(t.kind)lookup(kinds,t.kind);
    return {...(training.length?{training}:{}),expression,review,typeTags,parallels,id,owner,ownerName,inclusion,name,version,historical,revision,ruleFingerprint,status,binding,
      needs,rules,unannotated:r.clauses.filter(c=>!c.atom?.length).map(c=>c.position)};
  });
  componentReviews(versions,ops);
  for(const g of gaps)assert.equal(g.versions.length,demands.get(g.tag).counts.selected,g.tag);
  const atomIndex=index(atoms,a=>a.id,'atomic route');
  for(const v of versions.filter(v=>v.status==='offline')){
    for(const rule of v.rules)for(const {atom} of rule.atoms){
      const a=lookup(atomIndex,atom);
      (a.offlineReferences??=[]).push({version:v.id,key:rule.key,id:rule.id});
    }
  }
  const handlers=effects.map(({kind,shapes,runtimeDispatch,runtimeBehavior,producers})=>({
    kind,dispatch:runtimeDispatch,implementation:runtimeBehavior.implementation,
    shapes:shapes.map(({id,required,optional,literalFields,sites,branches,parameters})=>
      ({id,required,optional,literalFields,sites,branches,parameters})),
    payloads:producers.map(p=>p.payloads??[]),
    producers:producers.map(({file,line,column})=>[file,line,column])
  }));
  const counts=Object.fromEntries(Object.entries(Object.groupBy(versions,v=>v.status)).map(([k,a])=>[k,a.length]));
  return {generals,versions,examples,handlers,counts,gaps,atoms,programs:[...programs.values()]};
}

export function routeFiles(map){
  const {generals,versions,examples,handlers,counts,gaps,atoms,programs}=versionRoutes(map);
  const lines=rows=>rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
  const missing=versions.filter(v=>v.status==='source-unavailable');
  const distribution=Object.groupBy(versions.filter(v=>v.review),v=>v.review.basis);
  const pending=versions.flatMap(v=>v.review?.parts.filter(p=>p.unmapped.length||p.review.length||p.withheld)
    .map(({position,unmapped,review,withheld})=>({id:v.id,position,unmapped,review,withheld}))??[]);
  const supplemental=versions.filter(v=>v.wholeRule);
  const noComponent=supplemental.filter(v=>!v.wholeRule.components.length);
  const table=['# 整条规则补充核对','',
    '对无版本程序及来源表达式的部分版本补充整条核对，包含全部未选中分句候选的版本。按来源修订与正文指纹逐版核对。列出的原子只承担局部动作，空项表示未识别出可直接复用的组件。最后一列是仍需绑定、补充或验证的语义。','',
    '|武将|技能|版本|修订|局部原子|待补或待核|','|---|---|---|---|---|---|',
    ...[...noComponent,...supplemental.filter(v=>v.wholeRule.components.length)].map(v=>
      '|'+[v.ownerName,v.name,[v.version,v.historical].filter(Boolean).join(' / '),
        '['+v.revision+'](https://wiki.biligame.com/msgs/index.php?oldid='+v.revision+')',
        v.wholeRule.components.join('、')||'—',v.wholeRule.boundary].join('|')+'|'),''];
  const all=versions.flatMap(v=>v.review?.parts??[]);
  return {'components.md':table.join('\n'),'atom-routes.jsonl':lines(atoms),'rule-routes.jsonl':lines(programs),'pending.jsonl':lines(pending),
    'versions.jsonl':lines(versions),'generals.jsonl':lines(generals),'examples.jsonl':lines(examples),
    'handlers.jsonl':lines(handlers),'gaps.jsonl':lines(gaps),
    'gaps.md':[
      '# 逐版本执行证据与能力缺口','',
      '按 [武将 ID](generals.jsonl) 查 [版本 ID](versions.jsonl)。纳入 '+generals.length+' 名武将，另保留参考条目与未关联版本。每行固定修订和规则指纹。','',
      '已安装 '+counts.installed+'，仅离线编译 '+counts.offline+'，没有版本程序 '+counts.unbound+'，来源未知 '+counts['source-unavailable']+'。已安装只表示存在入口，语义范围见 binding.assessment 和 boundary。','',
      '未安装版本中有 '+versions.filter(v=>v.status!=='installed'&&v.parallels.length).length+' 个与已安装版本正文指纹一致。parallels 只提供对照，武将、模式、授予条件与执行入口仍按各自版本核实。','',
      '运行 `node tools/capability-map/index.mjs --route 1168@20127` 展开分句、版本路径、对照规则、候选和处理函数。也可传入完整版本 ID、武将 ID、武将名或技能名。','',
      '1. needs.positions 为分句位置。用 tag 查 [需求示例](examples.jsonl)，仅 selected 是该示例所选原子。overlap 只表示本版本规则也用到该原子。unannotated 为无原子标注的分句。词面命中不产生绑定。',
      '2. rules 按技能键与规则编号定位。dispatcher 是执行入口，continuations 是后续入口。atoms.effects 仅列本规则后端与原子后端的交集。context 单列宿主上下文。离线程序没有已安装入口。',
      '3. 按 kind 查 [结构与分发位置](handlers.jsonl)。unique 为唯一结构，branches 记录规则限定的结构、字段和值。skillSites 首项是结构 ID，后续为技能级构造位置下标。unresolvedShape 表示无法按规则确定结构，不能把同类结构全部视作命中。','',
      '4. handlers 中的 sites.direct 引用 producers 下标。sites.factory 的两个下标依次定位生产者与该生产者的 payloads 实参，保留实际回调位置。branches 与 parameters 保留结构分支、参数及技能归属。原子路径另用 offlineReferences 反查离线程序，不纳入已安装引用。','',
      '5. 共享编号按技能键拆分来源与衍生阶段。scope.hostEffects 是宿主直接调用，requiresSpent 指向须已发动的授予来源。inline 为没有直接入队效果时的同步结果。','',
      '6. training 按正文指纹标出 '+versions.filter(v=>v.training).length+' 个版本的训练模式参考。只供对照原生处理函数与边界，不作为正式规则。','',
      '## 已审核来源表达式','',
      '有 '+versions.filter(v=>v.expression).length+' 个版本按正文指纹保留结构化表达式。expression.operands 记录时机、区域、数量和方向等参数，links 给出主要动作对应的原子和本版本规则编号。其中 '+versions.filter(v=>v.expression&&v.rules.length).length+' 个有对应程序。空编号表示只有需求，不能沿用同名技能的入口。表达式优先于模型候选。','',
      '## 分句复核','',
      '本轮使用 gpt-4.1-2025-04-14 对 '+(versions.length-missing.length)+' 个版本的 '+all.length+' 个正文分句逐句筛选。核对本版修订原文 '+(distribution.revision?.length??0)+' 个。相同正文、类型和分句证据必须产生一致的候选集合。类型栏的标签单列为 typeTags，位置 0 不计入正文。','',
      '按 review.parts 的 position 查分句。suggested 是本句标签范围内的契约候选。对费用、触发方向、次数等另核对分句标签，证据不足的建议记入 withheld，不作为候选。按候选 ID 查 [原子路径](atom-routes.jsonl)，native 仅列直接后端，references 以技能键与规则编号指向 [已安装规则](rule-routes.jsonl)。规则的上下文和后续入口可能由多个操作共享。只有版本自身的 rules 可作为该版本程序证据。','',
      '共有 '+all.filter(p=>p.suggested.length).length+' 句有候选。另列 [待核分句](pending.jsonl) '+pending.length+' 句，包含未选中对应操作的需求 unmapped 和模型提出的待核维度 review，也保留被拦下的建议，各类可重叠。无待核提示也不代表语义等价。共有 '+versions.filter(v=>v.review?.conflictingText).length+' 个版本正文相同、类型或分句证据不同且候选集不一致，标为 conflictingText。','',
      '## 整条规则补充核对','',
      '[逐版说明](components.md)覆盖 '+supplemental.length+' 个无程序且无来源表达式的版本，含后来通过分句复核的条目。其中 '+(supplemental.length-noComponent.length)+' 个识别出可复用的局部动作，'+noComponent.length+' 个未识别到合适组件。wholeRule 记录局部候选与限制，不更改分句证据、能力登记或运行时。','',
      '## 来源缺失','',...missing.map(v=>'- '+v.ownerName+' / '+v.name+' / '+v.version+'，修订 '+v.revision),'',
      '## 缺少规则见证或只有转换路径','',
      '[逐项版本与分句](gaps.jsonl)按需求汇总，同一版本可命中多项。未绑定程序与引擎缺少能力分开统计。','',
      '|标签|证据|版本数|限制|','|---|---|---:|---|',
      ...gaps.map(g=>'|'+[g.tag,g.evidence,g.versions.length,g.remaining].join('|')+'|'),''].join('\n')};
}

export function routeAtoms(v){
  const selected=new Set(v.rules.flatMap(r=>r.atoms.map(a=>a.atom)));
  for(const part of v.review?.parts??[])for(const atom of part.suggested)selected.add(atom);
  for(const link of v.expression?.links??[])selected.add(link.atom);
  for(const atom of v.wholeRule?.components??[])selected.add(atom);
  return selected;
}

export function expandRoutes(map,value){
  const {versions,examples,handlers,atoms,programs}=versionRoutes(map);
  const sources=index(map.materials.rows,r=>r.id,'source');
  const byId=index(versions,v=>v.id,'version');
  return versions.filter(v=>[v.id,v.owner,v.ownerName,v.name,sources.get(v.id).page+'@'+v.revision].includes(value)).map(v=>{
    const source=sources.get(v.id);
    const comparisons=v.parallels.map(id=>byId.get(id));
    const candidates=examples.filter(e=>v.needs.some(n=>n.tag===e.tag));
    const selected=routeAtoms(v);
    const atomRoutes=atoms.filter(a=>selected.has(a.id));
    const ruleExamples=programs.filter(r=>r.atoms.some(a=>selected.has(a.atom)));
    const routes=[...ruleExamples,...atomRoutes.flatMap(a=>a.native),...v.rules,...comparisons.flatMap(c=>c.rules),...candidates.flatMap(e=>e.witnesses)];
    const kinds=new Set(routes.flatMap(r=>r.kind?[r.kind]:[...r.backend,...r.context].map(e=>e.kind)));
    for(const t of v.training??[])if(t.kind)kinds.add(t.kind);
    for(const r of routes)for(const kind of r.scope?.hostEffects??[])kinds.add(kind);
    return {...v,atomRoutes,ruleExamples,clauses:source.clauses,revisionUrl:source.revisionUrl,comparisons,candidates,
      handlers:handlers.filter(h=>kinds.has(h.kind))};
  });
}
