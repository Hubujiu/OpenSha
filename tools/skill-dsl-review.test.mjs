import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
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
import {definePack,loadNamedPack,loadPack,programId,saveIdentity,scenarioId} from "../engine/ruleset/pack.ts";
import {legacyStockPack} from "../content/legacy-stock-pack.ts";
import {legacyStockIdentity,namedReplay} from "../engine/legacy-stock-save.ts";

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

test("each named stock rule now requires its exact active skill, including the second marked query",()=>{
  const old=loadNamedPack(),current=loadPack(true);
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

test("old identity signatures cover the exact authored modifiers, layout, and stock edition",()=>{
  const custom=n=>definePack([{id:60019,title:"Local",point:"@handLimit",
    bindTo:{general:{name:"陆逊"}},replace:{add:{n}}}]);
  const scenario=identity(5,false,custom(1));
  const old=loadNamedPack(scenario.rulePack),current=loadPack(true,scenario.rulePack);
  const start=newMatch(scenario,17),action=legalActions(start.state)[0];
  assert.deepEqual(start.state.rules,current);
  assert.deepEqual(current.rules.at(-1),old.rules.at(-1));
  for(const version of [2,3]){
    const sign=version===3?saveIdentity:scenarioId;
    const saved={version,scenario:scenario.id,seed:17,rules:sign(scenario,old),moves:[]};
    const match=restore(scenario,JSON.stringify(saved));
    assert.deepEqual(match.state.rules,old);
    const continued=submit(match,action);
    assert.deepEqual(restore(scenario,encode(continued)).state,continued.state);
    assert.equal(JSON.parse(encode(continued)).rules,saveIdentity(scenario,old));
    const altered=pack=>({...pack,rules:pack.rules.map(r=>r===pack.rules[0]?{...r,body:"skip"}:r)});
    assert.equal(namedReplay(scenario,altered(current),version,saved.rules),undefined);
    for(const rules of [saved.rules+"!",sign(scenario,altered(old)),sign(scenario,loadNamedPack()),
        sign(scenario,loadNamedPack(custom(2))),sign(identity(4),old)]){
      assert.throws(()=>restore(scenario,JSON.stringify({...saved,rules})),/Different rule pack/);
    }
    if(version===2)assert.throws(()=>restore(scenario,
      JSON.stringify({...saved,moves:[{...action,extraField:false}]})),/Noncanonical/);
  }
});

test("contest deputies still require reveal and the lab retains its original subscriptions",()=>{
  const pair=newMatch(contest("factions"),42).state.rules;
  const lab=newMatch(laboratory(["陆逊","孙尚香"]),42).state.rules;
  assert.deepEqual(pair,loadNamedPack());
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

// Command prefixes and SHA-256 of the saves before and after accepting the
// historical loss prompt were recorded on 693ac2ad. These drafts reach
// suppression through a legal attack, sealed reply and physical transfer.
const removedPrompts=[
  {skill:"枭姬",seat:0,member:1602,seed:3,revision:22,choices:{20:1,21:2},
    before:"8341bb90e22b42991db910ecb4945b0ab159d379014cbae30cc6318aa8e0e855",
    after:"7a28731a39a9f9cd991054bc297ad677cf77e2803fcf6232cd9b684b69cbf3bf"},
  {skill:"连营",seat:4,member:2086,seed:0,revision:65,choices:{5:24,8:1,60:3,63:1},
    before:"7c3c890efaac2811ff81c87821f9aab808df6c2e7b2123f73c227e9159446951",
    after:"8310c5c567d9b5f4c0403f22f103998c1cd644c2592b732013515a5f8b0204dd"},
];
const sha=text=>createHash("sha256").update(text).digest("hex");
for(const {skill,seat,member,seed,revision,choices,before,after} of removedPrompts){
  test("铁骑 suppresses "+skill+" while the original v3 save keeps its pending reply",async()=>{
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

    const old={...JSON.parse(saved),rules:saveIdentity(scenario,loadNamedPack(scenario.rulePack))};
    const archived=JSON.stringify(old);
    assert.equal(sha(archived),before);
    const match=restore(scenario,archived);
    assert.equal(encode(match),archived);
    assert.deepEqual(match.moves,current.moves);
    assert.equal(match.state.prompt.actor,seat);
    assert.equal(match.state.prompt.title,skill);
    const accept=legalActions(match.state)[0];
    assert.throws(()=>submit(current,accept));
    const continued=submit(match,accept),updated=encode(continued);
    assert.equal(sha(updated),after);
    assert.deepEqual((await restoreAsync(scenario,updated)).state,continued.state);
    // Changing just the signature cannot import the legacy-only response.
    assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(updated),rules:JSON.parse(saved).rules})));
  });
}
