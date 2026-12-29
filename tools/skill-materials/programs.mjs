import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {verifySnapshot} from './verify.mjs';
import {auditCapabilityLinks,readCapabilityInputs} from './capabilities.mjs';
import {expressionFor,checkExpressions,expressionReceipt,checkExpressionEvidence} from './source-rules.mjs';
import {checkClarifications,clarificationReceipt} from './clarifications.mjs';
import {checkCategoryScope,checkRuleContexts} from './category.mjs';
import {checkRoster} from './roster.mjs';
import {responseForm} from './response-forms.mjs';
import {installedForm} from './installed-forms.mjs';
import {compareInstalled,installedInputs} from './installed.mjs';
import {auditAssignments,auditModes} from './versions.mjs';
import {readPack} from '../../engine/ruleset/pack.ts';
import {compileIntercepts} from '../../engine/skill-dsl/intercepts.ts';
import {compileSkillLibrary} from '../../engine/skill-dsl/library.ts';
import {compileChallenges} from '../../engine/skill-dsl/challenges.ts';
import {compileActions} from '../../engine/skill-dsl/actions.ts';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {checkPublished,fingerprint,unavailable} from './evidence.mjs';
import {plain,templates,wikiText,skillIdentity} from './parse.mjs';

// These are reviewed *whole-rule* forms. A digest match alone is insufficient:
// each permitted page, mode, owner and revision also has its own receipt.
// Never select a form by name, keywords, model answers or an installed program.
const review=JSON.parse(readFileSync(new URL('../../content/skill-materials/program-reviews.json',import.meta.url)));
const forms=new Map(review.patterns.map(r=>[r.ruleFingerprint,r.form]));
assert.equal(review.schema,1);
assert.equal(review.mode,'经典');
assert.equal(forms.size,review.patterns.length);
assert.equal(new Set(review.reviewed.map(r=>r.skill)).size,review.reviewed.length);

export const digest=value=>fingerprint(JSON.stringify(value));
const step=effect=>({act:{effect}});
const self={isActor:{who:'owner'}};
const order={priority:0,layer:0,later:false};

// Some classic fields combine several game modes. Keep the whole text
// fingerprint and the exact reviewed boundary in the candidate evidence.
export function checkSections(text,receipt){
  const match=/^【身份】([^【】]+) 【团战\/斗地主】([^【】]+)$/u.exec(text);
  assert(match&&receipt.selected==='身份'&&receipt.excluded==='团战/斗地主'&&
    fingerprint(text)===receipt.ruleFingerprint&&fingerprint(match[1])===receipt.selectedFingerprint&&
    fingerprint(match[2])===receipt.excludedFingerprint,'Unreviewed identity rule section');
}

function materialIdentity(s,versionKey){
  const sections=review.modeSections.find(r=>r.skill===s.source.pageId);
  if(sections)assert(sections.revision===s.source.revisionId&&sections.ruleFingerprint===s.ruleFingerprint&&
    sections.selected==='身份'&&sections.excluded==='团战/斗地主','Wrong source section');
  return {materialId:s.id,versionKey,skillId:'sk-'+s.source.pageId,mode:s.version,
    generalPageId:s.generalSource.pageId,generalRevision:s.generalSource.revisionId,
    skillPageId:s.source.pageId,skillRevision:s.source.revisionId,
    name:s.name,ordinal:s.ordinal,derived:s.derived,types:s.types,ruleFingerprint:s.ruleFingerprint,
    ...(sections?{sections}:{})};
}

function makeRule(form,id,key,expression){
  const base={id,bindTo:{skill:{name:key}},order,requireAll:[self]};
  if(form==='unlimitedAttack')return {id,point:'@unlimitedUse',bindTo:base.bindTo,order,
    requireAll:[self,{isCard:{name:'杀'}}],replace:{set:{n:1}},body:'skip'};
  if(expression?.family==='distance'){
    const {owner,delta}=expression;
    return {...base,point:'@distance',requireAll:owner==='source'?[self]:[{isTarget:{who:'owner'}}],
      replace:{add:{n:delta}},body:'skip'};
  }
  const windows={end:'end',trick:'使用时',equipment:'离开装备区后',emptyHand:'失去最后手牌后'};
  assert(expression?.family==='draw'&&Object.hasOwn(windows,expression.at),'Unreviewed rule form');
  const {at,quantity}=expression;
  const requireAll=at==='trick'?[self,{family:{name:'锦囊'}}]:[self];
  return {id,point:windows[at],bindTo:base.bindTo,order:{layer:0,priority:0,later:false},requireAll,
    replace:null,body:{ask:{yes:{batch:{items:[step('announce'),step({draw:{who:'owner',n:quantity}})]}},no:'skip'}}};
}

// Narrow play-phase forms use the same selection contracts as the normal
// action compiler. The old IDs are reviewed inputs, not lookups by title.
function activeRule(form,id,key,versionKey){
  const empty={from:'hand',min:0,max:0,pay:'none'};
  const noTargets={count:0,other:false,injured:false,gender:'any',pair:'any',freeTreasure:false};
  const base={id,versionKey,key,timing:'play',order:'normal',once:true,minHand:0};
  if(form==='secondGiftRecovery')return {...base,once:false,
    cards:{from:'hand',min:1,max:'all',pay:'give'},targets:{...noTargets,count:1,other:true},
    body:[['progress',[key+'·一',key+'·二'],[['heal','owner',1]]]],ai:{score:-1,need:'always',preference:0}};
  if(form==='discardForRecovery')return {...base,cards:{from:'hand',min:1,max:1,pay:'discard'},
    targets:{...noTargets,count:1,injured:true},
    body:[['heal','target',1]],ai:{score:18,need:'ally',preference:-1}};
  if(form==='equalExchange')return {...base,cards:{from:'owned',min:1,max:'all',pay:'discard'},
    targets:noTargets,body:[['draw','owner','selected']],ai:{score:18,need:'always',preference:0}};
  if(form==='pairedRecovery')return {...base,cards:{from:'hand',min:2,max:2,pay:'discard'},
    targets:{...noTargets,count:1,other:true,injured:true,gender:'男'},
    body:[['heal','owner',1],['heal','target',1]],ai:{score:18,need:'ally',preference:-1}};
  if(form==='suitChallenge')return {...base,minHand:1,cards:empty,targets:{...noTargets,count:1,other:true},
    body:[['chooseSuit','target','猜花色'],['sampleHand','owner'],['moveCard','owner','target'],
      ['revealCard','target'],['differentSuit','target',[['damage','owner','target',1,'normal']]]],
    ai:{score:18,need:'hostile',preference:1}};
}

function drawBonus(ids,bindTo,quantity){
  const [trigger,query]=ids;
  const common={bindTo,order};
  return [
    {...common,id:trigger,point:'draw',requireAll:[self],replace:null,
      body:{ask:{yes:{batch:{items:[step('announce'),step({mark:{n:trigger}})]}},no:'skip'}}},
    {...common,id:query,point:'@drawCount',requireAll:[self,{marked:{n:trigger}}],
      replace:{add:{n:quantity}},body:'skip'},
  ];
}

function generate(form,r,{versionKey,identity,ruleIds,installedFormat}){
  const {name:title,generalName:runtimeName,source}=r;
  const expression=expressionFor(r.ruleFingerprint);
  assert(['legacy','versioned'].includes(identity),'Missing candidate identity convention');
  const key=identity==='legacy'?title:versionKey+'/sk-'+source.pageId;
  if(installedFormat){
    assert(identity==='versioned'&&expression?.family==='distance'&&expression.owner==='source'&&
      expression.delta<0&&ruleIds?.length===1&&
      productionCatalog.heroes.some(h=>h.versionKey===versionKey&&h.skills.some(p=>p.key===key)),
      'A reviewed distance format requires its existing qualified slot');
    const [id]=ruleIds;
    if(installedFormat==='rule'){
      const rule=makeRule(form,id,key,expression);
      const data={versionKey,key,title,rule};
      const compiled=readPack(JSON.stringify({version:1,rules:[rule],labels:[]})).rules;
      return {key,program:{kind:installedFormat,data},compiled};
    }
    assert.equal(installedFormat,'intercept');
    const data={id,versionKey,key,title,scope:'pool',timing:'distance',locked:true,
      body:[['distanceCredit',-expression.delta],['announce','opening','ride']]};
    return {key,program:{kind:installedFormat,data},compiled:compileIntercepts([data])};
  }
  const reviewed=installedForm(form,ruleIds,versionKey,key,title,source,runtimeName);
  if(reviewed){
    assert(identity==='versioned'&&productionCatalog.heroes.some(h=>h.versionKey===versionKey&&
      h.skills.some(p=>p.key===key)),'Existing profile required by this reviewed program');
    return reviewed;
  }
  const response=responseForm(form,ruleIds,versionKey,key,identity==='versioned'?title:undefined,expression);
  if(response)return response;
  const action=activeRule(form,ruleIds?.[0],key,versionKey);
  if(action)return {key,program:{kind:'action',data:action},compiled:compileActions([action])};
  if(form==='compareOwnSafety'||form==='compareWinnerDamage'){
    const selfOnly=form==='compareOwnSafety';
    const data={id:ruleIds[0],versionKey,key,title,timing:'play',frequency:'play',
      filters:['comparable'],prices:[['free']],prompt:'选择拼点角色',priority:1,
      compare:{channel:selfOnly?2:1,settle:'processing',title:'选择拼点手牌',rankPriority:false},
      announce:selfOnly?'compare':'challenge',
      body:selfOnly?[['win',[['preventFrom','target','throughNextTurn','prevent']]],
        ['notWin',[['discardRandom','owner','owned']]]]:[['different',[['damage','winner','loser',1]]]]};
    return {key,program:{kind:'challenge',data},compiled:compileChallenges([data])};
  }
  if(form==='compareHigher'){
    const data={id:ruleIds[0],versionKey,key,title,timing:'play',frequency:'play',
      filters:['comparable','higherHp'],prices:[['free']],prompt:'',priority:null,
      compare:{channel:0,settle:'payment',title:'拼点',rankPriority:true},announce:['win','not-win'],
      body:[['win',[['chooseInRange','target','指定受伤者',[['damage','target','chosen',1]]]]],
        ['notWin',[['damage','target','owner',1]]]]};
    return {key,program:{kind:'challenge',data},compiled:compileChallenges([data])};
  }
  if(form==='damagePrice'||form==='damagePerTarget'){
    // The two reviewed editions share a post-payment range check, but
    // their quotas are deliberately independent, even for the same caption.
    const perTarget=form==='damagePerTarget';
    const data={id:ruleIds?.[0]??500000+source.pageId,versionKey,key,title,
      timing:'play',frequency:perTarget?'target':'play',filters:['afterCostRange'],
      prices:[['hp',1,'hp',-1],['discardSlot','weapon','weapon',2]],
      prompt:'',priority:null,compare:null,announce:'price',body:[['paid',[['damage','owner','target',1]]]]};
    return {key,program:{kind:'challenge',data},compiled:compileChallenges([data])};
  }
  if(form==='healthPrice'){
    const data={id:200001,versionKey,key,timing:'play',order:'early',once:false,minHand:0,
      cards:{from:'hand',min:0,max:0,pay:'none'},
      targets:{count:0,other:false,injured:false,gender:'any',pair:'any',freeTreasure:false},
      body:[['loseHp','owner',1],['draw','owner',2]],ai:{score:8,need:'surplusHp',preference:0}};
    return {key,program:{kind:'action',data},compiled:compileActions([data])};
  }
  // The classic slot is zero. Other modes need their own explicit review
  // and ID assignment. No ordinal is derived from a list's iteration order.
  const id=ruleIds?.[0]??(form==='unlimitedAttack'?9:1000000000+64*source.pageId);
  const byOwner={general:{name:runtimeName}};
  const bonus=expression?.family==='draw'&&expression.at==='drawBonus';
  const rules=bonus?drawBonus(ruleIds,byOwner,expression.quantity):[makeRule(form,id,key,expression)];
  if(!bonus&&identity==='legacy'&&['draw','distance'].includes(expression?.family))rules[0].bindTo=byOwner;
  const data={versionKey,runtimeName,skills:[{key,title,source:{url:source.revisionUrl,revision:source.revisionId},rules}]};
  return {key,program:{kind:'library',data},compiled:compileSkillLibrary(JSON.stringify({version:2,heroes:[data]}))};
}

function verifySource(pin,s,g,result){
  assert(g&&g.inclusion==='included'&&g.modes.includes('身份')&&g.name===pin.name&&
    g.source.revisionId===pin.revision&&g.source.pageId===pin.owner&&
    pin.versionKey==='msgs-'+pin.owner+'-classic','Wrong candidate owner, mode or revision');
  assert.deepEqual(g.factions,[pin.faction],'Ambiguous identity faction');
  assert(Number.isSafeInteger(pin.hp)&&pin.hp>0&&['男','女'].includes(pin.gender),'Missing printed persona');
  assert(s&&s.generalId===g.id&&s.generalName===g.name&&!s.historical&&!s.derived&&!s.ownerType&&
    s.version===review.mode&&s.source.pageId===pin.skill&&s.source.revisionId===pin.skillRevision&&
    s.id===skillIdentity(pin.skill,pin.owner,review.mode)&&s.admission==='material-only'&&!unavailable(s),
    'Missing or wrong candidate material');
  assert.deepEqual(s.generalSource,g.source,'Stale owner source');
  const evidence={profileSha256:pin.profileSha256,skillSha256:pin.skillSha256,material:materialIdentity(s,pin.versionKey)};
  assert.equal(digest([evidence]),pin.sourceDigest,'Unreviewed candidate revision or rule text');
  assert(result&&!result.flags.length&&result.facts.atom.length,'Missing or unresolved candidate analysis');
  const expression=expressionFor(s.ruleFingerprint);
  if(expression)checkExpressionEvidence(s,result,expression);
  else checkPublished(result,s);
  return evidence;
}

export function candidatePrograms({generals,skills},report){
  const records=new Map(),ids=new Set(),used=new Set();
  for(const pin of review.reviewed){
    const owner=generals.find(g=>g.source.pageId===pin.owner);
    const sources=skills.filter(s=>s.source.pageId===pin.skill&&s.version===review.mode&&!s.historical);
    assert.equal(sources.length,1,'Expected a single current source for '+pin.skill);
    const s=sources[0];
    const evidence=verifySource(pin,s,owner,report.analyzed.find(a=>a.id===s.id));
    const form=forms.get(s.ruleFingerprint);
    assert(form,'No exact program review');
    assert.equal(!!evidence.material.sections,form==='compareOwnSafety','Missing or unrelated mode selection');
    const {key,program,compiled}=generate(form,s,pin);
    const {name,hp,gender,faction,identity}=pin;
    assert.equal(digest({name,hp,gender,faction,identity,key,program}),pin.programDigest,'Program changed after review');
    const chain=Array.isArray(program)?program:[program];
    const kinds=chain.flatMap(p=>p.kind==='library'?p.data.skills[0].rules.map(()=>'library'):[p.kind]);
    const ordered=chain.length===2&&chain[0].kind==='library'&&chain[1].kind==='history';
    assert(chain.length===1||chain.length>1&&chain.every(p=>p.kind==='query')||ordered,'Mixed program chain');
    const executable=chain.length===1&&chain[0].kind==='library'?compiled.pack.rules:compiled;
    assert.equal(kinds.length,executable.length,'Missing executable from the reviewed slot');
    if(pin.ruleIds)assert.deepEqual(executable.map(r=>r.id),pin.ruleIds,'Wrong external rule IDs');
    for(const r of executable){
      assert(!ids.has(r.id),'Candidate rule ID collision');
      ids.add(r.id);
    }
    used.add(form);
    const record={source:s,versionKey:pin.versionKey,hp,gender,faction,identity,
      evidence,key,chain,kinds,executable,compiled};
    const installed=productionCatalog.heroes.find(h=>h.versionKey===pin.versionKey);
    if(installed){
      const slots=installed.skills.filter(slot=>slot.reference.skillPageId===s.source.pageId);
      assert.equal(slots.length,1,'No unique installed slot for a reviewed source');
      checkInstalledSlot(record,slots[0]);
    }
    records.set(s.id,record);
  }
  assert.equal(used.size,forms.size,'Unused review form');
  assert.equal(review.modeSections.length,[...records.values()].filter(r=>r.evidence.material.sections).length,
    'Unbound or duplicated section review');
  return records;
}

function scopeLimitations(skills){
  const result=new Map();
  for(const {material,revision,ruleFingerprint,reason} of review.limitations){
    const s=skills.find(r=>r.id===material);
    assert(s&&s.source.revisionId===revision&&s.ruleFingerprint===ruleFingerprint,'Revisit narrowed rule scope');
    result.set(material,reason);
  }
  return result;
}

// The catalog normalizes versionKey even on legacy rows. New profiles keep
// their explicit key before and after installation. A published revision
// is additional evidence and cannot be elided, coerced or inherited.
export function checkInstalledProfile(profile,versionKey,revision,installed){
  if(Object.hasOwn(profile,'versionKey'))assert.equal(profile.versionKey,versionKey,'Wrong candidate version');
  const expected={...profile,versionKey};
  if(Object.hasOwn(installed,'revision'))expected.revision=revision;
  assert.deepEqual(installed,expected,'Installed identity does not match the reviewed source');
}

// A partial export cannot be installed, but it must still reproduce the
// individual registered slot. The group check below additionally requires
// every position to agree with the original material order.
export function checkInstalledSlot({key,kinds,executable,evidence},prior){
  assert(prior,'Missing installed slot');
  const {materialId,mode,generalPageId,generalRevision,skillPageId,skillRevision,types,ruleFingerprint}=evidence.material;
  assert.deepEqual(prior.reference,{material:materialId,mode,generalPageId,generalRevision,
    skillPageId,skillRevision,types,ruleFingerprint},'Installed reference differs from the reviewed rule');
  assert.equal(prior.key,key,'Installed skill order mismatch');
  assert.deepEqual(executable,prior.programs.map(p=>p.executable),'Installed program differs from the reviewed rule');
  assert.deepEqual(kinds,prior.programs.map(p=>p.kind),'Installed program kind mismatch');
}

// Only whole sets reach this step. An exact installed match is additional
// evidence, never a source from which the program could be copied.
function groupCandidate(versionKey,owner,programs){
  const first=programs[0];
  const installed=productionCatalog.heroes.find(h=>h.versionKey===versionKey);
  const {hp,gender,faction,identity}=first;
  const profile={skills:programs.map(r=>r.key),name:owner.name,hp,gender,faction,...identity==='legacy'?{}:{versionKey}};
  const evidence=[],skills=[];
  for(const item of programs){
    assert(item.versionKey===versionKey&&item.hp===hp&&item.gender===gender&&item.faction===faction&&
      item.identity===identity&&item.source.generalId===owner.id,'Cross-version program group');
    const source={url:owner.source.revisionUrl,revision:owner.source.revisionId,scope:'general-page'};
    skills.push({key:item.key,source,programs:item.chain});
    evidence.push(item.evidence);
  }
  const hero={versionKey,profile,skills};
  if(installed){
    checkInstalledProfile(profile,versionKey,owner.source.revisionId,installed.profile);
    assert.equal(programs.length,installed.skills.length,'Incomplete installed skill set');
    programs.forEach((item,i)=>checkInstalledSlot(item,installed.skills[i]));
  }
  const input={schema:1,admission:'material-only',mode:review.mode,evidence,hero,
    sourceDigest:digest(evidence),heroDigest:digest(hero)};
  return {input,compiled:programs.length===1?first.compiled:programs.map(r=>r.compiled)};
}

// Optional offline reinspection of the original acquisition. A missing
// checkpoint is an error. No page content or model output is persisted.
export function checkRawReviews({generalPages,skillPages}){
  for(const pin of review.reviewed){
    const general=generalPages.find(p=>p.pageid===pin.owner),skill=skillPages.find(p=>p.pageid===pin.skill);
    assert(general?.revisions?.[0]?.revid===pin.revision&&skill?.revisions?.[0]?.revid===pin.skillRevision,
      'Missing original review revision');
    assert.equal(fingerprint(wikiText(general)),pin.profileSha256,'Changed owner source');
    assert.equal(fingerprint(wikiText(skill)),pin.skillSha256,'Changed skill source');
    const sections=review.modeSections.find(r=>r.skill===pin.skill);
    if(sections){
      const fields=templates(wikiText(skill)).filter(t=>t.name==='技能/武将'&&!t.args['历史版本']);
      assert.equal(fields.length,1);
      checkSections(plain(fields[0].args['经典技能描述']),sections);
    }
    const args=templates(wikiText(general)).filter(t=>t.name==='武将').map(t=>t.args);
    assert.equal(args.length,1);
    const [a]=args;
    assert.equal(plain(a['武将名']),pin.name);
    assert.equal(plain(a['性别']),pin.gender);
    assert.equal(plain(a['势力']),pin.faction);
    assert.equal(plain(a['经典体力']),String(pin.hp));
    assert(a['出现模式'].split(/[,，]/).includes('身份'));
  }
  return review.reviewed.length;
}

const directory=fileURLToPath(new URL('../../content/skill-materials/',import.meta.url));
const json=name=>JSON.parse(readFileSync(resolve(directory,name+'.json'),'utf8'));

function materialRows(snapshot,evidence,programs,mechanisms){
  const {skills,generals,unlinked}=snapshot;
  const limitations=scopeLimitations(skills);
  for(const row of compareInstalled(installedInputs(snapshot)).rows){
    if(row.status!=='bounded'&&!limitations.has(row.reference.material))
      limitations.set(row.reference.material,'installed-scope-'+row.status);
  }
  const results=new Map(evidence.analyzed.map(r=>[r.id,r]));
  const gaps=new Set(mechanisms.filter(r=>r.status==='gap').map(r=>r.tag));
  const owners=new Map(generals.map(g=>[g.id,g]));
  return [...skills,...unlinked].map(s=>{
    const owner=owners.get(s.generalId),analysis=results.get(s.id);
    const reasons=[];
    if(s.ownerType)reasons.push(s.ownerType+'-owner');
    if(owner&&owner.inclusion!=='included')reasons.push(owner.inclusion);
    if(s.historical)reasons.push('historical');
    if(s.derived)reasons.push('derived');
    if(s.version!==review.mode||owner&&!owner.modes.includes('身份'))reasons.push('unreviewed-mode');
    if(unavailable(s))reasons.push('source-unavailable');
    if(!analysis)reasons.push('missing-analysis');
    else{
      if(analysis.flags.length)reasons.push('flagged-analysis');
      if(!analysis.facts.atom.length)reasons.push('no-mechanism');
      if(analysis.facts.atom.some(([tag])=>gaps.has(tag)))reasons.push('mechanism-gap');
    }
    if(limitations.has(s.id))reasons.push(limitations.get(s.id));
    if(!programs.has(s.id))reasons.push('no-exact-review');
    else assert(!reasons.length,'Ineligible reviewed material '+s.id);
    const expression=expressionFor(s.ruleFingerprint);
    return {materialId:s.id,mode:s.version,historical:s.historical??null,...expression?{expression}:{},
      generalPageId:s.generalSource?.pageId??null,generalRevision:s.generalSource?.revisionId??null,
      skillId:'sk-'+s.source.pageId,skillPageId:s.source.pageId,skillRevision:s.source.revisionId,
      ruleFingerprint:s.ruleFingerprint,reasons};
  });
}

// Use both the preserved assignment table and the independently parsed live
// material. A single reviewed slot cannot justify a partial general.
function groupPlans(snapshot,details,versions,programs){
  const owners=new Map(snapshot.generals.map(g=>[g.source.pageId,g]));
  const sources=new Map(snapshot.skills.map(s=>[s.id,s]));
  const byKey=new Map(versions.map(([key,,,slots])=>[key,slots]));
  const heroes=[],groups=[];
  for(const r of details.rows){
    const owner=owners.get(Number(r.key.split('-')[1]));
    const group={versionKey:r.key,mode:r.mode,generalPageId:owner.source.pageId,generalRevision:r.revision};
    if(r.inclusion==='excluded'){
      groups.push({...group,excludedPages:r.excludedPages,reasons:['excluded']});
      continue;
    }
    const slots=byKey.get(r.key);
    const current=r.current.map(id=>sources.get(id)).sort((a,b)=>Number(a.ordinal)-Number(b.ordinal));
    const reasons=[];
    if(r.inclusion!=='included')reasons.push(r.inclusion);
    if(r.mode!==review.mode||!owner.modes.includes('身份'))reasons.push('unreviewed-mode');
    if(!current.length)reasons.push('no-current-skills');
    if(r.pending.length)reasons.push('pending-pages');
    if(current.length!==slots.length||current.some((s,i)=>
      s.ordinal!==String(i+1)||s.source.pageId!==slots[i][0]||s.name!==slots[i][1]||slots[i][2]!=='技能'||
      s.generalId!==owner.id||s.version!==r.mode||s.derived||s.historical||s.ownerType))
      reasons.push('assignment-mismatch');
    const installed=productionCatalog.heroes.find(h=>h.versionKey===r.key);
    // The installed initial-order check cannot stand in for the full
    // assignment check above, which also retains derived skill materials.
    const initial=current.filter(s=>!s.derived);
    if(installed&&(installed.skills.length!==initial.length||
      installed.skills.some((slot,i)=>slot.reference.skillPageId!==initial[i].source.pageId))){
      // Only the observed legacy ordering is quarantined. Any other drift
      // is a validation failure even if the profile is only partially known.
      assert.deepEqual([r.key,r.revision,current.map(s=>s.source.pageId),installed.skills.map(s=>s.reference.skillPageId)],
        ['msgs-2027-classic',30726,[2040,2041],[2041,2040]],'Unexpected installed skill order');
      reasons.push('installed-order-mismatch');
    }
    const missing=current.filter(s=>!programs.has(s.id)).map(s=>s.id);
    if(missing.length)reasons.push('missing-programs');
    groups.push({...group,current:current.map(s=>s.id),historical:r.historical,missing,reasons});
    if(!reasons.length)heroes.push(groupCandidate(r.key,owner,current.map(s=>programs.get(s.id))));
  }
  for(const r of details.extraModes){
    groups.push({versionKey:null,mode:r.mode,generalPageId:r.owner,generalRevision:owners.get(r.owner).source.revisionId,
      current:r.current,historical:r.historical,reasons:['outside-preserved-roster']});
  }
  return {groups,heroes};
}

const trustedPlans=new WeakSet();
function lock(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.freeze(value);
    for(const child of Object.values(value))lock(child);
  }
  return value;
}

export async function candidatePlan(){
  const {status}=await verifySnapshot(directory);
  const inputs=readCapabilityInputs();
  const {mechanisms}=auditCapabilityLinks(inputs);
  const snapshot={generals:json('generals'),skills:json('skills'),unlinked:json('unlinked'),manifest:json('manifest')};
  const scope=json('source-scope'),versions=json('legacy-versions'),exclusions=json('legacy-exclusions');
  checkRoster(snapshot.generals,scope);
  checkCategoryScope(snapshot.manifest.inventories,scope);
  checkRuleContexts(snapshot.skills,scope);
  checkClarifications(snapshot.generals,review.reviewed);
  checkExpressions(snapshot);
  const assignments=auditAssignments(snapshot,versions,scope);
  const modes=auditModes(snapshot,versions,exclusions,scope,assignments);
  const programs=candidatePrograms(snapshot,inputs.evidence);
  const materials=materialRows(snapshot,inputs.evidence,programs,mechanisms);
  const {groups,heroes}=groupPlans(snapshot,modes.details,versions,programs);
  const skills=[...programs.values()].map(({versionKey,evidence,key,chain,compiled})=>{
    const group=groups.find(g=>g.versionKey===versionKey);
    assert(group?.current?.includes(evidence.material.materialId),'Skill outside preserved roster');
    const selected=chain.length===1?{program:chain[0]}:{programs:chain};
    return {admission:'material-only',evidence,key,...selected,compiled,groupReasons:group.reasons};
  });
  const counts={materials:materials.length,modes:modes.total,extraModes:modes.extraModes,
    patterns:forms.size,compiledSkills:skills.length,completeGroups:heroes.length};
  const plan={schema:1,admission:'material-only',acquisition:status,counts,materials,groups,skills,heroes};
  // No shared mutable references to rule templates escape the builder.
  const canonical=lock(structuredClone({...plan,planDigest:digest(plan)}));
  trustedPlans.add(canonical);
  return canonical;
}

export function selectCandidate(plan,option,key){
  assert(trustedPlans.has(plan),'Only an independently regenerated plan can select candidates');
  if(option==='--plan')return plan;
  if(option==='--check'){
    const {admission,acquisition,counts,planDigest}=plan;
    return {admission,acquisition,counts,planDigest,versions:plan.heroes.map(h=>h.input.hero.versionKey)};
  }
  if(option==='--skill'){
    const skill=plan.skills.find(s=>s.evidence.material.materialId===key);
    assert(skill,'No reviewed program for this exact material');
    return skill;
  }
  assert.equal(option,'--emit');
  const group=plan.heroes.find(h=>h.input.hero.versionKey===key);
  assert(group,'No complete reviewed program group for this exact version');
  return group;
}

// Rebuild from the current repository before accepting a serialized plan,
// single skill or whole group. A digest computed by its author is not trust.
export function replayCandidate(plan,bytes){
  const record=JSON.parse(bytes);
  const [option,key]=record.input?['--emit',record.input.hero.versionKey]:
    record.evidence?['--skill',record.evidence.material.materialId]:['--plan'];
  const expected=selectCandidate(plan,option,key);
  assert(bytes===JSON.stringify(expected)+'\n','Candidate does not match the regenerated canonical file');
  return {admission:plan.admission,verified:option,sha256:digest(expected)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  const [option='--check',value]=args;
  if(['--check','--plan'].includes(option)?args.length>1:
      !['--emit','--skill','--replay','--checkpoint'].includes(option)||args.length!==2||!value)
    throw Error('Usage: node programs.mjs [--check|--plan|--emit versionKey|--skill materialId|--replay file|--checkpoint directory]');
  const plan=await candidatePlan();
  let result;
  if(option==='--checkpoint'){
    const {cachedMaterials}=await import('./analyze.mjs');
    const {collection:source,inputs}=await cachedMaterials(value);
    const expressions=expressionReceipt(inputs);
    assert.deepEqual(expressions,json('source-rules'),'Changed source expressions');
    const questions=clarificationReceipt(source.generalPages);
    assert.deepEqual(questions,json('clarifications'),'Changed original questions or profile data');
    result={...selectCandidate(plan,'--check'),verifiedSources:checkRawReviews(source),
      verifiedQuestionPages:questions.rows.length,verifiedExpressions:expressions.rows.length};
  }else if(option==='--replay')result=replayCandidate(plan,readFileSync(value,'utf8'));
  else result=selectCandidate(plan,option,value);
  console.log(JSON.stringify(result));
}
