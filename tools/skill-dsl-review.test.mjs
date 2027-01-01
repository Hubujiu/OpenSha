import assert from "node:assert/strict";
import {test} from "node:test";
import {plainData} from "../engine/skill-dsl/data.ts";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {compileSkillLibrary} from "../engine/skill-dsl/library.ts";
import {admitSkillLibrary,instantiateSkillTable,admittedGeneral} from "../engine/skill-dsl/admission.ts";
import {newMatch,submit,encode,restore,restoreAsync} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {identity} from "../standard/identity.ts";
import {contest} from "../standard/contest.ts";
import {laboratory} from "../standard/lab.ts";
import {installedIdentity} from "../standard/unified-identity.ts";
import {heroSkillBindings} from "../content/hero-skill-bindings.ts";
import {compulsory} from "../engine/generated.ts";
import {has,publicSkills} from "../engine/abilities/loadout.ts";
import {enabled,ruleSeat} from "../engine/ruleset/core.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {definePack,loadGeneralPack,loadPack,saveIdentity} from "../engine/ruleset/pack.ts";

function hero(versionKey,runtimeName,id,binding="skill"){
  const key=versionKey+"/ready";
  return {versionKey,runtimeName,skills:[{
    key,title:versionKey+" ready",source:{url:"https://github.com/Hubujiu/OpenSha",revision:null},
    rules:[{id,point:"prepare",bindTo:binding==="skill"?{skill:{name:key}}:{general:{name:binding}},
      order:{layer:0,priority:0,later:false},requireAll:[{isActor:{who:"owner"}}],replace:null,
      body:{ask:{yes:{act:{effect:{draw:{who:"owner",n:1}}}},no:"skip"}}}],
  }]};
}

test("portable admission cannot admit a version-only general binding that the table drops",()=>{
  const source=JSON.stringify({version:2,heroes:[hero("review-a","Alice",920001,"review-a")]});
  assert.equal(compileSkillLibrary(source).heroes.length,1);
  assert.throws(()=>admitSkillLibrary(source));
});

test("portable admission prevents display-name aliases from becoming ownership aliases",()=>{
  const source=JSON.stringify({version:2,heroes:[
    hero("review-a","Shared display",920001,"Shared display"),
    hero("review-b","Shared display",920002,"Shared display"),
  ]});
  assert.equal(compileSkillLibrary(source).heroes.length,2);
  assert.throws(()=>admitSkillLibrary(source));
});

test("skill ownership survives shared display names, real owner choice and cold restoration",()=>{
  const admission=admitSkillLibrary(JSON.stringify({version:2,heroes:[
    hero("review-a","Shared display",920001),hero("review-b","Shared display",920002),
  ]}));
  const table={version:1,id:"review-owner-table",initialHand:1,drawCount:1,
    seats:[{versionKey:"review-a",team:0,hp:4},{versionKey:"review-b",team:1,hp:4}],
    cards:[{name:"Practice",aim:"self",copies:Array.from({length:12},(_,i)=>({suit:"♠",rank:i+1}))}],
    cardPack:{version:1,labels:[],rules:[{
      id:920010,point:"卡牌效果",bindTo:{card:{name:"Practice"}},order:{layer:2,priority:0,later:false},
      requireAll:[],replace:null,body:{act:{effect:{draw:{who:"owner",n:1}}}},
    }]}};
  const scenario=instantiateSkillTable(admission,JSON.stringify(table));
  const opening=newMatch(scenario,12);
  assert.equal(opening.state.prompt.kind,"pick");
  assert.equal(opening.state.prompt.title,"review-a ready");
  const before=opening.state.players[0].hand.length;
  const accepted=submit(opening,legalActions(opening.state)[0]);
  assert.equal(accepted.state.prompt.kind,"play");
  assert.equal(accepted.state.players[0].hand.length,before+2);
  assert.equal(encode(restore(scenario,encode(accepted))),encode(accepted));
  const next=submit(accepted,legalActions(accepted.state).find(action=>action.type==="end"));
  assert.equal(next.state.prompt.kind,"pick");
  assert.equal(next.state.prompt.actor,1);
  assert.equal(next.state.prompt.title,"review-b ready");
  assert.equal(encode(restore(scenario,encode(next))),encode(next));
});

test("plain data rejects metadata outside a dense JSON array",()=>{
  const symbolic=[];
  symbolic[Symbol("metadata")]=0;
  const hidden=[];
  Object.defineProperty(hidden,"metadata",{value:0});
  const customPrototype=[];
  Object.setPrototypeOf(customPrototype,Object.create(Array.prototype));
  assert.throws(()=>plainData(symbolic));
  assert.throws(()=>plainData(hidden));
  assert.throws(()=>plainData(customPrototype));
});

test("an admitted general validates every public profile argument",()=>{
  const admission=admitSkillLibrary(JSON.stringify({version:2,heroes:[hero("review-a","Alice",920001)]}));
  assert.throws(()=>admittedGeneral(admission,"review-a",4,"invalid","男"));
  assert.throws(()=>admittedGeneral(admission,"review-a",4,"魏","invalid"));
  assert.deepEqual(admittedGeneral(admission,"review-a",4,"魏","女"),{
    name:"Alice",hp:4,faction:"魏",gender:"女",skills:[],portable:["review-a/ready"],
  });
});

test("no discarded authoring branch may carry unknown syntax or a wrong mark owner",()=>{
  for(const body of [
    {branch:{test:{any:{items:[]}},yes:{act:{effect:{unknown:{}}}},no:"skip"}},
    {forSeats:{seats:[],body:{act:{effect:{mark:{n:1}}}}}},
    {repeat:{count:0,body:{branch:{test:{unknown:{}},yes:"skip",no:"skip"}}}},
    {repeat:{count:0,body:{ask:{yes:"skip",no:"skip",unexpected:true}}}},
  ])assert.throws(()=>compileProgram(body,{id:2,point:"prepare"}));
});

test("咆哮 preserves two attacks and the next decision through a cold restore",async()=>{
  const scenario=identity(5);
  let match=newMatch(scenario,1);
  const actions=[
    ...[2,0,0,0,0].map(index=>({type:"choose",index})),
    {type:"play",card:148,target:null},{type:"play",card:156,target:null},
    {type:"play",card:42,target:1},{type:"respond",card:52},
    {type:"play",card:28,target:1},{type:"respond",card:60},
  ];
  for(const action of actions){
    match=submit(match,{...action,actor:match.state.prompt.actor,at:match.state.revision});
  }
  assert.equal(match.state.turn.attacks,2);
  const text=encode(match);
  const decision=m=>chooseBotAction(perspective(m.state,m.state.prompt.actor));
  for(const cold of [restore(scenario,text),await restoreAsync(scenario,text)]){
    assert.deepEqual(cold.state,match.state);
    assert.deepEqual(cold.moves,match.moves);
    assert.equal(encode(cold),text);
    assert.deepEqual(decision(cold),decision(match));
    assert.deepEqual(submit(cold,decision(cold)).state,submit(match,decision(match)).state);
  }
});

test("each named stock rule now requires its exact active skill, including the second marked query",()=>{
  const old=loadGeneralPack(),current=loadPack(true);
  let changed=0;
  for(const previous of old.rules){
    const r=current.rules.find(r=>r.id===previous.id);
    if(!previous.bindTo.general){
      assert.deepEqual(r,previous);
      continue;
    }
    const {general,skills}=heroSkillBindings.find(h=>h.general.name===previous.bindTo.general.name);
    const {key}=skills.find(s=>s.dslRuleIds.includes(r.id));
    assert.deepEqual(r,{...previous,bindTo:{skill:{name:key}}});
    const active=(profile,patch={})=>{
      const seat=ruleSeat({general:profile,life:"alive",hp:3,maxHp:3,equipment:{},...patch},0,[]);
      const view={people:[seat],marks:old.rules.map(r=>({id:r.id,owner:0})),stopped:false};
      return enabled(r,view,{point:r.point,actor:0,family:"锦囊"},{owner:0,id:r.id},r.replace!==null);
    };
    assert(active(general));
    assert(active({...general,name:"changed display"}));
    assert(!active({...general,skills:["elsewhere/"+key]}));
    assert(!active(general,{withheld:key}));
    assert(!active(general,{concealed:true}));
    assert(active(general,{withheld:"elsewhere/"+key}));
    assert.equal(active(general,{mountedSilence:true}),compulsory.includes(key));
    changed++;
  }
  assert.equal(changed,7);
  assert.deepEqual(current.labels,old.labels);
  assert.equal(current.rules.length,old.rules.length);
});

test("rule dictionaries bind the exact layout, ownership and local modifiers",async()=>{
  const custom=n=>definePack([{id:60019,title:"Local",point:"@handLimit",
    bindTo:{general:{name:"陆逊"}},replace:{add:{n}}}]);
  const scenario=identity(5,false,custom(1));
  const m=newMatch(scenario,159);
  const match=submit(m,legalActions(m.state)[0]);
  const text=encode(match),data=JSON.parse(text);
  assert.deepEqual(restore(scenario,text).state,match.state);
  for(const rules of [
    data.rules+"!",saveIdentity(scenario,loadGeneralPack(scenario.rulePack)),
    saveIdentity(scenario,loadPack(true)),saveIdentity(scenario,loadPack(true,custom(2))),
    saveIdentity(identity(4),match.state.rules),
  ]){
    const forged=JSON.stringify({...data,rules});
    assert.throws(()=>restore(scenario,forged),/Different rule pack/);
    await assert.rejects(restoreAsync(scenario,forged),/Different rule pack/);
  }
});

test("contest deputies still require reveal and the lab retains its original subscriptions",()=>{
  const pair=newMatch(contest("factions"),42).state.rules;
  const lab=newMatch(laboratory(["陆逊","孙尚香"]),42).state.rules;
  assert.deepEqual(pair,loadGeneralPack());
  for(const r of pair.rules)assert.deepEqual(lab.rules.find(t=>t.id===r.id),r);
  const profile=name=>heroSkillBindings.find(h=>h.general.name===name).general;
  const deputy=(book,concealed)=>{
    const person=ruleSeat({general:profile("孙尚香"),partner:profile("陆逊"),equipment:{},
      life:"alive",hp:3,maxHp:3,concealed},0,[]);
    const e={point:"失去最后手牌后",actor:0},r=book.rules.find(t=>t.point===e.point);
    return enabled(r,{people:[person],stopped:false},e,{owner:0,id:r.id});
  };
  assert(deputy(pair,false));
  assert(!deputy(pair,true));
  assert(!deputy(loadPack(true),false));
});

// Reproduce suppression through a legal attack, sealed reply and physical transfer.
for(const {skill,seat,member,seed,revision,choices} of [
  {skill:"枭姬",seat:0,member:1602,seed:3,revision:22,choices:{20:1,21:2}},
  {skill:"连营",seat:4,member:2086,seed:0,revision:65,choices:{5:24,8:1,60:3,63:1}},
]){
  test("铁骑 suppresses "+skill+" across cold restoration",async()=>{
    const scenario=installedIdentity([3521,561,member,367,1416].map(n=>"msgs-"+n+"-classic"));
    let current=newMatch(scenario,seed);
    while(current.state.revision<revision){
      const g=current.state,v=perspective(g,g.prompt.actor);
      current=submit(current,g.revision in choices?v.actions[choices[g.revision]]:chooseBotAction(v));
    }
    const p=current.state.players[seat];
    assert.equal(p.mountedSilence,true);
    assert(!has(p,skill));
    assert(!publicSkills(p).includes(skill));
    assert.equal(current.state.prompt.kind,"play");
    assert.notEqual(current.state.prompt.actor,seat);
    const saved=encode(current);
    assert.deepEqual(restore(scenario,saved).state,current.state);

    const cold=await restoreAsync(scenario,saved);
    assert.deepEqual(cold.state,current.state);
    const invalid={type:"choose",index:0,actor:seat,at:revision};
    assert.throws(()=>submit(cold,invalid));
    const data=JSON.parse(saved);
    data.moves.push([revision,seat,0,0]);
    await assert.rejects(restoreAsync(scenario,JSON.stringify(data)));
    data.moves.pop();
    data.rules=saveIdentity(scenario,loadGeneralPack(scenario.rulePack));
    assert.throws(()=>restore(scenario,JSON.stringify(data)),/Different rule pack/);
  });
}
