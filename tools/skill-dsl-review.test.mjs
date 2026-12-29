import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {plainData} from "../engine/skill-dsl/data.ts";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {compileSkillLibrary} from "../engine/skill-dsl/library.ts";
import {admitSkillLibrary,instantiateSkillTable,admittedGeneral} from "../engine/skill-dsl/admission.ts";
import {newMatch,submit,encode,restore,restoreAsync} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {identity} from "../standard/identity.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {loadPack,programId,saveIdentity,scenarioId} from "../engine/ruleset/pack.ts";
import {legacyStockPack} from "../content/legacy-stock-pack.ts";
import {legacyStockIdentity} from "../engine/legacy-stock-save.ts";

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

const fixture=name=>readFileSync(new URL("./fixtures/unified/"+name,import.meta.url),"utf8").trim();
const oldStock=fixture("legacy-stock-paoxiao-save.json");
const oldStockV2=fixture("legacy-stock-paoxiao-v2-save.json");
const oldExpected=JSON.parse(fixture("legacy-stock-paoxiao-expectation.json"));
const json=value=>JSON.parse(JSON.stringify(value));
const semantic=state=>json({rng:state.rng,drawPile:state.drawPile,discardPile:state.discardPile,resolving:state.resolving,
  turn:state.turn,players:state.players,prompt:state.prompt,events:state.events,sequence:state.sequence,result:state.result,winners:state.winners});
function publicUpgrade(actual,expected){
  const {abilityTitles:actualTitles,...actualView}=json(actual);
  const {abilityTitles:oldTitles,...oldView}=expected;
  assert.deepEqual(actualView,oldView);
  assert.deepEqual(actualTitles,{...oldTitles,"rule#9":"咆哮"});
}

test("an exact old stock save upgrades by replaying the unchanged two-Slash history",async()=>{
  const scenario=identity(5),saved=JSON.parse(oldStock);
  assert.equal(oldExpected.baseline,"ab1611c3ee12f29cc093ddf16306abdce7dc0f68");
  assert.equal(saved.rules,saveIdentity(scenario,legacyStockPack));
  assert.notEqual(programId(loadPack(true)),programId(legacyStockPack));
  const match=restore(scenario,oldStock),asyncMatch=await restoreAsync(scenario,oldStock);
  assert.deepEqual(asyncMatch.state,match.state);
  assert.equal(encode(asyncMatch),encode(match));
  assert.deepEqual(semantic(match.state),oldExpected.semantic);
  assert.equal(match.state.turn.attacks,2);
  publicUpgrade(perspective(match.state,0),oldExpected.view);
  assert.deepEqual(chooseBotAction(perspective(match.state,0)),oldExpected.nextAction);
  const next=submit(match,oldExpected.nextAction);
  assert.deepEqual(semantic(next.state),oldExpected.nextSemantic);
  publicUpgrade(perspective(next.state,0),oldExpected.nextView);
  const upgraded=JSON.parse(encode(match));
  assert.deepEqual(upgraded.moves,saved.moves);
  assert.equal(upgraded.seed,saved.seed);
  assert.notEqual(upgraded.rules,saved.rules);
  assert.deepEqual(restore(scenario,encode(match)).state,match.state);
});

test("version-two stock saves use their old exact identity and preserve raw commands",async()=>{
  const scenario=identity(5),saved=JSON.parse(oldStockV2);
  assert.equal(saved.rules,scenarioId(scenario,legacyStockPack));
  const match=restore(scenario,oldStockV2);
  assert.deepEqual(semantic(match.state),oldExpected.semantic);
  assert.deepEqual(json(match.moves),saved.moves);
  assert.deepEqual((await restoreAsync(scenario,oldStockV2)).state,match.state);
});

test("stock upgrade cannot authenticate a changed rule, signature, scenario or skill",async()=>{
  const scenario=identity(5),saved=JSON.parse(oldStock);
  const changedPacks=[
    {...legacyStockPack,rules:legacyStockPack.rules.map((rule,index)=>index===0?{...rule,body:"skip"}:rule)},
    {...legacyStockPack,rules:legacyStockPack.rules.map((rule,index)=>index===0?{...rule,id:91}:rule)},
  ];
  const badSaves=[{...saved,rules:saved.rules+"x"},...changedPacks.map(pack=>({...saved,rules:saveIdentity(scenario,pack)}))];
  for(const bad of badSaves){
    const source=JSON.stringify(bad);
    assert.throws(()=>restore(scenario,source),/Different rule pack/);
    await assert.rejects(restoreAsync(scenario,source),/Different rule pack/);
  }
  const changedScenarios=[
    {...scenario,id:scenario.id+"-unregistered"},
    {...scenario,drawCount:3},
    {...scenario,rulePack:JSON.stringify({version:1,rules:[],labels:[]})},
    {...scenario,identity:{...scenario.identity,generals:scenario.identity.generals.map(general=>
      general.name==="张飞"?{...general,skills:[]}:general)}},
  ];
  // An unsupported layout fails before comparing any rule dictionary.
  // The custom pack on a valid layout reaches the exact old signature check.
  const failures=[/Unregistered identity layout/,/Invalid identity layout/,/Different rule pack/,/Invalid identity layout/];
  for(const [index,changed] of changedScenarios.entries()){
    const source=JSON.stringify({...saved,scenario:changed.id,rules:saveIdentity(changed,legacyStockPack)});
    assert.throws(()=>restore(changed,source),failures[index]);
    await assert.rejects(restoreAsync(changed,source),failures[index]);
  }
  const current=loadPack(true);
  assert.equal(legacyStockIdentity(scenario,{...current,rules:current.rules.filter(rule=>rule.id!==9)},3),undefined);
  assert.equal(legacyStockIdentity(scenario,{...current,rules:current.rules.map(rule=>rule.id===9?
    {...rule,replace:{set:{n:0}}}:rule)},3),undefined);
});

test("stock upgrade still rejects invalid and noncanonical historical commands",async()=>{
  const scenario=identity(5),saved=JSON.parse(oldStock),v2=JSON.parse(oldStockV2);
  const invalid=json(saved);invalid.moves[0][3]=99;
  const noncanonical=json(saved);noncanonical.moves[0].push(null);
  const raw=json(v2);raw.moves[0].unexpected=true;
  for(const bad of [invalid,noncanonical,raw]){
    const source=JSON.stringify(bad);
    assert.throws(()=>restore(scenario,source));
    await assert.rejects(restoreAsync(scenario,source));
  }
});
