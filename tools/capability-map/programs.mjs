import assert from 'node:assert/strict';
import {basePack} from '../../engine/generated.ts';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {generalBindings} from '../../content/general-bindings.ts';
import * as installed from '../../engine/skill-dsl/installed.ts';
import {copySubscriptions} from '../../engine/ruleset/copy.ts';
import {laboratory} from '../../standard/lab.ts';
import {exact,index} from './shared.mjs';

const lab=(...names)=>JSON.parse(laboratory(['伊籍','曹操',...names]).rulePack).rules;

// Check all six pack layouts against the parser's evidence, including
// subscriptions that are copied (with rebased marks) or guarded in play.
export function laboratoryRules(inv,byRule){
  const original=lab(),byId=index(original,r=>r.id,'training rule');
  exact(byId.keys(),[...basePack.rules,...inv.labRules].map(r=>r.id),'Training pack');
  // The lab retains the original owner plus explicit mask and loan copies.
  // Product identities subscribe to the live skill directly. Confirm that
  // the reviewed owner selectors are the only difference in these rules.
  const owners=new Map(generalBindings);
  for(const rule of basePack.rules){
    const name=owners.get(rule.bindTo.skill?.name);
    const expected=name?{...rule,bindTo:{general:{name}}}:rule;
    assert.deepEqual(byId.get(rule.id),expected,'Training subscription '+rule.id);
  }
  for(const {id,title,source,...expected} of inv.labRules){
    const actual=byId.get(id);
    assert.equal(byRule.get(id).key,title,'Training skill '+id);
    for(const [k,v] of Object.entries(expected))assert.deepEqual(actual[k],v,'Training '+id+' '+k);
  }
  const shared=original.filter(r=>r.bindTo.general&&r.id!==104);
  const transferable=Object.fromEntries(shared.map(r=>[r.id,byRule.get(r.id).key]));
  const guarded=original.map(r=>!r.bindTo.general?r:{...r,requireAll:[...r.requireAll,
    {hasSkill:{who:'owner',name:byRule.get(r.id).key}}]});
  const clones=[];
  function copies(name,offset,domain){
    const keys=inv.acquisitions.domains.find(d=>d.kind===domain).keys;
    const rows=copySubscriptions(original,offset,{general:{name}},transferable);
    for(const row of rows){
      const originalId=row.id-offset,key=transferable[originalId];
      assert(keys.includes(key),'No '+domain+' source for '+key);
      clones.push({id:row.id,originalId,key,owner:name,domain,point:row.point,requireAll:row.requireAll});
    }
    return rows;
  }
  const mask=copies('左慈',200,'mask'),loan=copies('张辽·神',400,'loan');
  for(const masked of [false,true])for(const restriction of ['','司马懿·神','张辽·神']){
    const names=[masked?'左慈':'',restriction].filter(Boolean);
    const actual=lab(...names);
    index(actual,r=>r.id,'laboratory subscription');
    assert.deepEqual(actual,[...restriction?guarded:original,...masked?mask:[],...restriction==='张辽·神'?loan:[]],
      'Different laboratory pack '+names);
  }
  return {original,clones,restricted:guarded.filter(r=>r.bindTo.general).map(r=>r.id)};
}

// Join the independent source scan to *actual* installed data. Rule IDs
// alone are insufficient: three programs bind a second, granted skill.
export function programMap(inv,skills){
  const bindings=skills.flatMap(s=>s.executableRules.map(r=>({key:s.key,...r})));
  const byRule=index(bindings.filter(r=>!r.requiresSpent),r=>r.id,'original program');
  const secondary=index(bindings.filter(r=>r.requiresSpent),r=>r.id,'granted program');
  const workshop=laboratoryRules(inv,byRule);
  const compiled=Object.entries(installed).flatMap(([family,rows])=>rows.map(rule=>({family,rule})));
  const custom=heroCatalog.flatMap(h=>h.identity.rulePack?
    JSON.parse(h.identity.rulePack).rules.map(rule=>({family:'catalog',rule,version:h.versionKey})):[]);
  const labIds=new Set(inv.labRules.map(r=>r.id));
  const programs=[...basePack.rules.map(rule=>({family:'base',rule})),
    ...workshop.original.filter(r=>labIds.has(r.id)).map(rule=>({family:'lab',rule})),...custom,...compiled];
  index(programs,r=>r.rule.id,'installed program');
  const cardPrograms=programs.filter(({rule})=>rule.bindTo?.card||rule.versionKey==='equipment');
  exact(cardPrograms.map(x=>x.rule.id),[5,200008],'Card programs');
  const event=cardPrograms.find(p=>p.rule.id===5).rule;
  assert.deepEqual(event.bindTo,{card:{name:'无中生有'}});
  assert.deepEqual(event.body,{act:{effect:{draw:{who:'owner',n:2}}}});
  const action=cardPrograms.find(p=>p.rule.id===200008).rule;
  assert.equal(action.key,'木牛流马');
  assert.equal(action.cards.pay,'store');
  const skillPrograms=programs.filter(r=>!cardPrograms.includes(r));
  exact(skillPrograms.map(x=>x.rule.id),byRule.keys(),'Active programs');
  exact(compiled.filter(x=>x.rule.grant?.key).map(x=>x.rule.id),secondary.keys(),'Granted programs');
  const rules=skillPrograms.map(({family,rule,version})=>{
    const id=rule.id,binding=byRule.get(id),grant=secondary.get(id);
    if(rule.key)assert.equal(rule.key,binding.key,'Program owner '+id);
    if(family==='base'||family==='catalog')
      assert.deepEqual(rule.bindTo,{skill:{name:binding.key}},'Subscription owner '+id);
    if(rule.point)assert.equal(rule.point,binding.point,'Program window '+id);
    if(version)assert(binding.key.startsWith(version+'/'),'Foreign catalog rule '+id);
    if(grant){
      assert.equal(rule.grant.key,grant.key,'Wrong granted skill '+id);
      assert.equal(grant.requiresSpent,binding.key,'Wrong grant source '+id);
    }
    return {id,family,skillKeys:grant?[binding.key,grant.key]:[binding.key],rule};
  });
  const cards=[
    {id:event.id,name:event.bindTo.card.name,point:event.point,operations:['draw'],rule:event},
    {id:action.id,name:action.key,point:action.timing,operations:['store'],rule:action},
  ];
  return {rules,cards,clones:workshop.clones,restricted:workshop.restricted};
}
