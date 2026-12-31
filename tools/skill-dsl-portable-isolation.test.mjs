import assert from 'node:assert/strict';
import {test} from 'node:test';
import {admitSkillLibrary, instantiateSkillTable} from '../engine/skill-dsl/admission.ts';
import {newMatch, submit, encode, restore} from '../engine/match.ts';
import {legalActions} from '../engine/rules.ts';
import {has, publicSkills} from '../engine/abilities/loadout.ts';
import {snapshot} from '../engine/ruleset/core.ts';
import {heroCatalog} from '../content/hero-catalog.ts';
import {roster, trials} from '../engine/generated.ts';

const skill = 'review-isolation/ready';
const nativeSkills = [...new Set([...heroCatalog.map(row => row.general), ...roster, ...trials].flatMap(row => row.skills))];

function tableFor(runtimeName) {
  const admission = admitSkillLibrary(JSON.stringify({version:2,heroes:[{
    versionKey:'review-isolation',runtimeName,skills:[{
      key:skill,title:'Review preparation',source:{url:'https://github.com/Hubujiu/OpenSha',revision:null},
      rules:[{id:981001,point:'prepare',bindTo:{skill:{name:skill}},
        order:{layer:0,priority:0,later:false},requireAll:[{isActor:{who:'owner'}}],replace:null,
        body:{ask:{yes:{act:{effect:{draw:{who:'owner',n:1}}}},no:'skip'}}}],
    }],
  }]}));
  return instantiateSkillTable(admission,JSON.stringify({
    version:1,id:'review-isolation-table',initialHand:2,drawCount:1,
    seats:[{team:0,hp:4,versionKey:'review-isolation'},{team:1,hp:4,versionKey:'review-isolation'}],
    cards:[{name:'Review strike',aim:'other',copies:Array.from({length:24},(_,i)=>({suit:'♠',rank:1+i%13}))}],
    cardPack:{version:1,labels:[],rules:[{
      id:981002,point:'卡牌效果',bindTo:{card:{name:'Review strike'}},
      order:{layer:2,priority:0,later:false},requireAll:[],replace:null,
      body:{act:{effect:{damage:{who:'target',n:1,element:'normal'}}}},
    }]},
  }));
}

function semantic(state) {
  const {scenario,...game} = state;
  const displayName=state.players[0].general.name;
  // Journal views deliberately retain display names; only those metadata
  // fields and the General display field differ between the two scenarios.
  return JSON.parse(JSON.stringify({...game,players:state.players.map(player=>({...player,
    general:player.general ? {...player.general,name:'display-only'} : undefined,
  }))},(key,value)=>key==='general' && value===displayName?'display-only':value));
}

test('canonical display names never grant native skills to an admitted portable table',()=>{
  const baseline=tableFor('Display-only control');
  for(const name of ['曹操','关羽','诸葛亮','甄姬','张飞','陆绩','关羽·神','司马懿·神']){
    const scenario=tableFor(name);
    assert.equal(scenario.identity,undefined);
    assert.equal(scenario.training,undefined);
    let control=newMatch(baseline,17),candidate=newMatch(scenario,17),choices=0;
    for(let step=0;step<96;step++){
      for(const player of candidate.state.players){
        assert.deepEqual(player.general.skills,[]);
        assert.equal(player.general.versionKey,undefined);
        assert.deepEqual(publicSkills(player),[skill]);
        for(const native of nativeSkills)assert.equal(has(player,native),false,`${name}: inherited ${native}`);
      }
      assert.ok(snapshot(candidate.state).people.every(person=>person.skills.length===1 && person.skills[0]===skill));
      assert.deepEqual(semantic(candidate.state),semantic(control.state),`${name}: state at step ${step}`);
      const actions=legalActions(control.state);
      assert.deepEqual(legalActions(candidate.state),actions,`${name}: actions at step ${step}`);
      if(control.state.result!==null)break;
      assert.ok(actions.length,`${name}: no legal action`);
      if(candidate.state.prompt?.kind==='pick')choices++;
      control=submit(control,actions[0]);
      candidate=submit(candidate,actions[0]);
    }
    assert.ok(choices>0,`${name}: portable owner choice never executed`);
    assert.ok(candidate.state.result!==null,`${name}: comparison did not finish`);
    assert.equal(encode(restore(scenario,encode(candidate))),encode(candidate));
  }
});
