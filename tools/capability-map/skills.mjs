import assert from 'node:assert/strict';
import {initialProfiles,additionalProfiles} from './profiles.mjs';
import {trainingContexts} from './contexts.mjs';
import {ruleContexts} from './rule-contexts.mjs';
import {distinct,exact,index,tags,words} from './shared.mjs';

// Absence of a statically constructed queue item is not an absence of
// behaviour. Pin both the implementation and its observed result.
const synchronous=[
  ['viewAs','牌面与响应材料','msgs-12405-classic/sk-12407 倾国 国色 奇袭 急救 武圣 龙胆'],
  ['modifier','有向距离','msgs-1541-classic/sk-1539 msgs-2200-classic/sk-2201 msgs-3521-classic/sk-3522 义从 飞影 马术'],
  ['modifier','出杀次数','咆哮'],
  ['skipPhase','弃牌阶段跳过判据','克己'],
  ['unlimitedRange','锦囊距离豁免','奇才'],
  ['recruit','求闪代理请求','护驾'],
  ['recoveryBonus','回复增量','救援'],
  ['responseCount','连续响应次数','无双'],
  ['prohibit','目标许可','空城 谦逊'],
  ['#materials','两张同花色手牌组合','乱击'],
  ['#item','虚拟防具查询','八阵'],
  ['#draw','从牌堆底部取牌','存目'],
  ['#forbidden #placementSeats','黑色锦囊目标过滤','帷幕'],
  ['#longShot #variation','转化与距离豁免','断粮'],
  ['#variation','增补可选牌名','火计 看破 连环 酒池'],
  ['#printed','生效花色改写','红颜'],
  ['#doubleDodge','额外闪请求','肉林'],
  ['#extendedLimit','按势力计算手牌上限','血裔'],
];
const ownerKey=([key,,owner])=>owner+'/'+key;

function checkSynchronous(mapping,review){
  if(!review)return;
  const {basis,result}=review;
  for(const id of words(basis)){
    const ok=id.startsWith('#')?mapping.entrypoints.some(r=>r.function===id.slice(1)):
      mapping.executableRules.some(r=>r.operations.includes(id));
    assert(ok,'Missing synchronous behaviour '+mapping.key+' '+id);
  }
  return {basis:words(basis),result};
}

export function profilesFor(inv,installed){
  const initial=index(initialProfiles,ownerKey,'initial owner / skill');
  const extra=index(additionalProfiles,ownerKey,'additional owner / skill');
  const contexts=index(trainingContexts,r=>r[0]+'/'+r[1],'training context');
  const catalog=index(installed.rows,x=>x.versionKey+'/'+x.key,'installed skill');
  const product=new Map(),training=new Map();
  for(const hero of inv.products)for(const skill of hero.skills){
    const id=hero.name+'/'+skill.key,profile=initial.get(id);
    assert(profile&&profile[1]===hero.versionKey&&!product.has(id),'Unmapped initial skill '+id);
    const evidence=catalog.get(hero.versionKey+'/'+skill.key);
    assert(evidence&&evidence.general===hero.name&&evidence.name===profile[3],'Missing installed provenance '+id);
    exact(evidence.programs.map(p=>p.id),skill.dslRuleIds,'Program IDs '+id);
    product.set(id,{qualifiedKey:skill.qualifiedKey,programs:evidence.programs,implementation:skill.implementation,
      material:evidence.reference.material,assessment:evidence.status,scope:evidence.scope,receipt:evidence.receipt});
  }
  assert.equal(product.size,catalog.size,'Missing catalog binding');
  for(const actor of inv.training)for(const [i,key] of actor.skills.entries()){
    const id=actor.name+'/'+key;
    assert(initial.has(id)&&!training.has(id),'Unmapped training actor '+id);
    const binding=actor.bindingIds?.[i];
    if(binding)assert.equal(inv.probeBindings[binding],key,'Probe mismatch '+binding);
    training.set(id,{group:actor.group,...(binding?{binding}:{}),...(actor.source?{source:actor.source}:{})});
  }
  exact([...product.keys(),...training.keys()],initial.keys(),'Skill owners');
  exact([...training.values()].flatMap(x=>x.binding??[]),Object.keys(inv.probeBindings),'Probe bindings');
  const derived=new Set(inv.derivedGrants.map(g=>g.key));
  const profiles=[];
  for(const [entries,initialSkill] of [[initial,true],[extra,false]]){
    for(const [id,[key,version,owner,title,timing,meaning,verbs]] of entries){
      assert(title&&timing&&meaning&&key&&owner,'Empty profile '+id);
      if(!initialSkill){
        assert(derived.has(key),'No grant for '+id);
        const source=inv.derivedGrants.find(g=>g.key===key)?.requiresSpent;
        if(source)assert(initial.has(owner+'/'+source),'No source owner for '+id);
      }
      if(version&&!initialSkill)assert(key.startsWith(version+'/'),'Incorrect version '+key);
      const context=contexts.get(id);
      contexts.delete(id);
      profiles.push({id,key,version,owner,title,timing,meaning,concepts:tags(verbs,id),initial:initialSkill,
        product:product.get(id),training:training.get(id),context:context?words(context[2]):[]});
    }
  }
  assert.equal(contexts.size,0,'Orphan training context '+[...contexts.keys()]);
  index(profiles,x=>x.id,'profile');
  exact(profiles.map(p=>p.key),inv.skillMappings.map(m=>m.key),'Profile coverage');
  return profiles;
}

export function skillMap(inv,profiles,operations,effects,domains,grants){
  const byOp=index(operations,o=>o.operation,'operation');
  const byEffect=index(effects,x=>x.kind,'Effect');
  const byContext=index(ruleContexts.flatMap(([ids,value])=>words(ids).map(id=>[Number(id),words(value)])),r=>r[0],'rule context');
  exact(byContext.keys(),inv.skillMappings.flatMap(m=>m.executableRules.map(r=>r.id)),'Program contexts');
  const noQueue=index(synchronous.flatMap(([basis,result,keys])=>words(keys).map(key=>({key,basis,result}))),r=>r.key,'non-queued skill');
  exact(noQueue.keys(),inv.skillMappings.filter(m=>!m.effectKinds.length).map(m=>m.key),'Non-queued skills');
  const skills=inv.skillMappings.map(m=>{
    const key=m.key,owners=profiles.filter(x=>x.key===key);
    assert(owners.length&&m.entrypoints.length&&!m.unresolved.length,'No executable evidence for '+key);
    const rules=m.executableRules.map(r=>{
      const context=byContext.get(r.id)[1];
      const capabilities=r.operations.map(name=>{
        const item=byOp.get(name);
        assert(item,'Unknown operation '+name+' on '+key);
        return item.id;
      });
      const backend=distinct(r.operations.flatMap(name=>byOp.get(name).nativeBackendKinds));
      for(const kind of backend)assert(m.effectKinds.includes(kind),'Missing backend '+key+' '+kind);
      return {...r,capabilities,backend,context};
    });
    index(rules,r=>r.id,'rule on '+key);
    for(const owner of owners){
      // The two 马术 modifiers have different general selectors. A lab
      // grant sharing a base skill name must not inherit its printed ID.
      const ids=owner.product?.programs.map(p=>p.id)??[];
      if(owner.queryRule){
        assert(rules.some(r=>r.id===owner.queryRule&&r.dispatcher.function==='querySkills'),'Foreign inherited query '+key);
        ids.push(owner.queryRule);
      }
      if(owner.version&&!owner.initial)ids.push(...rules.map(r=>r.id));
      if(owner.training||!owner.version)for(const r of inv.labRules){
        if((r.bindTo.general?.name===owner.owner&&r.title===key)||r.bindTo.skill?.name===key)ids.push(r.id);
      }
      owner.ruleIds=distinct(ids).sort((a,b)=>a-b);
      for(const ref of owner.context){
        const [kind,name]=ref.split('.');
        const e=byEffect.get(kind);
        assert(e&&(!name||e.shapes.some(s=>s.branches.some(b=>b.value===name&&b.skills?.includes(key)))),
          'Unknown lab substep '+key+' '+ref);
      }
    }
    exact(owners.flatMap(o=>o.ruleIds),rules.map(r=>r.id),'Missing profile program '+key);
    const branchRefs=effects.flatMap(e=>e.shapes.flatMap(s=>s.branches.filter(b=>b.skills?.includes(key)).map(b=>e.kind+'.'+b.value)));
    const contexts=distinct([...owners.flatMap(p=>p.context),...rules.flatMap(r=>r.context),...branchRefs]);
    for(const name of [...m.effectKinds,...contexts])assert(byEffect.has(name.split('.')[0]),'Unknown Effect '+name);
    const inline=checkSynchronous(m,noQueue.get(key));
    return {...m,profiles:owners.map(o=>o.id),concepts:distinct(owners.flatMap(o=>o.concepts)),
      executableRules:rules,capabilities:distinct(rules.flatMap(r=>r.capabilities)),context:contexts,
      grants:grants.filter(g=>g.key===key),grantsAfterUse:grants.filter(g=>owners.some(o=>o.id===g.from)),
      acquisitionDomains:domains.acquisitions.filter(g=>g.keys.includes(key)).map(d=>d.kind),
      queries:domains.presence.filter(q=>q.keys.includes(key)).map(q=>q.id),inline};
  });
  index(skills,s=>s.key,'skill');
  for(const q of domains.presence)for(const r of q.records??[])
    assert(skills.some(s=>s.key===r.key&&s.executableRules.some(b=>b.id===r.id)),'Unbound dynamic query '+q.id+' '+r.id);
  return skills;
}
