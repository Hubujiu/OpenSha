import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installedInputs,reviewReceipt} from './installed.mjs';
import {candidatePlan,candidatePrograms,checkInstalledProfile,checkRawReviews,digest,replayCandidate,selectCandidate} from './programs.mjs';
import {quota} from '../../engine/skill-dsl/challenge-book.ts';
import {targetAllows} from '../../engine/atomic/challenges.ts';

const json=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
const plan=await candidatePlan();
const emit=key=>selectCandidate(plan,'--emit',key);
const bytes=value=>JSON.stringify(value)+'\n';
const page=id=>plan.materials.find(s=>s.skillPageId===id&&!s.historical&&s.mode==='经典');

test('the six stock reviews changed only their subscription keys',()=>{
  // Reconstruct the old program from each newly generated one, then compare
  // the entire review payload with the digest recorded before the migration.
  const reviewed=[
    [3606,'9e86875afd12b0c2e235b9051e76b022d3e0c93130f9c86fcbf85ba455160dde',
      'b4643c4edcb79e7efb1c1a3a17d7cc0b38142cc40d5f781fbc2c6c71d268970c'],
    [368,'b2af3a8a9c5c15620a5c49aad092db8bfdc335730227ffc90fcebd1499dd9c8c',
      '3d2e3875d5810c4d4d5bc2b5cad30c4a496a7bb23d9aab5b506199dc78b11546'],
    [1605,'7270338770748f426cf194f32a392e20a85c84202b550fabe569ba31c827493c',
      '1e292f481e994b887f7d25a63b3d465b6aad7a30b46005699c70f84a1f300d96'],
    [365,'dbc9b52740764a8ea8df109c44a3a97473b46f6a16c69cdce9e52102a852854a',
      'c65da9491704075541c9044702ed895d31ea7298fffe774767005cb83752ce71'],
    [1417,'549de18b17d4a5f13d5d24f548e5b87d4de2c04c0c1acbca8cd4a16e9a893bc4',
      '5dfcbbfd19fdf2061cce1f0c98c609c51fa3ef0688c8c640f6435819f93b670e'],
    [564,'04f793fc8e94929f222295c12577a417685fdf7eadb133ec315f2d1f8fdf04bc',
      '25605a4112f4870e66a8d696baa18316b33e9f7a7f222f9a22f6f2af713aefb0'],
  ];
  const pins=json('program-reviews').reviewed;
  const {catalog,reviews}=installedInputs();
  for(const [id,hash,receipt] of reviewed){
    const {key,program}=structuredClone(plan.skills.find(s=>s.evidence.material.skillPageId===id));
    const {name,hp,gender,faction,identity,programDigest}=pins.find(p=>p.skill===id);
    const payload={name,hp,gender,faction,identity,key,program};
    assert.equal(digest(payload),programDigest);
    for(const rule of program.data.skills[0].rules){
      assert.deepEqual(rule.bindTo,{skill:{name:key}});
      rule.bindTo={general:{name}};
    }
    assert.equal(digest(payload),hash);
    const slot=catalog.flatMap(h=>h.skills).find(s=>s.reference.skillPageId===id);
    const {reference,programs}=structuredClone(slot);
    const row=reviews.rows.find(r=>r.page===id);
    const review=()=>reviewReceipt(reference,programs,row.signals,row.status,row.scope);
    assert.equal(review(),row.receipt);
    for(const {executable} of programs){
      assert.deepEqual(executable.bindTo,{skill:{name:key}});
      executable.bindTo={general:{name}};
    }
    assert.equal(review(),receipt);
  }
});

test('candidate plan accounts for every mode and material without opening admission',()=>{
  assert.equal(plan.admission,'material-only');
  const source=[...json('skills'),...json('unlinked')],modes=[...json('legacy-versions'),...json('legacy-exclusions')];
  assert.deepEqual(plan.materials.map(r=>r.materialId),source.map(s=>s.id));
  assert.deepEqual(new Set(plan.groups.map(r=>r.versionKey).filter(Boolean)),new Set(modes.map(m=>m[0])));
  assert.equal(plan.groups.length,plan.counts.modes+plan.counts.extraModes);
  assert.equal(plan.materials.filter(r=>!r.reasons.length).length,plan.skills.length);
  assert.equal(plan.groups.filter(r=>!r.reasons.length).length,plan.heroes.length);
  assert(plan.materials.filter(s=>s.historical).every(s=>s.reasons.includes('historical')));
  assert(plan.materials.filter(s=>s.generalPageId===null).every(s=>s.reasons.includes('unlinked-owner')));
  for(const r of plan.materials.filter(s=>s.skillPageId===1059&&s.mode!=='经典'))
    assert(r.reasons.includes('unreviewed-mode'));
  assert(page(16786).reasons.includes('source-unavailable'));
  assert(page(2476).reasons.includes('installed-distance-scope-narrower'));
  for(const id of [16786,2476])assert.throws(()=>selectCandidate(plan,'--skill',page(id).materialId));
  assert.equal(replayCandidate(plan,bytes(plan)).verified,'--plan');
});

test('classic 1059 binds its own quota, cost, post-payment reach and damage',()=>{
  const candidate=emit('msgs-1058-classic');
  const {input,compiled:[rule]}=candidate;
  assert.equal(input.admission,'material-only');
  assert.equal(input.sourceDigest,'04e2d0945473989b8499fc5f15ed9a4ae482b9d6352f7c7a8efd662822706669');
  assert.equal(input.heroDigest,'a209b9933101af97545f93c007fbb2036aba16150020ff94661ae0e5f22ac305');
  assert.equal(input.evidence[0].material.skillRevision,39432);
  assert.deepEqual(rule.prices,[['hp',1,'hp',-1],['discardSlot','weapon','weapon',2]]);
  assert.deepEqual(rule.body,[['paid',[['damage','owner','target',1]]]]);
  assert.equal(rule.timing,'play');
  assert.equal(quota(rule,1),quota(rule,2));
  const permits=(active,other,spent,range)=>targetAllows(rule.filters,active,other,spent,false,false,range);
  assert(permits(true,true,false,true));
  assert(!permits(true,true,false,false));
  assert(!permits(true,true,true,true));
  assert(!permits(true,false,false,true));
  assert(!permits(false,true,false,true));
  assert.equal(replayCandidate(plan,bytes(candidate)).verified,'--emit');
});

test('a registered version is generated independently and matches each installed program',()=>{
  const {input,compiled}=emit('msgs-351-classic');
  assert.equal(input.sourceDigest,'fe78dcef50c2b3fc06eeabf407714bcf98b2bf473e6c27a5ecc4f122ac4986e0');
  assert.equal(input.heroDigest,'9bd772ec971d0fda649154f8a37a11ec9a7b1ed16606afe0bba8e1f43d0fe090');
  assert.equal(compiled.pack.rules[0].point,'@unlimitedUse');
  assert.equal(emit('msgs-1536-classic').input.hero.skills[0].programs[0].kind,'action');
});

test('a reviewed slot cannot silently stand in for other skills or matching text',()=>{
  const id=page(3606).materialId,skill=selectCandidate(plan,'--skill',id);
  assert.equal(replayCandidate(plan,bytes(skill)).verified,'--skill');
  assert.deepEqual(skill.groupReasons,['missing-programs']);
  assert.throws(()=>emit('msgs-2086-classic'),/No complete/);
  const other=selectCandidate(plan,'--skill',page(3920).materialId);
  assert.equal(other.evidence.material.ruleFingerprint,skill.evidence.material.ruleFingerprint);
  assert.throws(()=>replayCandidate(plan,bytes({...skill,evidence:other.evidence})),/canonical/);
  assert.throws(()=>replayCandidate(plan,bytes({...skill,groupReasons:[]})),/canonical/);
});

test('canonical replay rejects self-signed omissions, mode transfers and changed executable data',()=>{
  for(const change of [
    ({input})=>input.admission='approved',
    ({input})=>input.hero.skills.pop(),
    ({input})=>input.hero.profile.hp++,
    ({input})=>input.evidence[0].material.mode='国战',
    ({input})=>input.evidence[0].material.generalRevision++,
    ({input})=>input.evidence[0].material.skillRevision++,
    ({input})=>input.hero.skills[0].programs[0].data.filters=[],
    ({compiled})=>compiled[0].frequency='target',
  ]){
    const copy=structuredClone(emit('msgs-1058-classic'));
    change(copy);
    copy.input.heroDigest=digest(copy.input.hero);
    copy.input.sourceDigest=digest(copy.input.evidence);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
  const valid=bytes(emit('msgs-1058-classic'));
  assert.throws(()=>replayCandidate(plan,'{"input":{},'+valid.slice(1)),/canonical/);
});

test('exact reviews require present, unique and verified current pages and source analysis',()=>{
  const generals=json('generals'),skills=json('skills'),report=json('evidence');
  const s=skills.find(r=>r.id===page(1059).materialId),others=skills.filter(r=>r!==s);
  const generate=(rows,analysis=report)=>candidatePrograms({generals,skills:rows},analysis);
  for(const changed of [[],[s,s],[{...s,version:'国战'}],[{...s,historical:'原版'}],
    [{...s,ruleFingerprint:page(353).ruleFingerprint}],[{...s,generalId:'biligame-msgs:general:351'}],
    [{...s,source:{...s.source,revisionId:s.source.revisionId+1}}]])
    assert.throws(()=>generate([...others,...changed]));
  assert.throws(()=>generate(skills,{...report,analyzed:report.analyzed.filter(a=>a.id!==s.id)}),/unresolved/);
  assert.throws(()=>checkRawReviews({generalPages:[],skillPages:[]}),/original/);
});

test('installation cannot drop a version key or accept a stale source revision',()=>{
  for(const key of ['msgs-351-classic','msgs-1058-classic']){
    const {hero,evidence}=emit(key).input;
    const revision=evidence[0].material.generalRevision;
    const normalized={...hero.profile,versionKey:key};
    assert.equal(Object.hasOwn(hero.profile,'versionKey'),key==='msgs-1058-classic');
    checkInstalledProfile(hero.profile,key,revision,normalized);
    checkInstalledProfile(hero.profile,key,revision,{...normalized,revision});
    for(const mismatch of [{revision:revision+1},{revision:null},{revision:String(revision)},{versionKey:undefined}])
      assert.throws(()=>checkInstalledProfile(hero.profile,key,revision,{...normalized,...mismatch}),/identity/);
    assert.throws(()=>checkInstalledProfile({...hero.profile,versionKey:'other'},key,revision,normalized),/version/);
  }
});

test('a fabricated in-memory plan is not a trusted verifier for itself',()=>{
  const fake=structuredClone(plan);
  fake.heroes[0].input.admission='approved';
  assert.throws(()=>replayCandidate(fake,bytes(fake.heroes[0])),/regenerated/);
  assert.throws(()=>{plan.heroes[0].input.admission='approved';},TypeError);
});

test('current sources and released program scopes are checked independently for every registered slot',async()=>{
  const {compareInstalled,installedInputs}=await import('./installed.mjs');
  const input=installedInputs(),report=compareInstalled(input);
  assert.equal(report.counts.versions,input.catalog.length);
  assert.equal(report.counts.skills,input.bindings.flatMap(h=>h.skills).length);
  assert.equal(report.counts.programs,input.catalog.flatMap(h=>h.skills).flatMap(s=>s.programs).length);
  assert.equal(report.counts.signals['限定技'],2);
  assert.equal(report.counts.signals['觉醒技'],4);
  assert.equal(report.counts.signals['round-once'],2);
  assert.equal(report.counts.signals['recipient-per-round'],1);
  assert(report.counts.installedSkillReferences.page>0&&report.counts.installedSkillReferences.revision>0);
  for(const row of report.rows){
    assert.equal(row.reference.mode,'经典');
    if(row.status!=='bounded'){
      assert(page(row.reference.skillPageId).reasons.some(s=>s.startsWith('installed-')));
      assert.throws(()=>selectCandidate(plan,'--skill',row.reference.material),/No reviewed program/);
      assert.throws(()=>emit(row.versionKey),/No complete reviewed program group/);
    }
  }
});

test('an edited program, forged scope or copied reference cannot retain an installed review',async()=>{
  const {compareInstalled,installedInputs}=await import('./installed.mjs');
  const input=installedInputs();
  for(const change of [
    x=>x.catalog[0].skills[0].reference.mode='1V1',
    x=>x.catalog[0].skills[0].reference=x.catalog[0].skills[1].reference,
    x=>x.catalog[0].skills[0].programs[0].executable.body=[],
    x=>x.catalog[0].skills[0].programs=[],
    x=>x.bindings[0].skills[0].source.revision=x.catalog[0].skills[0].reference.generalRevision,
    x=>x.reviews.rows.pop(),
    x=>x.reviews.rows.push(x.reviews.rows[0]),
    x=>x.reviews.rows[0].signals.push('round-once'),
    x=>x.reviews.rows[0].scope='审核通过',
    x=>x.reviews.rows.find(r=>r.status!=='bounded').status='bounded',
  ]){
    const partial={...input,...structuredClone({catalog:input.catalog,bindings:input.bindings,reviews:input.reviews})};
    change(partial);
    assert.throws(()=>compareInstalled(partial));
  }
});

test('seven current and archived legal prefixes keep edition controls separate from the installed assessment',async()=>{
  const {compareInstalled,installedInputs}=await import('./installed.mjs');
  const {installedWitnesses}=await import('./witnesses.mjs');
  const input=installedInputs(),report=compareInstalled(input);
  const examples=installedWitnesses(report,input.catalog);
  assert.deepEqual(examples.map(w=>w.page),[2051,3608,3667,3674,4000,2476,13704]);
  const {productionCatalog}=await import('../../content/identity-pool.ts');
  const playable=new Set(productionCatalog.heroes.map(h=>h.versionKey));
  for(const w of examples){
    assert.equal(w.kind,'legal-prefix');
    assert.match(w.context.scenario,/^identity-pool-3-5-/);
    assert.doesNotMatch(w.control.context.scenario,/^identity-pool-3-5-/);
    const review=report.rows.find(r=>r.reference.skillPageId===w.page);
    assert.equal(w.reference.material,review.reference.material);
    if(!w.aligned){
      assert(!playable.has(review.versionKey),'Unaligned version reached the product: '+review.versionKey);
      assert(['narrower','wider','different'].includes(review.status),'Unreported installed discrepancy');
    }else{
      assert.deepEqual(w.actual,w.expected);

      assert.equal(review.status,'bounded','Revisit the source assessment of the changed example');
    }
  }
  const evidence=new Map(examples.map(w=>[w.page,w.context]));
  assert.deepEqual(evidence.get(3608).selections,[{revision:33,target:0},{revision:34,target:1}]);
  const comparison=evidence.get(3674);
  assert.deepEqual([comparison.ranks,comparison.winner,comparison.damageTarget],[[11,10],3,1]);
  assert.deepEqual(evidence.get(2476).targets,[2,4]);
  const payment=evidence.get(13704);
  assert.deepEqual([payment.actor,payment.owner,payment.card,payment.compulsory,payment.payment],[3,0,30,7,8]);
});

test('two independently reviewed challenge editions keep separate quotas and source owners',()=>{
  const original=emit('msgs-1058-classic'),changed=emit('msgs-1065-classic');
  const [a]=original.compiled,[b]=changed.compiled;
  assert.equal(a.title,b.title);
  assert.notEqual(a.key,b.key);
  assert.equal(b.id,500001);
  assert.equal(changed.input.hero.profile.versionKey,'msgs-1065-classic');
  assert.equal(changed.input.evidence[0].material.generalRevision,35226);
  assert.equal(changed.input.evidence[0].material.skillRevision,20696);
  assert.equal(quota(a,1),quota(a,2));
  assert.notEqual(quota(b,1),quota(b,2));
  assert.deepEqual(b.filters,['afterCostRange']);
  assert.deepEqual(a.prices,b.prices);
  assert.deepEqual(a.body,b.body);
  assert.throws(()=>replayCandidate(plan,bytes({...changed,compiled:original.compiled})),/canonical/);
});

test('mixed library and action groups compile every ordered printed skill and reject truncated evidence',()=>{
  const z=emit('msgs-1416-classic'),s=emit('msgs-1602-classic');
  const [phase,guess]=z.compiled;
  assert.deepEqual(phase.pack.rules.map(r=>[r.id,r.point]),[[6,'draw'],[7,'@drawCount']]);
  assert.equal(phase.pack.rules[1].requireAll[1].marked.n,phase.pack.rules[0].id);
  assert.deepEqual(phase.pack.rules[1].replace,{add:{n:1}});
  assert.deepEqual(guess[0].body.map(op=>op[0]),['chooseSuit','sampleHand','moveCard','revealCard','differentSuit']);
  assert.equal(guess[0].once,true);
  assert.equal(guess[0].minHand,1);
  const [recovery,draw]=s.compiled;
  assert.deepEqual(recovery[0].cards,{from:'hand',min:2,max:2,pay:'discard'});
  assert.deepEqual(recovery[0].targets,{count:1,other:true,injured:true,gender:'男',pair:'any',freeTreasure:false});
  assert.deepEqual(recovery[0].body,[['heal','owner',1],['heal','target',1]]);
  assert.equal(draw.pack.rules[0].point,'离开装备区后');
  assert.equal(draw.pack.rules[0].body.ask.yes.seq.rest.act.effect.draw.n,2);
  for(const group of [z,s]){
    assert.deepEqual(group.input.evidence.map(e=>e.material.ordinal),['1','2']);
    assert.deepEqual(group.input.hero.profile.skills,group.input.hero.skills.map(slot=>slot.key));
    assert.equal(replayCandidate(plan,bytes(group)).verified,'--emit');
    for(const keep of [rows=>rows.slice(0,1),rows=>rows.slice(1),rows=>rows.toReversed()]){
      const copy=structuredClone(group);
      copy.input.hero.skills=keep(copy.input.hero.skills);
      copy.input.hero.profile.skills=keep(copy.input.hero.profile.skills);
      copy.input.evidence=keep(copy.input.evidence);
      copy.compiled=keep(copy.compiled);
      copy.input.heroDigest=digest(copy.input.hero);
      copy.input.sourceDigest=digest(copy.input.evidence);
      assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
    }
  }
  const exchange=selectCandidate(plan,'--skill',page(2123).materialId);
  assert.deepEqual(exchange.compiled[0].body,[['draw','owner','selected']]);
  assert.deepEqual(exchange.groupReasons,[]);
  assert.deepEqual(emit('msgs-2122-classic').compiled[0],exchange.compiled);
  const unfinished=selectCandidate(plan,'--skill',page(3720).materialId);
  assert(unfinished.groupReasons.includes('missing-programs'));
  assert.throws(()=>emit('msgs-1039-classic'),/No complete/);
});

test('a new two-skill identity has independent per-point and replacement material semantics',async()=>{
  const {matchesQuery}=await import('../../engine/skill-dsl/queries.ts');
  const {enabled}=await import('../../engine/atomic/events.ts');
  const standard=emit('msgs-1166-classic'),updated=emit('msgs-1178-classic');
  const [[oldTake],[oldSwap]]=standard.compiled,[[take],[swap]]=updated.compiled;
  assert.equal(oldTake.repeat,undefined);
  assert.equal(take.repeat,'point');
  assert.equal(take.title,'反馈');
  assert.equal(take.id,303506);
  assert(enabled(take,true,0)&&!enabled(take,false,0));
  assert.deepEqual(take.body[0][3],['zone','source','obtain',false]);
  assert.deepEqual(take.body[0][5],[['announce','base'],['take','source','selected','obtain']]);
  assert.deepEqual(take.body[0][6],[]);
  assert.equal(swap.id,103507);
  assert.equal(swap.announce,'鬼才');
  assert.equal(swap.value,'discard');
  for(const zone of ['hand','storage','equipment']){
    assert.equal(matchesQuery(oldSwap,{zone}),zone==='hand');
    assert.equal(matchesQuery(swap,{zone}),zone==='hand'||zone==='equipment');
  }
  assert.deepEqual(updated.input.evidence.map(e=>[e.material.generalRevision,e.material.skillPageId,
    e.material.skillRevision]),[[34826,3506,20129],[34826,3507,20130]]);
  assert.equal(replayCandidate(plan,bytes(updated)).verified,'--emit');
  for(const change of [
    h=>delete h.skills[0].programs[0].data.repeat,
    h=>h.skills[1].programs[0].data.when.zone=['hand'],
    h=>h.skills[1].programs[0].data.announce='反馈',
    h=>h.skills[0]=standard.input.hero.skills[0],
  ]){
    const copy=structuredClone(updated);
    change(copy.input.hero);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('a single view-as slot keeps both ordered conversions and rejects edition substitutions',async()=>{
  const {matchesQuery}=await import('../../engine/skill-dsl/queries.ts');
  const pair=emit('msgs-355-classic'),[attack,evade]=pair.compiled;
  assert.equal(pair.input.hero.skills.length,1);
  assert.deepEqual(pair.compiled.map(r=>[r.id,r.value]),[[100002,'杀'],[100003,'闪']]);
  const draft=selectCandidate(plan,'--skill',page(1457).materialId);
  assert.deepEqual(draft.programs.map(p=>p.data.announce),['龙胆','龙胆']);
  assert.equal(draft.evidence.material.ruleFingerprint,pair.input.evidence[0].material.ruleFingerprint);
  assert.notEqual(draft.evidence.material.generalPageId,pair.input.evidence[0].material.generalPageId);
  assert.throws(()=>emit('msgs-1447-classic'),/No complete/);
  assert.equal(replayCandidate(plan,bytes(draft)).verified,'--skill');
  const [red]=emit('msgs-228-classic').compiled,[black]=emit('msgs-1016-classic').compiled;
  assert.equal(red.value,'杀');
  assert.equal(black.value,'过河拆桥');
  for(const zone of ['hand','equipment','storage',undefined]){
    const valid=zone!==undefined;
    assert.equal(matchesQuery(attack,{zone,face:'闪'}),valid);
    assert.equal(matchesQuery(evade,{zone,shape:'attack'}),valid);
    assert(!matchesQuery(attack,{zone,face:'杀'}));
    assert(!matchesQuery(evade,{zone,shape:'other'}));
    for(const color of ['red','black',undefined]){
      assert.equal(matchesQuery(red,{zone,color}),valid&&color==='red');
      assert.equal(matchesQuery(black,{zone,color}),valid&&color==='black');
    }
  }
  for(const change of [a=>a.pop(),a=>a.reverse(),a=>a.push(a[0]),a=>a[0]=draft.programs[0]]){
    const copy=structuredClone(pair);
    change(copy.input.hero.skills[0].programs);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('phase history, recovery source, response demand and trick range stay independently guarded',async()=>{
  const {matchesQuery}=await import('../../engine/skill-dsl/queries.ts');
  const [skip]=emit('msgs-1932-classic').compiled;
  assert(matchesQuery(skip,{phase:'discard',attacked:'no'}));
  assert(!matchesQuery(skip,{phase:'discard',attacked:'yes'}));
  assert(!matchesQuery(skip,{attacked:'no'}));
  const lord=emit('msgs-2122-classic'),[bonus]=lord.compiled[1];
  assert.deepEqual(lord.input.evidence[1].material.types,['主公技','锁定技']);
  assert.equal(bonus.value,'1');
  for(const lord of ['no','yes'])for(const other of ['no','yes'])for(const faction of ['吴','魏','hidden'])
    assert.equal(matchesQuery(bonus,{lord,other,faction}),lord==='yes'&&other==='yes'&&faction==='吴');
  const [twice]=emit('msgs-2078-classic').compiled;
  assert.equal(twice.value,'2');
  for(const request of ['evade','duel'])assert(matchesQuery(twice,{request}));
  assert(!matchesQuery(twice,{need:'slash'}));
  const [draw,[range]]=emit('msgs-367-classic').compiled;
  assert.deepEqual(draw.pack.rules[0].requireAll[1],{family:{name:'锦囊'}});
  assert(matchesQuery(range,{shape:'trick'}));
  assert(!matchesQuery(range,{shape:'attack'}));
});

test('replacement offers retain the ordinary draw and do not mix bonus and theft continuations',()=>{
  const [steal]=emit('msgs-1931-classic').compiled,[bonus]=emit('msgs-679-classic').compiled;
  for(const rule of [steal,bonus]){
    assert.equal(rule.point,'replaceDraw');
    assert.deepEqual(rule.body[0][6],[['draw','owner','normal',0]]);
  }
  assert.deepEqual(steal.body[0][3],['seats','otherHands',1,2,-1,1]);
  assert.deepEqual(steal.body[0][5].slice(1),[['take','seats','randomHand','obtain']]);
  assert.deepEqual(bonus.body[0][5].slice(1),[['turnBonus',['slash','duel'],1],['draw','owner','normal',-1]]);
  assert.deepEqual(bonus.bonus,bonus.body[0][5][1]);
  const [closing]=emit('msgs-1990-classic').compiled;
  assert.equal(closing.point,'end');
  assert.deepEqual(closing.body[0][5].slice(1),[['draw','owner',3,0],['turnOver','owner']]);
  assert.deepEqual(closing.closing,{tag:closing.witness,draw:3,flip:true});
});

test('the two lord requests preserve their windows, allied factions and independent companion skills',async()=>{
  const {matchesQuery}=await import('../../engine/skill-dsl/queries.ts');
  const {progressIndex}=await import('../../engine/atomic/actions.ts');
  const {enabled}=await import('../../engine/atomic/events.ts');
  const [[claim],[wei]]=emit('msgs-458-classic').compiled,[[gift],[shu]]=emit('msgs-141-classic').compiled;
  assert.equal(wei.value,'魏');
  assert.equal(shu.value,'蜀');
  for(const need of ['evade','slash','playSlash'])for(const lord of ['yes','no']){
    assert.equal(matchesQuery(wei,{need,lord}),lord==='yes'&&need==='evade');
    assert.equal(matchesQuery(shu,{need,lord}),lord==='yes'&&need!=='evade');
  }
  assert(!enabled(claim,true,0));
  assert(enabled(claim,false,1));
  assert.deepEqual(claim.body[0][5].at(-1),['claim','costs']);
  assert.deepEqual(gift.cards,{from:'hand',min:1,max:'all',pay:'give'});
  assert(!gift.once&&gift.targets.other);
  const [[op,marks,reward]]=gift.body;
  assert.equal(op,'progress');
  assert.deepEqual(reward,[['heal','owner',1]]);
  for(let previous=0;previous<=2;previous++)for(const count of [1,2,3])
    assert.equal(progressIndex(marks.slice(0,previous),marks,count).crossed,previous<2&&previous+count>=2);
});

test('target exclusions and payment-dependent redirection are local to their reviewed slots',async()=>{
  const {matchesQuery}=await import('../../engine/skill-dsl/queries.ts');
  const [[survey],[empty]]=emit('msgs-359-classic').compiled;
  assert.deepEqual(survey.body[0][5][1],['arrangeTop',5,'living','survey']);
  for(const hand of ['empty','nonempty'])for(const shape of ['attack','challenge','trick','other'])
    assert.equal(matchesQuery(empty,{shape,hand}),hand==='empty'&&['attack','challenge'].includes(shape));
  const [[block],last]=emit('msgs-561-classic').compiled;
  for(const face of ['顺手牵羊','乐不思蜀','杀'])assert.equal(matchesQuery(block,{face}),face!=='杀');
  assert.equal(last.pack.rules[0].point,'失去最后手牌后');
  const [[delay],[redirect]]=emit('msgs-1379-classic').compiled;
  assert.equal(delay.value,'乐不思蜀');
  assert(matchesQuery(delay,{zone:'equipment',suit:'♦'}));
  assert(!matchesQuery(delay,{zone:'hand',suit:'♥'}));
  assert.equal(redirect.point,'targeted');
  assert.deepEqual(redirect.body[0][3],['cardSeat','owned','afterPaymentReach',1]);
  assert.deepEqual(redirect.body[0][5].slice(1),[['pay','owner','single'],['resumeUse','selected']]);
  assert.deepEqual(redirect.body[0][6],[['resumeUse','original']]);
  const [[save],[heal]]=emit('msgs-2136-classic').compiled;
  for(const window of ['rescue','other'])for(const turn of ['own','other'])for(const color of ['red','black'])
    assert.equal(matchesQuery(save,{zone:'hand',color,turn,window}),window==='rescue'&&turn==='other'&&color==='red');
  assert(heal.once&&heal.targets.injured&&!heal.targets.other);
  assert.deepEqual(heal.cards,{from:'hand',min:1,max:1,pay:'discard'});
  for(const pageId of [3473,3614,4278]){
    const skill=selectCandidate(plan,'--skill',page(pageId).materialId);
    assert(skill.groupReasons.includes('missing-programs'));
    assert.throws(()=>emit(skill.evidence.material.versionKey),/No complete/);
  }
});

test('the second injury receiver offers one draw even without claimable cards',async()=>{
  const {enabled}=await import('../../engine/atomic/events.ts');
  const original=emit('msgs-458-classic'),changed=emit('msgs-467-classic');
  const [[claim],[recruit]]=changed.compiled;
  assert.deepEqual(changed.input.evidence.map(e=>[e.material.generalRevision,e.material.skillPageId,
    e.material.skillRevision]),[[35234,3503,30707],[35234,3504,30694]]);
  assert.equal(claim.id,303503);
  assert.equal(claim.point,'injured');
  assert.equal(claim.repeat,undefined);
  assert.deepEqual(claim.body[0][5],[['announce','base'],['claim','availableCosts'],['draw','owner',1,0]]);
  assert.deepEqual(claim.body[0][6],[]);
  for(const sourceAlive of [true,false])for(const count of [0,1,2]){
    assert(enabled(claim,sourceAlive,count));
    assert.equal(enabled(original.compiled[0][0],sourceAlive,count),count>0);
  }
  assert.notEqual(recruit.key,original.compiled[1][0].key);
  assert.deepEqual(recruit.conditions,original.compiled[1][0].conditions);
  assert.equal(recruit.value,'魏');
  for(const change of [
    s=>s[0].programs[0].data.when.push('processingCosts'),
    s=>s[0].programs[0].data.repeat='point',
    s=>s[0].programs[0].data.body[0][5].pop(),
    s=>s[1]=original.input.hero.skills[1],
  ]){
    const copy=structuredClone(changed);
    change(copy.input.hero.skills);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('matched comparisons preserve range and tie branches while injury draw rules differ by edition',async()=>{
  const {drawDeficit,belowHand}=await import('../../engine/atomic/events.ts');
  const {instruction}=await import('../../engine/skill-dsl/challenge-book.ts');
  const original=emit('msgs-2150-classic'),changed=emit('msgs-2153-classic');
  const [[compare],[refill]]=original.compiled,[[second],[bonus]]=changed.compiled;
  assert.deepEqual(original.input.evidence.map(e=>[e.material.generalRevision,e.material.skillRevision]),
    [[34831,43487],[34831,20699]]);
  assert.deepEqual(changed.input.evidence.map(e=>[e.material.generalRevision,e.material.skillRevision]),
    [[34070,43486],[34070,20702]]);
  assert.notEqual(compare.key,second.key);
  assert.deepEqual(compare.body,second.body);
  assert.deepEqual(compare.compare,second.compare);
  for(const a of [compare,second]){
    assert.equal(quota(a,1),quota(a,2));
    assert.equal(a.compare.settle,'payment');
    for(const higher of [true,false])for(const comparable of [true,false])
      assert.equal(targetAllows(a.filters,true,true,false,comparable,higher,false),higher&&comparable);
    assert.deepEqual(instruction(a,'win'),[['chooseInRange','target','指定受伤者',[['damage','target','chosen',1]]]]);
    for(const outcome of ['loss','tie'])assert.deepEqual(instruction(a,outcome),[['damage','target','owner',1]]);
  }
  for(const a of [refill,bonus]){
    assert.equal(a.repeat,'point');
    assert.deepEqual(a.body[0][3].slice(0,2),['living','all']);
    assert.deepEqual(a.body[0][6],[]);
  }
  const [,fill]=refill.body[0][5];
  assert.deepEqual(fill,['drawTo','recipient','maxHp',5]);
  assert.equal(drawDeficit(1,4,fill[3]),3);
  assert.equal(drawDeficit(1,7,fill[3]),4);
  assert.equal(drawDeficit(6,7,fill[3]),0);
  const [,two,conditional]=bonus.body[0][5];
  assert.deepEqual(two,['draw','recipient',2,0]);
  assert.deepEqual(conditional,['ifHandBelow','recipient','maxHp',[['announce','bonus'],['draw','owner',1,0]]]);
  assert(belowHand(3,1,4,conditional[2]));
  assert(!belowHand(4,1,4,conditional[2]));
  const mixed=structuredClone(original);
  mixed.input.hero.skills[1].programs[0].data.body=changed.input.hero.skills[1].programs[0].data.body;
  mixed.input.heroDigest=digest(mixed.input.hero);
  assert.throws(()=>replayCandidate(plan,bytes(mixed)),/canonical/);
});

test('retrial settlement, repeatable black judgements and per-point gifts retain distinct windows',async()=>{
  const {enabled,giftPairs}=await import('../../engine/atomic/events.ts');
  const pair=emit('msgs-2048-classic');
  const [[claim],[share]]=pair.compiled;
  assert.deepEqual(pair.input.evidence.map(e=>[e.material.skillPageId,e.material.skillRevision]),
    [[3570,20154],[3572,28315]]);
  assert.equal(claim.point,'judged');
  assert(enabled(claim,false,0,false)&&!enabled(claim,false,0,true));
  assert.deepEqual(claim.body[0][5],[['announce','base'],['claim','judgement']]);
  for(const id of [2050,3962]){
    const other=selectCandidate(plan,'--skill',page(id).materialId);
    assert.equal(other.evidence.material.ruleFingerprint,pair.input.evidence[0].material.ruleFingerprint);
    assert.notEqual(other.key,claim.key);
    assert.throws(()=>replayCandidate(plan,bytes({...other,compiled:[claim]})),/canonical/);
  }
  const repeat=selectCandidate(plan,'--skill',page(2040).materialId).compiled[0];
  assert.equal(repeat.point,'prepare');
  assert.deepEqual(repeat.body[0][5][1],['judge',['♠','♣'],[['claim','judgement'],['again']],[]]);
  assert.equal(share.repeat,'point');
  const [,draw,distribution]=share.body[0][5];
  assert.deepEqual(draw,['draw','owner',2,0]);
  assert.deepEqual(distribution.slice(0,4),['giveUpTo','hand',2,'others']);
  for(const given of [0,1,2]){
    const pairs=giftPairs([7,9],[0,1,3],1,given,distribution[2]);
    assert.equal(pairs.length,given>=2?0:4);
    assert(pairs.every(p=>p.target!==1&&p.target!==2));
  }
});

test('scheduled hand equalization uses both close boundaries and caps draws alone',async()=>{
  const {boundary,handDelta}=await import('../../engine/atomic/records.ts');
  const {scheduleOp}=await import('../../engine/skill-dsl/record-book.ts');
  const candidate=emit('msgs-2611-classic'),[record]=candidate.compiled;
  assert.deepEqual(record.record.slice(0,4),['recordChoice','closing','others','any']);
  const op=scheduleOp(record);
  assert.deepEqual(op,['schedule','ownClose','nextRecipientClose',['matchHand','owner','recipient',5,'弃置手牌']]);
  const pending={turn:7,target:4,ownDone:false};
  assert.equal(boundary(pending,0,0,7,true),'first');
  pending.ownDone=true;
  assert.equal(boundary(pending,0,3,8,true),'wait');
  assert.equal(boundary(pending,0,4,9,true),'last');
  assert.equal(boundary(pending,0,4,9,false),'expire');
  assert.equal(handDelta(9,1,op[3][3]),4);
  assert.equal(handDelta(9,6,op[3][3]),0);
  assert.equal(handDelta(7,9,op[3][3]),-2);
  const copy=structuredClone(candidate);
  copy.input.hero.skills[0].programs[0].data.body[0][6][0][3][3]=9;
  copy.input.heroDigest=digest(copy.input.hero);
  assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
});

test('a mixed classic description must bind both original sections and select identity alone',async()=>{
  const {checkSections}=await import('./programs.mjs');
  const {fingerprint}=await import('./evidence.mjs');
  const sample='【身份】甲 【团战/斗地主】乙';
  const pin={selected:'身份',excluded:'团战/斗地主',ruleFingerprint:fingerprint(sample),
    selectedFingerprint:fingerprint('甲'),excludedFingerprint:fingerprint('乙')};
  checkSections(sample,pin);
  for(const text of ['【身份】甲','【团战/斗地主】乙 【身份】甲','【身份】乙 【团战/斗地主】甲',
    '【身份】甲 【身份】乙','【身份】甲 【团战/斗地主】乙 【国战】丙'])
    assert.throws(()=>checkSections(text,{...pin,ruleFingerprint:fingerprint(text)}),/identity rule section/);
  const group=emit('msgs-12848-classic');
  const [first,second]=group.input.evidence.map(e=>e.material);
  assert.equal(first.sections.skill,12853);
  assert.equal(first.sections.revision,27886);
  assert.equal(first.sections.ruleFingerprint,first.ruleFingerprint);
  assert.equal(first.sections.selected,'身份');
  assert.equal(first.sections.excluded,'团战/斗地主');
  assert.notEqual(first.sections.selectedFingerprint,first.sections.excludedFingerprint);
  assert.equal(second.sections,undefined);
  for(const change of [
    m=>delete m.sections,m=>m.sections.selected='团战/斗地主',
    m=>m.sections.selectedFingerprint=m.sections.excludedFingerprint,
  ]){
    const copy=structuredClone(group);
    change(copy.input.evidence[0].material);
    copy.input.sourceDigest=digest(copy.input.evidence);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('the identity ward and winner-only comparison preserve distinct channels and tie handling',async()=>{
  const {instruction}=await import('../../engine/skill-dsl/challenge-book.ts');
  const {wardExpires}=await import('../../engine/atomic/challenges.ts');
  const [[ward],[shield]]=emit('msgs-12848-classic').compiled;
  const [wound]=selectCandidate(plan,'--skill',page(3668).materialId).compiled;
  assert.deepEqual([wound.compare.channel,ward.compare.channel],[1,2]);
  for(const a of [ward,wound]){
    assert.equal(a.compare.settle,'processing');
    assert.equal(quota(a,0),quota(a,2));
    assert.deepEqual(a.filters,['comparable']);
  }
  assert.deepEqual(instruction(ward,'win'),[['preventFrom','target','throughNextTurn','prevent']]);
  for(const r of ['loss','tie'])assert.deepEqual(instruction(ward,r),[['discardRandom','owner','owned']]);
  for(const r of ['win','loss'])assert.deepEqual(instruction(wound,r),[['damage','winner','loser',1]]);
  assert.deepEqual(instruction(wound,'tie'),[]);
  const saved={source:3,owner:1,opened:5};
  assert(!wardExpires(saved,3,5)&&!wardExpires(saved,1,6)&&wardExpires(saved,3,6));
  assert.deepEqual(shield.record.slice(0,4),['recordChoice','discardLoss','others','any']);
  assert.deepEqual(shield.record[6][0],['shield','recipient',1]);
});

test('an attack-use history shares one slot with every range and allowance query',async()=>{
  const {committedEdit,meetsThreshold}=await import('../../engine/atomic/history.ts');
  const group=emit('msgs-13406-classic'),[slot]=group.input.hero.skills;
  assert.equal(group.input.hero.skills.length,1);
  assert.deepEqual(slot.programs.map(p=>p.kind),['library','history']);
  assert.deepEqual(group.compiled.map(p=>p.id),[134081,134082,134083,134084,400001]);
  const [normal,fire,thunder,allowance,record]=group.compiled;
  assert.deepEqual([normal,fire,thunder].map(r=>r.requireAll[1].isCard.name),['杀','火杀','雷杀']);
  for(const rule of [normal,fire,thunder]){
    assert.equal(rule.point,'@targetInRange');
    assert.equal(rule.bindTo.skill.name,slot.key);
    assert.deepEqual(rule.replace,{fix:{n:1}});
  }
  assert.equal(allowance.point,'@cardUsable');
  assert.deepEqual(allowance.replace,{add:{n:1}});
  assert.equal(record.scope,'play');
  assert.equal(record.listen,'commit');
  assert.equal(record.shape,'slash');
  assert.deepEqual(committedEdit(record,0),{advance:true,deny:true,bonus:0});
  assert.deepEqual(committedEdit(record,1),{advance:true,deny:false,bonus:1});
  assert.deepEqual(committedEdit(record,2),{advance:false,deny:false,bonus:0});
  const [close]=emit('msgs-2846-classic').compiled;
  assert.equal(close.listen,'published');
  assert.deepEqual(close.close,['atClose','hp',['draw',2]]);
  const flags=[close.key+'/1',close.key+'/2'];
  assert(meetsThreshold(close,flags,2,4));
  assert(!meetsThreshold(close,flags,3,4));
  assert(!meetsThreshold(close,[...flags,close.key],2,4));
  assert(!meetsThreshold(close,[flags[0],record.key+'/2'],2,4));
});

test('a locked injury selection requires an obtainable nonparticipant, with no decline route',async()=>{
  const {eventAt,recordPass}=await import('../../engine/skill-dsl/event-editions.ts');
  const {eligibleSeat}=await import('../../engine/atomic/records.ts');
  const group=emit('msgs-3664-classic'),[[sample],[comparison]]=group.compiled;
  assert.deepEqual(group.input.evidence.map(e=>[e.material.skillPageId,e.material.skillRevision]),
    [[3667,31298],[3668,31302]]);
  assert.deepEqual(group.input.evidence[0].material.types,['锁定技']);
  assert.deepEqual(sample,eventAt(sample.id,1));
  assert.equal(recordPass(sample.id,1),null);
  assert.equal(recordPass(sample.id,0),'放弃');
  assert.equal(comparison.compare.channel,1);
  assert.deepEqual(sample.record.slice(1,4),['actualDamage','nonParticipants','obtainable']);
  assert.deepEqual(sample.record[6].map(op=>op[0]),['sampleOwned','moveCard','revealCard','announce','useEquipment']);
  for(const alive of [true,false])for(const target of [0,1,2])
    assert.equal(eligibleSeat(sample.record[2],alive,0,1,target),alive&&target===2);
  const old=structuredClone(group);
  old.input.hero.skills[0].programs[0].data.body[0][5]=recordPass(sample.id,0);
  old.input.heroDigest=digest(old.input.hero);
  assert.throws(()=>replayCandidate(plan,bytes(old)),/canonical/);
});

test('gift programs retain phase, recipient, physical card and maximum-health boundaries',async()=>{
  const {hasSum,giftFlag,useCredit,exactGift,discardRequest}=await import('../../engine/skill-dsl/gift-book.ts');
  const [[gift],[initial]]=emit('msgs-2762-classic').compiled;
  assert.deepEqual(gift.payment,['rankSum','owned',13]);
  assert.deepEqual(gift.reward,['heal','recipient',1]);
  assert(hasSum([3,4,6],gift.payment[2]));
  assert(!hasSum([6,6],gift.payment[2]));
  assert.equal(giftFlag(gift,1),giftFlag(gift,2));
  assert.deepEqual(initial.body,[['draw','maxHp'],['handLimit','maxHp']]);
  const [tracked]=emit('msgs-3986-classic').compiled;
  assert.deepEqual(tracked.payment,['single','hand','attack']);
  assert.notEqual(giftFlag(tracked,1),giftFlag(tracked,2));
  assert.deepEqual(tracked.reward,['trackUse','printed','throughRecipientEnd',['draw','owner',1]]);
  assert.equal(useCredit(true,true,true,true,false),'reward');
  for(const v of [[true,false,false,true,false],[true,true,false,true,false],[true,true,true,false,false]])
    assert.equal(useCredit(...v),'forget');
  const [[swap],[reveal]]=emit('msgs-2797-classic').compiled;
  assert.equal(swap.phase,'play');
  assert.deepEqual(swap.before,['obtain','hiddenHandOrEquipment']);
  assert.deepEqual(swap.transfer.slice(0,3),['giveExact','owner','target']);
  assert.equal(exactGift(swap.transfer[3],3,5),3);
  assert.equal(exactGift(swap.transfer[3],3,2),2);
  assert.equal(reveal.phase,'discard');
  assert.deepEqual(reveal.before,['reveal','hand']);
  assert.deepEqual(reveal.transfer,['giveExact','target','owner',1,'owned']);
  assert(!discardRequest(reveal.versionKey,1)&&discardRequest(reveal.versionKey,2));
});

test('inspection and discard recovery cannot borrow another gift stage or broaden the watched turn',async()=>{
  const {absentNames,refillCount}=await import('../../engine/skill-dsl/gift-book.ts');
  const group=emit('msgs-17464-classic'),[[give],[recover]]=group.compiled;
  assert.deepEqual(give.payment,['absentNames','hand','attackFamily']);
  assert.equal(give.delivery,'batch');
  assert.deepEqual(give.reward,['refill','distinctNames','optional']);
  assert.deepEqual(absentNames(['火杀','无懈可击','杀'],['雷杀']),[false,true,false]);
  assert.equal(refillCount(['火杀','雷杀','无懈可击'],1),1);
  assert.deepEqual(recover.watch,['discard','turnSeat','thisTurn']);
  assert.deepEqual(recover.payment,['select','stillDiscarded',1]);
  assert.deepEqual(recover.reward,['return','turnSeat',['mayUse','samePhysical','ignoreAttackCount']]);
  for(const change of [
    a=>a[0].programs[0].data.delivery='each',
    a=>a[0].programs[0].data.reward[2]='required',
    a=>a[1].programs[0].data.watch[1]='any',
    a=>a[1].programs[0].data.reward[2][1]='sameName',
    a=>a[1].programs=a[0].programs,
  ]){
    const copy=structuredClone(group);
    change(copy.input.hero.skills);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('original injury distribution binds both visible deck cards to each independent point',async()=>{
  const {eventAt}=await import('../../engine/skill-dsl/event-editions.ts');
  const group=emit('msgs-2047-classic'),[[claim],[pair]]=group.compiled;
  assert.deepEqual(group.input.evidence.map(e=>[e.material.skillPageId,e.material.skillRevision]),
    [[2050,20141],[2051,28314]]);
  assert.equal(claim.point,'judged');
  assert.deepEqual(pair,eventAt(pair.id,1));
  assert.equal(pair.repeat,'point');
  assert.deepEqual(pair.body[0][5],[['announce'],['distribute',2,'all',2,'freeOrder']]);
  const previous=eventAt(pair.id,0);
  assert.equal(previous.repeat,undefined);
  assert.deepEqual(previous.body[0][5],[['announce'],['distribute',2,'all',2],['nextPoint']]);
  for(const change of [
    d=>delete d.repeat,d=>d.body=previous.body,d=>d.body[0][5][1].pop(),
    d=>d.body[0][5][1][2]='others',d=>d.body[0][5][1][1]=1,
  ]){
    const copy=structuredClone(group);
    change(copy.input.hero.skills[1].programs[0].data);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('a legal two-point hit permits passing first, then privately assigning the second card first',async()=>{
  const {newMatch,chooseBotAction,perspective,submit}=await import('../../engine/index.ts');
  const {installedIdentity}=await import('../../standard/unified-identity.ts');
  const key=emit('msgs-2047-classic').input.hero.versionKey;
  const mode=installedIdentity([key,...[2086,3670,3998,3664].map(n=>'msgs-'+n+'-classic')]);
  let m=newMatch(mode,21);
  for(let i=0;i<25;i++){
    const q=m.state.prompt,v=perspective(m.state,q.actor);
    m=submit(m,q.kind==='pick'&&q.title.startsWith('借兵')?v.actions[0]:chooseBotAction(v));
  }
  const actor=m.state.prompt.actor;
  const choose=index=>{m=submit(m,{type:'choose',at:m.state.revision,actor,index});};
  for(const index of [1,0]){
    assert.equal(m.state.prompt.title,'遗计');
    assert.deepEqual(m.state.drawPile.slice(-2),[84,111]);
    choose(index);
  }
  for(const cards of [[111,84],[111]]){
    const {options}=perspective(m.state,actor).prompt;
    assert.deepEqual(options.map(o=>[o.card,o.target]),cards.flatMap(c=>[0,1,2,3,4].map(t=>[c,t])));
    for(const seat of [1,2,3,4]){
      const hidden=perspective(m.state,seat).prompt;
      assert.equal(hidden.title,'选择中');
      assert.deepEqual(hidden.options,[]);
    }
    choose(options.findIndex(o=>o.card===cards.at(-1)&&o.target===actor));
  }
  assert.deepEqual(m.state.players[actor].hand.slice(-2),[84,111]);
  assert.equal(m.state.prompt.kind,'play');
});

test('targeted assistance uses the printed distance, owner exception and recipient equipment choice',async()=>{
  const {targetRadius}=await import('../../engine/atomic/transfers.ts');
  const {installedIdentity}=await import('../../standard/unified-identity.ts');
  const {newMatch,perspective,submit}=await import('../../engine/index.ts');
  const group=emit('msgs-3439-classic'),[offer]=group.compiled;
  const [{material}]=group.input.evidence;
  assert.deepEqual([material.generalRevision,material.skillPageId,material.skillRevision],[38931,3440,38859]);
  assert.equal(offer.trigger,'targeted');
  assert.equal(offer.on,'attack');
  assert.equal(offer.limit,1);
  assert(targetRadius(4,0,4,0,offer.limit));
  assert(targetRadius(4,1,0,1,offer.limit));
  assert(!targetRadius(4,1,2,2,offer.limit));
  assert.deepEqual(offer.branches[0].body.map(op=>op[0]),['announce','draw','giveOther','revealCard','useEquipment']);
  const mode=installedIdentity([offer.versionKey,...[351,355,2047,228].map(n=>'msgs-'+n+'-classic')]);
  let m=newMatch(mode,1);
  for(let seat=0;seat<5;seat++)m=submit(m,{type:'choose',actor:seat,at:seat,index:0});
  const select=(match,actor,index=0)=>submit(match,{type:'choose',actor,index,at:match.state.revision});
  // 3439@38931, questions 1 and 2. The owner can draw but cannot give
  // their own card to themselves, reveal it, or launch it as equipment.
  const direct=submit(m,{type:'play',actor:0,target:4,card:2,at:5});
  assert.equal(direct.state.prompt.title,offer.title);
  const self=select(direct,4);
  assert.deepEqual(self.state.players[4].hand,[...m.state.players[4].hand,130]);
  assert.equal(self.state.prompt.kind,'evade');
  assert(!self.state.events.slice(direct.state.events.length).some(e=>e.type==='reveal'));
  m=submit(m,{type:'end',actor:0,at:5});
  m=submit(m,{type:'discard',actor:0,card:2,at:6});
  m=submit(m,{type:'play',actor:1,target:0,card:36,at:7});
  m=select(m,4);
  assert.deepEqual(m.state.prompt.options.map(o=>o.card),[18,160,83,54,146]);
  assert.deepEqual(perspective(m.state,0).prompt.options,[]);
  m=select(m,4,1);
  const {prompt,events}=m.state;
  assert.deepEqual([prompt.actor,prompt.options[0].card],[0,160]);
  assert.deepEqual([events.at(-1).type,events.at(-1).actor,events.at(-1).card],['reveal',0,160]);
  assert.equal(select(m,0).state.players[0].equipment.offensive,160);
  assert(select(m,0,1).state.players[0].hand.includes(160));
  for(const modify of [p=>p.limit++,p=>p.branches[0].body.splice(3,1),p=>p.branches[0].body[2][1]='hand']){
    const copy=structuredClone(group);
    modify(copy.input.hero.skills[0].programs[0].data);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('the discard waiver binds its own source and distinguishes a duel reply from the attack target',async()=>{
  const {phaseSample}=await import('../phase-skip-samples.mjs');
  const {phaseWindow}=await import('../../engine/atomic/phase-offer.ts');
  const {skipPhase}=await import('../../engine/atomic/queries.ts');
  const group=emit('msgs-1932-classic'),[query]=group.compiled;
  const [{material}]=group.input.evidence;
  assert.deepEqual([material.generalRevision,material.skillPageId,material.skillRevision],[41584,3499,38755]);
  const other=selectCandidate(plan,'--skill',page(3721).materialId);
  assert.equal(other.evidence.material.ruleFingerprint,material.ruleFingerprint);
  assert.deepEqual([other.evidence.material.generalRevision,other.evidence.material.skillRevision],[34296,38756]);
  assert.notEqual(other.compiled[0].id,query.id);
  assert.notEqual(other.key,query.key);
  assert(other.groupReasons.includes('missing-programs'));
  assert.throws(()=>emit('msgs-1955-classic'),/No complete/);
  assert.throws(()=>replayCandidate(plan,bytes({...other,compiled:[query]})),/canonical/);
  for(const edition of [0,1]){
    const {states,end}=phaseSample(edition);
    for(const [n,cards] of [[29,5],[30,4],[31,3],[33,3],[35,2],[37,1]]){
      const game=states[n].state,p=game.players[2];
      assert.equal(p.hand.length,cards);
      assert.equal(p.general.name,group.input.hero.profile.name);
      assert.deepEqual(skipPhase(p,game.turn.flags,'discard'),n===37?undefined:query);
      const ask=n!==37&&(edition===1||cards>4);
      const offered=phaseWindow(end(n).match.state);
      assert.deepEqual(offered.request,ask?[query.id,4]:[]);
      if(ask)for(const index of [0,1])
        assert.deepEqual(phaseWindow(end(n,index).match.state).answer,[query.id,4,2,index]);
    }
  }
  const {states}=phaseSample(1,16);
  for(const [n,expected] of [[18,query],[19,undefined]]){
    const state=states[n].state;
    assert.deepEqual(skipPhase(state.players[2],state.turn.flags,'discard'),expected);
  }
});

test('partial installed entries match the precise registered source, format, executable and order constraints',async()=>{
  const {checkInstalledSlot}=await import('./programs.mjs');
  const {installedCatalog}=await import('../../engine/skill-dsl/catalog.ts');
  const inputs={generals:json('generals'),skills:json('skills')};
  const compiled=candidatePrograms(inputs,json('evidence'));
  for(const [pageId,kind,id] of [[3606,'library',1],[365,'library',8],[1539,'rule',31539],
    [2201,'rule',22201],[3522,'rule',23522],[4778,'intercept',600002]]){
    const record=compiled.get(page(pageId).materialId);
    const {versionKey,key,kinds,executable}=record;
    const hero=installedCatalog.heroes.find(h=>h.versionKey===versionKey);
    const current=hero.skills.find(s=>s.key===key);
    assert.deepEqual(kinds,[kind]);
    assert.deepEqual(executable.map(a=>a.id),[id]);
    checkInstalledSlot(record,current);
    for(const edit of [
      s=>s.key+='-',s=>s.reference.skillRevision++,s=>s.reference.generalPageId++,
      s=>s.programs[0].kind=kind==='rule'?'library':'rule',s=>s.programs[0].executable.id++,
      s=>s.programs.push(s.programs[0]),
    ]){
      const modified=structuredClone(current);
      edit(modified);
      assert.throws(()=>checkInstalledSlot(record,modified),/Installed/);
    }
  }
  const exact=selectCandidate(plan,'--skill',page(2040).materialId);
  const owner=installedCatalog.heroes.find(h=>h.versionKey===exact.evidence.material.versionKey);
  const source=plan.groups.find(g=>g.versionKey===owner.versionKey);
  const installed=owner.skills.map(s=>s.reference.material);
  if(JSON.stringify(source.current)!==JSON.stringify(installed)){
    assert(source.reasons.includes('installed-order-mismatch'));
    assert.throws(()=>emit(owner.versionKey),/No complete/);
  }else assert(!source.reasons.includes('installed-order-mismatch'));
});

test('ordinary attack costs and equipment demands settle only the selected physical offer',async()=>{
  const {offerCharge,offerSettlement,branchOf,attackName}=await import('../../engine/skill-dsl/offer-book.ts');
  const [[riding],[duel]]=emit('msgs-2200-classic').compiled;
  assert.equal(riding.bindTo.skill.name,'msgs-2200-classic/sk-2201');
  assert.deepEqual(riding.replace,{add:{n:-1}});
  assert.equal(duel.limit,'free');
  assert.equal(duel.target,'rangeOwned');
  for(const name of ['杀','火杀','雷杀','闪','桃','八卦阵']){
    assert.equal(offerCharge(duel,'price',{name}),['杀','火杀','雷杀'].includes(name));
    for(const higherHp of [true,false])for(const canDuel of [true,false]){
      const replyAttack=attackName(name);
      assert.equal(branchOf(duel,{replyAttack,higherHp,canDuel,noReply:false,hasDodge:false}),
        replyAttack?0:higherHp?1:canDuel?2:3);
    }
  }
  assert.deepEqual(duel.cases[2].at(-1),['virtual','决斗']);
  const [demand]=emit('msgs-2224-classic').compiled;
  assert.deepEqual([demand.when,demand.target],['otherEnd','active']);
  for(const family of ['基本','装备','锦囊','延时锦囊']){
    assert.equal(offerCharge(demand,'price',{name:'',family}),family==='基本');
    assert.equal(offerCharge(demand,'reply',{name:'',family}),family==='装备');
  }
  assert.deepEqual(offerSettlement(demand,false),['draw','source',1]);
  assert.deepEqual(offerSettlement(demand,true),['damage',1]);
});

test('the family comparison checks every paid card and never conflates reveal with discard',async()=>{
  const {distinctFamily,answerOps,inspected}=await import('../../engine/skill-dsl/offer-book.ts');
  const group=emit('msgs-3300-classic'),[[payment],[reveal]]=group.compiled;
  assert.deepEqual([payment.when,payment.limit,payment.spend,payment.target],['action','phase','handSet','other']);
  assert.deepEqual([reveal.when,reveal.limit,reveal.spend,reveal.target],['afterDamage','window','show','source']);
  assert.deepEqual(answerOps(payment,true),[['turnOver'],['draw','target','priceCount'],['announce','flip']]);
  assert.deepEqual(answerOps(reveal,true),[['heal',1],['announce','heal']]);
  for(const entry of [payment,reveal]){
    assert.equal(entry.response,'otherFamily');
    assert.deepEqual(answerOps(entry,false),[['announce','discard']]);
  }
  assert(!distinctFamily([0,2],1)&&!distinctFamily([1,3],2));
  assert(distinctFamily([0,2],3)&&!distinctFamily([3,1],3));
  const [inspect]=selectCandidate(plan,'--skill',page(3845).materialId).compiled;
  assert.equal(inspect.spend,'hp');
  assert.equal(inspect.target,'otherHand');
  assert.deepEqual(inspect.cases[0].slice(1),[['distanceOne'],['announce','slash'],['virtual','杀']]);
  assert.deepEqual(inspect.cases[1].at(-1),['discardViewed']);
  for(const viewer of [0,1,2,3,4])assert.deepEqual(inspected(3,viewer,true,[6,7]),viewer===3?[6,7]:[]);
  for(const change of [
    p=>p[0].programs[0].data.limit='free',p=>p[1].programs[0].data.target='other',
    p=>p[1].programs[0].data.spend='handSet',p=>p[0].programs[0].data.cases.reverse(),
  ]){
    const copy=structuredClone(group);
    change(copy.input.hero.skills);
    copy.input.heroDigest=digest(copy.input.hero);
    assert.throws(()=>replayCandidate(plan,bytes(copy)),/canonical/);
  }
});

test('whole-clause parameter extraction preserves direction, grant, operation and complete tails',async()=>{
  const {readExpression}=await import('./source-rules.mjs');
  const charge='你计算与其他角色的距离-2。';
  assert.deepEqual(readExpression(charge),{family:'distance',owner:'source',delta:-2});
  assert.deepEqual(readExpression('其他角色计算与你的距离+3。'),{family:'distance',owner:'target',delta:3});
  assert.deepEqual(readExpression('结束阶段，你可以摸四张牌。'),{family:'draw',at:'end',quantity:4});
  assert.deepEqual(readExpression('摸牌阶段，你可以多摸三张牌。'),{family:'draw',at:'drawBonus',quantity:3});
  assert.deepEqual(readExpression('当你受到1点伤害后，你可以获得造成此伤害的牌并摸两张牌。'),
    {family:'gain',after:'point',from:'costs',draw:2});
  assert.deepEqual(readExpression('你可以将一张红色手牌当【闪】使用或打出。'),
    {family:'convert',window:'any',from:'hand',property:'color',filter:'red',face:'闪',respond:true});
  assert.deepEqual(readExpression('当一名角色的判定牌生效前，你可以打出一张红色手牌替换之。'),
    {family:'retrial',from:'hand',color:'red',change:'exchange'});
  const recruit=face=>'当你需要使用或打出【闪】时，你可以令所有其他吴势力角色依次选择是否打出一张【'+face+
    '】，若有角色打出【闪】，视为你使用或打出一张【闪】。';
  assert.deepEqual(readExpression(recruit('闪')),{family:'recruit',face:'闪',faction:'吴'});
  for(const unknown of [charge+'然后摸牌。','若你受伤，'+charge,charge+'\n',charge.slice(0,-1),
    '你计算与一名其他角色的距离-2。','结束阶段，你可以多摸一张牌。','当你受到2点伤害后，你可以获得造成此伤害的牌。',
    '你可以将一张【杀】当【闪】、【闪】当【桃】使用或打出。',recruit('杀')])
    assert.equal(readExpression(unknown),undefined,unknown);
});

test('recognized versions and approved programs are checked independently of the source grammar',async()=>{
  const {checkExpressions,expressionCoverage,checkExpressionEvidence,expressionReceipt}=await import('./source-rules.mjs');
  const snapshot={skills:json('skills'),unlinked:json('unlinked')};
  const receipt=json('source-rules'),expressions=checkExpressions(snapshot,receipt);
  const coverage=expressionCoverage(snapshot,expressions);
  assert.equal(coverage.recognized+coverage.outsideGrammar,plan.materials.length);
  assert.equal(coverage.recognized,plan.materials.filter(m=>m.expression).length);
  assert.deepEqual(coverage.families.map(f=>f.family),['convert','distance','draw','gain','recruit','retrial','swap']);
  for(const m of plan.materials)assert.deepEqual(m.expression,expressions.get(m.ruleFingerprint));
  const historical=plan.materials.find(m=>m.expression&&m.historical);
  assert(historical.reasons.includes('historical'));
  assert.throws(()=>selectCandidate(plan,'--skill',historical.materialId),/No reviewed/);
  for(const change of [
    r=>r.rows.find(t=>t.expression.family==='convert').expression.respond=false,
    r=>r.rows.find(t=>t.expression.family==='gain').expression.after='round',
    r=>r.rows[0].versions++,r=>r.rows.pop(),r=>r.rows[0].bindings='0'.repeat(64),
  ]){
    const altered=structuredClone(receipt);
    change(altered);
    assert.throws(()=>checkExpressions(snapshot,altered),/Unreviewed/);
  }
  assert.throws(()=>checkExpressions({...snapshot,unlinked:[]},receipt),/associations/);
  const m=page(239),s=snapshot.skills.find(s=>s.id===m.materialId);
  const data=json('evidence').analyzed.find(e=>e.id===s.id);
  checkExpressionEvidence(s,data,m.expression);
  assert.throws(()=>expressionReceipt([{skill:s,clauses:['一般技','仅有标签']}]),/fingerprint/);
  const changed=structuredClone(data);
  changed.facts.atom=changed.facts.atom.filter(([name])=>name!=='card.respond');
  assert.throws(()=>checkExpressionEvidence(s,changed,m.expression),/missing clause support/);
  assert.throws(()=>checkExpressionEvidence({...s,types:['锁定技']},data,m.expression),/expression grant/);
  assert.deepEqual(page(2041).expression,page(12407).expression);
  assert.deepEqual(page(2041).expression.from,'hand');
  assert(page(2041).reasons.length&&page(12407).reasons.length);
});

test('the same compiler binds variable parameters without borrowing a hero name or another receipt',async()=>{
  const {responseForm}=await import('./response-forms.mjs');
  const {readExpression}=await import('./source-rules.mjs');
  const build=(text,id)=>responseForm('independent',[id],'msgs-999-classic','msgs-999-classic/sk-123',
    '示例',readExpression(text)).compiled[0];
  const [angle,recovery]=['出牌阶段，你可以将一张黑色牌当【乐不思蜀】使用。','你的回合外，你可以将一张♣牌当【桃】使用。']
    .map((t,i)=>build(t,199100+i));
  assert.deepEqual(angle.conditions,[{fact:'zone',allowed:['hand','storage','equipment']},{fact:'color',allowed:['black']}]);
  assert.equal(angle.value,'乐不思蜀');
  assert.deepEqual(recovery.conditions.slice(1),[{fact:'suit',allowed:['♣']},{fact:'window',allowed:['rescue']},
    {fact:'turn',allowed:['other']}]);
  assert.equal(recovery.announce,'示例');
  assert.throws(()=>build('你可以将一张红色手牌当【闪】使用或打出。',199103),/hand-only/);
  const gain=build('当你受到伤害后，你可以获得造成此伤害的牌并摸两张牌。',399100);
  assert.equal(gain.point,'injured');
  assert.deepEqual(gain.body[0][5].slice(1),[['claim','availableCosts'],['draw','owner',2,0]]);
  assert.throws(()=>build('当你受到1点伤害后，你可以获得造成此伤害的牌。',399101),/injury event/);
});
