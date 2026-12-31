// Compare the staged product and the existing installation in separate
// processes. No installed module is replaced in a running game.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {heroCatalog,heroLegacyId} from '../../content/hero-catalog.ts';
import {heroCompositions} from '../../content/hero-compositions.ts';
import {importLabels} from '../../content/compiled/identity-imports.ts';
import {poolKeys} from '../../content/installed-pool.ts';
import {newMatch,submit} from '../../engine/match.ts';
import {legalActions} from '../../engine/rules.ts';
import {installedCatalog} from '../../engine/skill-dsl/catalog.ts';
import {pilotGeneral,pilotKeys} from '../../standard/hero-pilot.ts';
import {productionCatalog} from '../../content/identity-pool.ts';
import {productHeroes} from '../../standard/product-heroes.ts';
import {heroIdentity,heroScenarioById,heroVersion,installedIdentity} from '../../standard/unified-identity.ts';
import {load,serialize,archiveTable} from '../../standard/archive-session.ts';
import {instruction,message,skillCaption,skillTitle,skills} from '../../ui/labels.ts';

function archive(keys){
  const stock=installedIdentity(keys);
  const ids=new Set([stock.id,stock.id.replace('pool-3-','pool-2-'),'identity-1-8-2',
    ...heroCatalog.flatMap(h=>h.identity.counts.map(n=>heroLegacyId(h,n))),
    ...heroCompositions.map(h=>h.scenarioId)]);
  const hash=createHash('sha256');
  let moves=0;
  for(const id of ids){
    const scenario=heroScenarioById(id);
    assert.equal(scenario.id,id);
    let match=newMatch(scenario,3109);
    hash.update(serialize(match));
    while(match.state.draft){
      const actions=legalActions(match.state);
      assert(actions.length);
      match=submit(match,actions[moves%actions.length]);
      moves++;
      hash.update(serialize(match));
    }
    hash.update(JSON.stringify([match.state.players.map(p=>[p.role,p.general]),match.state.initialOrder]));
    assert.equal(serialize(load(serialize(match))),serialize(match));
  }
  return {scenarios:ids.size,moves,sha256:hash.digest('hex')};
}

function inspect({baseline,additions,checks}){
  const order=[...baseline,...additions];
  assert.deepEqual(poolKeys,order);
  const released=productHeroes.map(h=>h.versionKey);
  assert.deepEqual(released,productionCatalog.heroes.map(h=>h.versionKey));
  assert(additions.every(k=>!released.includes(k)), "Staged additions cannot enter the released pool");
  assert.deepEqual(installedCatalog.heroes.map(h=>h.versionKey),order);
  assert.deepEqual(archiveTable.start(27).state.scenario.identity.generals.map(h=>h.versionKey),order);
  const newcomers=checks.filter(c=>!c.installed);
  assert.deepEqual(newcomers.map(c=>c.versionKey),additions);
  assert.deepEqual(importLabels.map(([k,title])=>[k,title]),newcomers.flatMap(c=>
    c.compiled.map(({key},i)=>[key,c.evidence[i].material.name])));
  const slots=installedCatalog.heroes.flatMap(h=>h.skills);
  for(const {key} of slots){
    assert(skills[key]?.trim(),'Missing description '+key);
    assert(skillTitle(key)&&!skillTitle(key).includes('/sk-'),'Missing title '+key);
  }
  for(const [key,title,description] of importLabels){
    assert.equal(skillTitle(key),title);
    assert.equal(skills[key],description);
    const view={viewer:0,prompt:{kind:'pick',actor:0,title:key}};
    assert.equal(message(view,{type:'skill',actor:0,name:key}),'你发动「'+title+'」');
    assert.equal(instruction(view),title);
    assert.equal(instruction({...view,prompt:{...view.prompt,title:key+' · 八卦阵'}}),title+' · 八卦阵');
    assert.equal(skillCaption('发动'+key),'发动'+title);
  }
  const selected=[];
  for(const key of additions){
    const m=archiveTable.choose(key,2718);
    assert.equal(m.state.players.length,5);
    assert.equal(m.moves.length,5);
    assert.equal(heroVersion(m.state.players[0].general),key);
    assert.equal(m.state.draft,null);
    assert.equal(new Set(m.moves.map(a=>a.actor)).size,5);
    assert.equal(serialize(load(serialize(m))),serialize(m));
    assert(!pilotKeys.includes(key));
    assert.throws(()=>pilotGeneral(key));
    assert.throws(()=>heroIdentity(key));
    selected.push(key);
  }
  return {versions:poolKeys.length,labels:slots.length,selected,archive:archive(baseline)};
}

const result=process.argv[2]==='--archive'?archive(poolKeys):inspect(JSON.parse(readFileSync('plan.json','utf8')));
console.log(JSON.stringify(result));
