import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
    const atoms=capabilities.map(atom=>{
      const op=lookup(ops,atom);
      return {atom,effects:op.nativeBackendKinds.filter(k=>backend.includes(k))};
    });
    return {key,id,point,origin,dispatcher,continuations,atoms,
      backend:backend.map(k=>edge(k,key,id)),context:context.map(k=>edge(k,key,id))};
  }
  function installed(key,id){
    const rule=lookup(runtime,key).executableRules.find(r=>r.id===id);
    assert(rule?.dispatcher,key+'#'+id);
    return route(key,rule);
  }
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
    return {parallels,id,owner,ownerName,inclusion,name,version,historical,revision,ruleFingerprint,status,binding,
      needs,rules,unannotated:r.clauses.filter(c=>!c.atom?.length).map(c=>c.position)};
  });
  for(const g of gaps)assert.equal(g.versions.length,demands.get(g.tag).counts.selected,g.tag);
  const handlers=effects.map(({kind,shapes,runtimeDispatch,runtimeBehavior,producers})=>({
    kind,dispatch:runtimeDispatch,implementation:runtimeBehavior.implementation,
    shapes:shapes.map(({id,required,optional,literalFields})=>({id,required,optional,literalFields})),
    producers:producers.map(({file,line,column})=>[file,line,column])
  }));
  const counts=Object.fromEntries(Object.entries(Object.groupBy(versions,v=>v.status)).map(([k,a])=>[k,a.length]));
  return {generals,versions,examples,handlers,counts,gaps};
}

export function routeFiles(map){
  const {generals,versions,examples,handlers,counts,gaps}=versionRoutes(map);
  const lines=rows=>rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
  const missing=versions.filter(v=>v.status==='source-unavailable');
  return {'versions.jsonl':lines(versions),'generals.jsonl':lines(generals),'examples.jsonl':lines(examples),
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
      '## 来源缺失','',...missing.map(v=>'- '+v.ownerName+' / '+v.name+' / '+v.version+'，修订 '+v.revision),'',
      '## 缺少规则见证或只有转换路径','',
      '[逐项版本与分句](gaps.jsonl)按需求汇总，同一版本可命中多项。未绑定程序与引擎缺少能力分开统计。','',
      '|标签|证据|版本数|限制|','|---|---|---:|---|',
      ...gaps.map(g=>'|'+[g.tag,g.evidence,g.versions.length,g.remaining].join('|')+'|'),''].join('\n')};
}

export function expandRoutes(map,value){
  const {versions,examples,handlers}=versionRoutes(map);
  const sources=index(map.materials.rows,r=>r.id,'source');
  const byId=index(versions,v=>v.id,'version');
  return versions.filter(v=>[v.id,v.owner,v.ownerName,v.name,sources.get(v.id).page+'@'+v.revision].includes(value)).map(v=>{
    const source=sources.get(v.id);
    const comparisons=v.parallels.map(id=>byId.get(id));
    const candidates=examples.filter(e=>v.needs.some(n=>n.tag===e.tag));
    const routes=[...v.rules,...comparisons.flatMap(c=>c.rules),...candidates.flatMap(e=>e.witnesses)];
    const kinds=new Set(routes.flatMap(r=>r.kind?[r.kind]:[...r.backend,...r.context].map(e=>e.kind)));
    return {...v,clauses:source.clauses,revisionUrl:source.revisionUrl,comparisons,candidates,
      handlers:handlers.filter(h=>kinds.has(h.kind))};
  });
}
