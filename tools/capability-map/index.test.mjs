import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {readCapabilityInputs} from '../skill-materials/capabilities.mjs';
import {compareInstalled,installedInputs} from '../skill-materials/installed.mjs';
import {buildMap,checkSources,digest} from './build.mjs';
import {resolveDomains} from './domains.mjs';
import {effectMap,signature} from './effects.mjs';
import {grantBindings} from './grants.mjs';
import {snapshots} from './index.mjs';
import {documents} from './markdown.mjs';
import {candidates,reviewNotes,sourceBindings} from './materials.mjs';
import {laboratoryRules} from './programs.mjs';
import {lookup} from './query.mjs';
import {html} from './report.mjs';
import {runtimeMap} from './runtime.mjs';
import {profilesFor} from './skills.mjs';
import {bindStages} from './stage-bindings.mjs';
import {versionCases} from './versions.mjs';

const {inventory:inv}=readCapabilityInputs(),installed=compareInstalled(installedInputs());
const m=await buildMap(),{summary:s,materials}=m;
const one=(selector,value)=>{
  const rows=lookup(m,selector,value);
  assert.equal(rows.length,1,selector+' '+value);
  return rows[0];
};

test('all static keys, concrete owners, program IDs and backend operations join in both directions',()=>{
  assert.equal(m.inventoryDigest,digest(inv));
  assert.equal(m.products.length,79);
  assert.equal(m.profiles.filter(p=>p.product).length,133);
  assert.equal(m.profiles.filter(p=>p.training).length,s.trainingInitialSkillSlots);
  assert.equal(m.profiles.filter(p=>!p.initial).length,inv.derivedGrants.length);
  assert.equal(m.skills.length,inv.summary.knownSkillKeys);
  assert.equal(s.inline,inv.unresolved.skillsWithoutStaticEffects.length);
  assert.equal(s.ruleBindings,s.ruleIds+3);
  assert.equal(m.operations.length,inv.atomicCapabilities.length);
  for(const skill of m.skills){
    assert(skill.entrypoints.length&&skill.profiles.length&&skill.concepts.length);
    assert.deepEqual(skill.staticLinks.map(l=>l.kind),skill.effectKinds);
    for(const link of skill.staticLinks){
      assert(link.backend.length||link.producers.length);
      const effect=m.effects.find(e=>e.kind===link.kind);
      assert(effect.candidates.includes(skill.key));
      for(const i of link.producers)assert.equal(effect.producers[i].precision,'typed-effect');
    }
    for(const id of skill.capabilities)assert(m.operations.find(o=>o.id===id).skills.includes(skill.key));
  }
});

test('committed plays, selective replies and phase closure are distinct history windows',()=>{
  for(const [id,replies,windows] of [
    [400001,[],['commitPlay']],
    [400002,['counter','evade'],['commitPlay','resolveReply','phase']],
    [400003,['counter'],['commitPlay','resolveReply']],
    [800003,['counter'],['commitPlay','resolveReply']],
  ]){
    const {rule,bindings}=one('rule',String(id));
    assert.deepEqual(rule.responses??[rule.reply],replies);
    assert.deepEqual(bindings.map(b=>b.context),[windows]);
    for(const kind of ['commitPlay','resolveReply','phase']){
      assert.equal(one('effect',kind).contextSkills.includes(rule.key),windows.includes(kind),rule.key+' '+kind);
    }
  }
});

test('old event bodies, host choices and replay-only fields stay separate in both directions',()=>{
  const versions=m.programs.versionCases;
  assert.equal(versions.length,8);
  assert.deepEqual(m.programs.editions.map(e=>e.id),[300007,300016]);
  assert.deepEqual(versions.filter(v=>v.scope==='回放凭据').map(v=>v.id),[300014,300015]);
  for(const v of versions){
    const r=one('rule',String(v.id));
    assert.deepEqual(r.versionCases,[v]);
    assert.deepEqual(lookup(m,'skill',v.key).find(s=>s.key===v.key).versionCases,[v]);
    assert(v.earlier&&v.current&&v.sites.every(s=>s.symbol&&s.line>0));
    for(const k of v.effects)assert(one('effect',k).versionCases.includes(v));
  }
  for(const [name,ids] of [['遗计',[300007,300014]],['忠勇',[700002,700003]]]){
    const rows=lookup(m,'skill',name);
    assert.equal(rows.length,ids.length);
    assert.deepEqual(rows.map(r=>r.versionCases[0].id).sort(),ids);
    for(const r of rows)assert.equal(r.versionCases.length,1);
  }
  assert.match(one('skill','克己').versionCases[0].current,/未超限/);
  const refill=one('rule','1300002');
  assert.deepEqual(refill.editions,[]);
  assert.match(refill.versionCases[0].earlier,/补一张/);
  assert.match(refill.versionCases[0].current,/补四张/);
  const check=(programs,skills=m.skills)=>versionCases(programs,skills,x=>x);
  const changed=structuredClone(m.programs);
  changed.rules.find(p=>p.rule.id===1300002).rule.less[3]='hand';
  assert.throws(()=>check(changed),assert.AssertionError);
  assert.throws(()=>check({...m.programs,editions:m.programs.editions.slice(1)}),/Replaced programs/);
  const wrong=structuredClone(m.skills);
  wrong.find(s=>s.key==='克己').executableRules[0].context=[];
  assert.throws(()=>check(m.programs,wrong),/Version context/);
});

test('effect shapes and all secondary selectors keep distinct type and site evidence',()=>{
  assert.equal(s.effectKinds,s.runtimeDispatchCases);
  assert.equal(s.directShapes+s.factoryOnlyShapes,s.effectShapes);
  assert(s.factoryOnlyShapes>0&&s.spreadSites>0&&s.parameters>0);
  const shapes=m.effects.flatMap(e=>e.shapes);
  assert.equal(new Set(shapes.map(x=>x.id)).size,inv.summary.effectShapes);
  for(const e of m.effects){
    assert(e.contextSkills.length+e.cards.length+e.contests.length+e.flows.length);
    for(const shape of e.shapes){
      assert(shape.sites.direct.length||shape.sites.factory.length);
      assert.equal(signature(e.kind,shape),shape.id);
      for(const b of shape.branches)assert(b.skills.length&&b.concepts.length);
    }
    for(const k of e.runtimeBehavior.effects)assert(m.effects.find(x=>x.kind===k).predecessors.includes(e.kind));
  }
  assert.notEqual(signature('attack',{...one('effect','attack').shapes[0],optional:['kind']}),one('effect','attack').shapes[0].id);
  assert.deepEqual(one('effect','challenge.choose').rules.map(r=>r.id),[500002]);
  assert.deepEqual(one('effect','endurance.skill.鬼才').skills,['极略']);
  assert.deepEqual(one('effect','seizure.grant').skills,['夺锐']);
});

test('authority, individual shapes and operation names join to the same queue obligations',()=>{
  const names=['command','scheduler','host','installed','training','contest'];
  const rows=names.flatMap(n=>lookup(m,'authority',n));
  assert.equal(rows.length,m.effects.length);
  assert.deepEqual(new Set(rows.map(r=>r.kind)),new Set(m.effects.map(e=>e.kind)));
  assert.equal(rows.flatMap(r=>r.shapes).length,s.effectShapes);
  const step=one('effect','challenge.choose');
  assert.deepEqual(step.contract,one('effect',step.shape).contract);
  for(const e of rows)for(const op of e.operations){
    assert(one('operation',op).schedulingContracts.includes(e.kind));
  }
  assert.deepEqual(lookup(m,'authority','any'),[]);
});

test('shared IDs keep the printed and granted stages separate',()=>{
  const id='msgs-263-classic/sk-273',r=one('rule','1000004');
  assert.deepEqual(new Set(r.skillKeys),new Set([id,'msgs-263-classic/sk-265']));
  assert.deepEqual(one('skill',id).variants.map(v=>v.value),['grant']);
  assert(!one('skill','自立').variants.some(v=>v.value==='grant'));
  assert.equal(one('rule','300016').editions.length,1);
  assert.equal(one('rule','300007').editions[0].key,'遗计');
  assert.equal(one('rule','5').name,'无中生有');
  assert.equal(one('rule','200008').name,'木牛流马');
  assert.deepEqual(one('operation','cost.store').cards,['木牛流马']);
  assert.equal(one('rule','303506').candidateOnly,true);
});

test('multiple bearers and conditional grants do not inherit unrelated printed programs',()=>{
  assert.deepEqual(one('hero','蛊惑质疑者').grantedBy,'于吉/蛊惑');
  const [a,b]=one('skill','英姿').holders;
  assert.deepEqual(a.ruleIds,[6,7]);
  assert.deepEqual(b.ruleIds,[]);
  assert.equal(b.grantedBy,'孙策/魂姿');
  assert.equal(one('skill','吕布·神/无双').holders[0].queryRule,100012);
  assert.equal(one('skill','刘禅/激将').holders[0].queryRule,100015);
  assert.equal(one('skill','怀柔').grants[0].revoked,'决堰');
  assert(lookup(m,'skill','马术').length>1);
  assert.deepEqual(one('skill','奇袭').contextCommands,[]);
  assert.deepEqual(one('skill','奇袭').staticLinks,[]);
  assert.deepEqual(one('skill','奇袭').inline.basis,['viewAs']);
  assert(one('skill','帷幕').inline.result.includes('过滤'));
});

test('laboratory copies are not new initial programs and every changing key has a bounded source',()=>{
  assert.equal(m.programs.clones.length,20);
  assert.equal(one('rule','303').key,'急援');
  assert.equal(one('rule','503').owner,'张辽·神');
  assert.equal(one('rule','103').copies.length,2);
  assert.equal(m.domains.presence.length,inv.unresolved.dynamicSkillPresenceQueries.length);
  assert.equal(m.domains.assignments.length,inv.unresolved.dynamicSkillAcquisition.length);
  for(const d of m.domains.presence)assert(d.keys.length&&d.keys.every(k=>m.skills.some(s=>s.key===k)));
  for(const d of m.domains.assignments)assert(one('domain',d.domain).sites.some(site=>site.file===d.file&&site.line===d.line));
});

test('each version stays separate and lexical hints never create evidence or admission',()=>{
  const t=materials.summary;
  assert.equal(materials.admission,'material-only');
  assert.equal(materials.rows.length,t.versions);
  assert.equal(t.versions,t.analyzed+t.missing);
  assert.equal(t.notes,t.flagged+t.noTrigger);
  assert.equal(t.candidates.compiledSkills,t.candidates.installed+t.candidates.candidateOnly);
  assert.equal(t.initial+t.derivedBindings,materials.rows.filter(r=>r.binding).length);
  assert.equal(t.gapTags+t.loweringTags+t.candidateTags,materials.demands.length);
  const absent=one('material','16786@37845');
  assert.equal(absent.name,'窥目');
  assert.equal(absent.missing,'source-unavailable');
  assert.deepEqual(absent.needs,[]);
  assert.deepEqual(absent.candidateCapabilities,[]);
  assert.equal(one('tag','turn.extra').evidence,'lowering');
  assert.deepEqual(one('tag','card.shuffle').capabilities,[]);
  assert(lookup(m,'material','离间').some(r=>r.binding?.assessment==='different'));
  for(const r of materials.rows){
    if(!r.missing)assert(r.concepts.length&&r.needs.length);
    for(const n of r.needs)assert(!r.lexicalOnly.includes(n.tag));
    for(const id of r.differentAnnotations){
      const peer=materials.rows.find(x=>x.id===id);
      assert(peer.id!==r.id&&peer.ruleFingerprint===r.ruleFingerprint);
    }
  }
  for(const t of materials.demands){
    assert.equal(t.counts.selected,t.versions.length);
    assert.equal(t.counts.witnessed,t.versions.length+t.clauseOnly.length);
    assert.equal(t.counts.lexical,t.counts.witnessed+t.lexicalOnly.length);
  }
});

test('reject stale sources, missing profiles and a substituted grant recipient',()=>{
  const hashes={...inv.sourceHashes,'engine/game.ts':'old'};
  assert.throws(()=>checkSources({...inv,sourceHashes:hashes}),/Stale source/);
  assert.throws(()=>profilesFor({...inv,training:inv.training.slice(0,-1)},installed),/Skill owners|Probe bindings/);
  assert.throws(()=>grantBindings(inv,m.profiles.filter(p=>p.id!=='孙策/英魂')),/Granted profiles/);
  const changed=m.profiles.map(p=>p.id==='钟会/msgs-263-classic/sk-273'?{...p,owner:'孙策'}:{...p});
  assert.throws(()=>grantBindings(inv,changed),/grant source/i);
});

test('reject a discriminator with no role, a broken backend and an out-of-range producer',()=>{
  const change=kind=>{const x=structuredClone(inv);return [x,x.effects.find(e=>e.kind===kind)];};
  const [u,e]=change('challenge');
  e.shapes[0].literalFields.stage.push('unknown');
  assert.throws(()=>effectMap(u,u.atomicCapabilities),/New Effect stage/);
  const [v,broken]=change('damage');
  broken.atomicOperations=[];
  assert.throws(()=>effectMap(v,v.atomicCapabilities),/Backend operation/);
  const [w]=change('draw');
  const strike=w.skillMappings.find(r=>r.key==='摧克');
  assert(strike.producerRefs.damage.length);
  strike.producerRefs.damage=[-1];
  assert.throws(()=>runtimeMap(w,installed),/Invalid constructor/);
  const [z,extra]=change('skip');
  extra.kind='unmapped';
  assert.throws(()=>effectMap(z,z.atomicCapabilities),/Effect roles/);
});

test('reject a removed rule-stage context, duplicate dynamic call and changed laboratory body',()=>{
  const skills=structuredClone(m.skills);
  skills.find(s=>s.key==='msgs-263-classic/sk-273').executableRules[0].context=[];
  assert.throws(()=>bindStages(structuredClone(m.effects),skills),/Stage owners/);
  const bad=structuredClone(inv);
  bad.unresolved.dynamicSkillPresenceQueries.push(bad.unresolved.dynamicSkillPresenceQueries[0]);
  assert.throws(()=>resolveDomains(bad),/duplicate dynamic/);
  const missing=structuredClone(inv);
  missing.unresolved.dynamicSkillAcquisition.pop();
  assert.throws(()=>resolveDomains(missing),/Acquisition sites/);
  const byRule=new Map(m.skills.flatMap(s=>s.executableRules.filter(r=>!r.requiresSpent).map(r=>[r.id,{key:s.key}])));
  const altered=structuredClone(inv);
  altered.labRules.find(r=>r.id===103).body='skip';
  assert.throws(()=>laboratoryRules(altered,byRule),/Training 103 body/);
});

test('reject unreviewed flags, changed fingerprints and unsupported clause positions',()=>{
  const rows=materials.rows.map(r=>r.review?{...r,revision:r.revision+1}:r);
  assert.throws(()=>reviewNotes(rows),/Stale note/);
  const sources=materials.rows.map(r=>r.binding?{...r,ruleFingerprint:'wrong'}:r);
  assert.throws(()=>sourceBindings(installed,m.profiles.map(p=>({...p})),sources),/Changed source/);
  const row={id:'fixture',needs:[{tag:'card.draw',positions:[1]}]};
  const source={requirements:{capabilityTags:['card.draw']},index:{labels:{'atom.card.draw':[0]}}};
  assert.throws(()=>candidates(row,source),/No clause/);
  assert.throws(()=>candidates(row,{...source,index:{labels:{}}}),/Unsupported selection/);
});

test('snapshot check is read only and rejects missing or edited documents',()=>{
  const files=documents(m);
  for(const file of Object.values(files))assert.doesNotMatch(file,/\bundefined\b|\[object Object\]/);
  const dir=mkdtempSync(join(tmpdir(),'opensha-p0-'));
  try{
    assert.throws(()=>snapshots(dir,files,false),/Stale P0/);
    snapshots(dir,files,true);
    snapshots(dir,files,false);
    const file=join(dir,'materials.md');
    writeFileSync(file,'edited');
    assert.throws(()=>snapshots(dir,files,false),/materials.md/);
    assert.equal(readFileSync(file,'utf8'),'edited');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('inert JSON cannot close its script block and only the local viewer is executable',()=>{
  const example={title:'</script><script>alert(1)</script>',source:'<b>中文 & 示例</b>'};
  const page=html(example);
  assert.doesNotMatch(page,/<script\s+src=|<script>alert|innerHTML|\bfetch\(/);
  assert.equal(page.match(/<\/script>/g).length,2);
  const chunk=page.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1];
  assert.deepEqual(JSON.parse(chunk),example);
  const source=page.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert(page.includes("script-src 'sha256-"+createHash('sha256').update(source).digest('base64')+"'"));
});

test('version routes preserve ownership, status and rule-specific shape evidence',()=>{
  const files=documents(m);
  const read=name=>files[name+'.jsonl'].trim().split('\n').map(line=>JSON.parse(line));
  const versions=read('versions'),generals=read('generals'),gaps=read('gaps');
  assert.equal(generals.length,697);
  assert.equal(new Set(generals.flatMap(g=>g.versions)).size,2614);
  assert.equal(versions.length,2648);
  assert.equal(gaps.filter(g=>g.evidence==='gap').length,52);
  assert.equal(new Set(gaps.flatMap(g=>g.versions.map(v=>v.id))).size,352);
  for(const v of versions){
    if(v.status==='installed')assert.deepEqual(v.rules.map(r=>r.id),v.binding.ruleIds);
    else if(v.status==='offline')assert(v.rules.length&&v.rules.every(r=>!r.dispatcher));
    else assert.deepEqual(v.rules,[]);
    for(const rule of v.rules)for(const edge of [...rule.backend,...rule.context]){
      assert(edge.unique||edge.branches?.length,edge.kind);
      const effect=m.effects.find(e=>e.kind===edge.kind);
      for(const [shape,field,value] of edge.branches??[]){
        assert(effect.shapes.find(s=>s.id===shape).branches.some(b=>b.field===field&&b.value===value&&
          b.rules?.some(r=>r.key===rule.key&&r.id===rule.id)));
      }
    }
  }
  const variants=lookup(m,'route','1168@20127');
  assert.equal(variants.length,2);
  const ghost=variants.find(v=>v.binding);
  assert.equal(ghost.rules[0].dispatcher.function,'querySkills');
  assert(ghost.handlers.some(h=>h.kind==='replaceJudge'));
  const unknown=one('route','16786@37845');
  assert.equal(unknown.status,'source-unavailable');
  assert.deepEqual(unknown.candidates,[]);
  const parallel=lookup(m,'route','鬼才').find(v=>!v.binding&&v.comparisons.length);
  assert(parallel.comparisons.every(c=>c.ruleFingerprint===parallel.ruleFingerprint&&c.binding));
  assert.deepEqual(parallel.rules,[]);
});

test('clause opinions are version-scoped, contract-checked and cannot install a rule',async()=>{
  const {clauseReviews}=await import('./clause-review.mjs');
  const data=readFileSync(new URL('./clause-reviews.jsonl',import.meta.url),'utf8')
    .trim().split('\n').map(line=>JSON.parse(line));
  const reviewed=clauseReviews(materials,m.operations,data);
  assert.equal(reviewed.size,2647);
  assert.equal([...reviewed.values()].flatMap(r=>r.parts).length,4905);
  const first=materials.rows.find(r=>r.id===data[1].id);
  const changed=structuredClone(data[1]);
  changed.clauses[0]=['event.signal'];
  assert.throws(()=>clauseReviews(materials,m.operations,[data[0],changed,...data.slice(2)]),/Unwitnessed/);
  assert.throws(()=>clauseReviews(materials,m.operations,[data[0],...data.slice(2)]),/Stale clause/);
  assert.throws(()=>clauseReviews({...materials,rows:[{...first,revision:first.revision+1}]},m.operations,data),/Stale clause/);
  const files=documents(m);
  const read=name=>files[name+'.jsonl'].trim().split('\n').map(line=>JSON.parse(line));
  const atoms=read('atom-routes'),programs=read('rule-routes');
  assert.equal(atoms.length,m.operations.length);
  for(const a of atoms)for(const [key,id] of a.references){
    const rule=programs.find(r=>r.id===id&&r.key===key);
    assert(rule?.dispatcher&&rule.atoms.some(o=>o.atom===a.id));
  }
  for(const v of read('versions')){
    if(v.status==='unbound')assert.deepEqual(v.rules,[]);
    if(v.status==='source-unavailable')assert(!v.review);
    for(const p of v.review?.parts??[]){
      assert(p.position>0);
      assert(p.suggested.every(a=>!p.withheld?.includes(a)&&atoms.some(o=>o.id===a)));
    }
  }
});

test('source operands keep draw modifiers, transfers and substitutions distinct',()=>{
  const versions=documents(m)['versions.jsonl'].trim().split('\n').map(line=>JSON.parse(line));
  const plans=versions.filter(v=>v.expression);
  assert.equal(plans.length,119);
  assert.equal(plans.filter(v=>v.rules.length).length,40);
  for(const v of plans){
    const {operands,links}=v.expression;
    if(operands.at==='drawBonus')assert.deepEqual(links.map(l=>l.atom),['rule.modify']);
    if(operands.family==='gain')assert(links.some(l=>l.atom===(operands.from==='source'?'card.take':'card.claim')));
    for(const {atom,ruleIds} of links){
      assert.equal(!!ruleIds.length,!!v.rules.length);
      for(const id of ruleIds)assert(v.rules.some(r=>r.id===id&&r.atoms.some(a=>a.atom===atom)));
    }
  }
});

test('atlas comparison requires the exact fingerprint and clause index, never an owner guess',async()=>{
  const {compareMirror}=await import('./mirror.mjs');
  const {indexFor}=await import('../skill-materials/evidence.mjs');
  const text='测试句。',source={id:'fixture',generalName:'甲',name:'技能',types:[],
    ruleFingerprint:createHash('sha256').update(text).digest('hex'),index:indexFor(text,[])};
  const html='const data='+JSON.stringify([{名:'乙',技:[{技能名:'技能',经典技能描述:text}]}])+', colors={}';
  assert.deepEqual(compareMirror(html,[source]).versions,[{id:'fixture',named:false}]);
  assert.deepEqual(compareMirror(html,[{...source,ruleFingerprint:'other'}]).versions,[]);
  assert.throws(()=>compareMirror(html,[{...source,index:{}}]));
  assert.throws(()=>compareMirror('const data=run(), colors={}',[source]));
});

test('whole-rule components close the review ledger without manufacturing bindings',()=>{
  const files=documents(m);
  const rows=files['versions.jsonl'].trim().split('\n').map(line=>JSON.parse(line));
  const reviewed=rows.filter(r=>r.wholeRule);
  assert.equal(reviewed.length,263);
  assert(rows.every(v=>v.rules.length||v.expression||v.review?.parts.some(p=>p.suggested.length)||
    v.wholeRule?.boundary||v.status==='source-unavailable'));
  assert(reviewed.every(v=>v.status==='unbound'&&!v.rules.length));
  const judgement=lookup(m,'route','天妒').find(v=>v.wholeRule);
  assert(judgement.atomRoutes.some(a=>a.id==='card.takeJudgement'));
  assert(reviewed.some(v=>v.name==='八阵'&&!v.wholeRule.components.length));
});

test('expanded routes include program atoms even when absent from material suggestions',async()=>{
  const {versionRoutes,routeAtoms}=await import('./routes.mjs');
  const {versions,atoms}=versionRoutes(m);
  const registered=new Set(atoms.map(a=>a.id));
  const sources=new Map(materials.rows.map(r=>[r.id,r]));
  for(const v of versions){
    const selected=routeAtoms(v);
    for(const id of selected)assert(registered.has(id),id);
    for(const rule of v.rules){
      for(const a of rule.atoms)assert(selected.has(a.atom),a.atom);
      if(v.status==='offline'){
        const original=sources.get(v.id).reviewedProgram.rules.find(r=>r.id===rule.id);
        assert.equal(rule.programKind,original.kind);
      }
    }
  }
  const feedback=lookup(m,'route','反馈').find(v=>v.binding?.key==='反馈');
  assert(feedback.atomRoutes.some(a=>a.id==='choice.offer'));
  const challenge=lookup(m,'route','强袭').find(v=>v.rules.some(r=>r.id===501059));
  assert(challenge.atomRoutes.some(a=>a.id==='filter.afterCostRange'));
  assert(challenge.handlers.some(h=>h.kind==='damage'));
});

test('factory callbacks and offline references survive the version export',async()=>{
  const {versionRoutes}=await import('./routes.mjs');
  const {versions,atoms,handlers}=versionRoutes(m);
  for(const e of handlers){
    for(const [index,s] of e.shapes.entries()){
      for(const [producer,payload] of s.sites.factory){
        assert.equal(e.payloads[producer][payload].shapeIndex,index);
      }
    }
  }
  const claim=handlers.find(e=>e.kind==='claim');
  assert.equal(claim.payloads[0][2].stage,'reclaim');
  for(const v of versions.filter(v=>v.status==='offline')){
    for(const r of v.rules)for(const {atom} of r.atoms){
      assert(atoms.find(a=>a.id===atom).offlineReferences.some(ref=>
        ref.version===v.id&&ref.id===r.id&&ref.key===r.key));
    }
  }
  const draw=atoms.find(a=>a.id==='hand.drawDeficit');
  assert(!draw.references.length&&draw.offlineReferences.some(r=>r.id===302152));
});

test('shared program references stay on the actual source or granted stage',async()=>{
  const {versionRoutes}=await import('./routes.mjs');
  const {programs,atoms}=versionRoutes(m);
  const scoped=programs.filter(r=>r.scope);
  assert.equal(scoped.length,6);
  for(const r of scoped){
    assert.deepEqual(r.atoms.map(a=>a.atom),r.scope.ownAtoms);
    if(r.scope.role==='grant')assert.equal(r.requiresSpent,r.scope.sourceKey);
    else for(const a of r.scope.grantOnly){
      assert(!atoms.find(o=>o.id===a).references.some(([key,id])=>key===r.key&&id===r.id));
    }
  }
  const qingce=lookup(m,'route','清侧').find(v=>v.binding?.scope==='derived');
  assert(qingce.rules[0].scope.hostEffects.includes('take'));
  assert(qingce.handlers.some(h=>h.kind==='take'));
});

test('training references and clause evidence remain separate from product admission',async()=>{
  const {versionRoutes}=await import('./routes.mjs');
  const {versions}=versionRoutes(m);
  assert.equal(versions.filter(v=>v.training).length,15);
  const armor=versions.find(v=>v.name==='八阵'&&v.training);
  assert.equal(armor.training[0].handler,'item');
  assert.equal(armor.status,'unbound');
  const proposed=(v,id)=>v.review.parts.some(p=>p.suggested.includes(id));
  assert(versions.some(v=>v.name==='强袭'&&proposed(v,'health.damage')));
  assert(!versions.some(v=>v.name==='武库'&&proposed(v,'mark.write')));
  assert(versions.filter(v=>v.review).every(v=>v.review.basis==='revision'));
});
