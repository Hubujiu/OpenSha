const test=require("node:test"),assert=require("node:assert/strict"),{buildIndex}=require("./noname-media-index.cjs"),{createVoiceRouteIndex,createVoiceRouter}=require("./noname-voice-routing.cjs");
const sourceCommit="a".repeat(40),sha=n=>n.toString(16).padStart(40,"0");
function fixture(attested=false){
 const sources={
  "apps/core/character/base/character.js":`export default { hero:{hp:4,skills:["one","quiet","none","alias","cycle","dynamic","over","missing","parent","inheritMe","named","external"]}, other:{hp:4,skills:["one","over"],dieAudios:["hero"]} };`,
  "apps/core/character/base/skill.js":`export default {
   one:{audio:2},quiet:{audio:false},none:{},alias:{audio:["one",1]},cycle:{audio:"cycle2"},cycle2:{audio:"cycle"},
   dynamic:{audio:1,logAudio(){throw Error("must not execute");}},
   over:{audio:2,logAudio(){throw Error("must not execute")},audioname2:{hero:1},logAudio2:{other(){throw Error("must not execute")}}},
   missing:{audio:3},parent:{audio:true,subSkill:{child:{audio:1}}},inheritMe:{inherit:"one"},
   named:{audio:1,audioname:["hero"]},external:{audio:"background:1"}
  };`,
  "apps/core/character/base/voices.js":`export default {"#one1":"秘密样例一","#one2":"秘密样例二","#quiet1":"秘密禁止","#hero:die":"死亡测试","#over1":"音轨","#parent":"测试","#parent_child1":"测试","#named_hero1":"测试"};`,
  "apps/core/character/re/character.js":`export default { re_hero:{hp:5,skills:["re_one"]}, collision:{hp:4,skills:["one"]} };`,
  "apps/core/character/re/skill.js":`export default { re_one:{audio:1} };`,
  "apps/core/character/re/voices.js":`export default {"#re_one1":"別のテスト","#re_hero:die":"死亡测试"};`
 };
 const files=["skill/one1.mp3","skill/one2.mp3","skill/quiet1.mp3","skill/over1.mp3","skill/missing1.mp3","skill/missing2.mp3","skill/parent.mp3","skill/parent_child1.mp3","skill/named_hero1.mp3","skill/re_one1.mp3","die/hero.mp3","die/re_hero.mp3","background/hero.mp3","voice/hero.mp3","card/hero.mp3"];
 const tree=[...Object.keys(sources),...files.map(f=>"apps/core/audio/"+f)].map((path,i)=>({mode:"100644",type:"blob",sha:sha(i+1),path}));
 let reads=0;const idx=buildIndex({sourceCommit,tree,userAttested:attested,readMetadata:x=>{reads++;assert.ok(Object.hasOwn(sources,x.path),"no asset reads");return sources[x.path];}});
 assert.equal(reads,6);return idx;
}
const row=(i,characterId,skillId)=>i.rows.find(x=>x.characterId===characterId&&x.skillId===skillId);
const files=r=>r.paths.map(x=>x.path);
test("exact metadata, separate internal versions, default die and alias, no media/text copy",()=>{
 const i=fixture(true);assert.equal(i.summary.approved,0);assert.equal(i.rights.userAttested,true);assert.equal(i.rights.allowDistribution,false);
 assert.deepEqual(files(row(i,"hero","one")),["apps/core/audio/skill/one1.mp3","apps/core/audio/skill/one2.mp3"]);
 assert.deepEqual(files(row(i,"re_hero","re_one")),["apps/core/audio/skill/re_one1.mp3"]);
 assert.deepEqual(files(row(i,"hero",null)),["apps/core/audio/die/hero.mp3"]);assert.deepEqual(files(row(i,"other",null)),files(row(i,"hero",null)));
 assert.equal(row(i,"hero","one").paths[0].voiceKeySource[0].captionScriptHint,"Hani");assert.equal(row(i,"re_hero","re_one").paths[0].voiceKeySource[0].captionScriptHint,"Jpan");
 assert.equal(row(i,"hero","one").paths[0].audioLanguage,"unverified");
 assert.ok(!JSON.stringify(i).includes("秘密样例"));assert.ok(!JSON.stringify(i).includes("apps/core/audio/background/"));
 assert.equal(fixture().rights.userAttested,false);
});
test("static resolver priority, aliases, dynamic and missing fail closed, subSkill kept separate",()=>{
 const i=fixture();
 assert.equal(row(i,"hero","quiet").state,"voice-keys-without-routing");assert.equal(row(i,"hero","none").state,"no-route");
 assert.deepEqual(files(row(i,"hero","alias")),["apps/core/audio/skill/one1.mp3"]);assert.deepEqual(row(i,"hero","alias").paths[0].aliasChain,["skill:alias","skill:one"]);
 assert.ok(row(i,"hero","cycle").gaps.includes("alias-depth-or-cycle"));assert.ok(row(i,"hero","dynamic").gaps.includes("dynamic-audio-override"));
 assert.deepEqual(files(row(i,"hero","over")),["apps/core/audio/skill/over1.mp3"]);assert.ok(row(i,"other","over").gaps.includes("dynamic-audio-override"));
 assert.ok(row(i,"hero","missing").gaps.includes("file-not-in-exact-tree"));assert.ok(row(i,"hero","inheritMe").gaps.includes("inherit-needs-merged-runtime"));
 assert.deepEqual(files(row(i,"hero","named")),["apps/core/audio/skill/named_hero1.mp3"]);assert.ok(row(i,"hero","external").gaps.includes("nonapproved-category-or-external-path"));
 assert.equal(row(i,"hero","parent_child").skillClass,"subSkill");assert.equal(row(i,"hero","parent_child").parentSkillId,"parent");
});
const ev=(sequence,over={})=>({matchId:"match",sequence,kind:"skill",sourceCommit,characterPack:"base",characterId:"hero",skillId:"one",committed:true,visibility:"public",...over});
test("metadata router refuses mismatched exact version/package/source and unresolved paths",()=>{
 const i=fixture(true),r=createVoiceRouteIndex(i);assert.equal(r.lookup(ev(1)).status,"candidate-metadata");
 assert.equal(r.lookup(ev(1,{characterId:"re_hero"})).status,"missing");assert.equal(r.lookup(ev(1,{sourceCommit:"b".repeat(40)})).status,"exact-id-mismatch");
 assert.equal(r.lookup(ev(1,{skillId:"quiet"})).status,"voice-keys-without-routing");assert.equal(r.lookup(ev(1,{skillId:"missing"})).status,"hold");
 assert.equal(r.lookup(ev(1,{kind:"die",skillId:null})).status,"candidate-metadata");assert.equal(r.lookup(ev(1)).playbackAllowed,false);
});
test("public committed only, duplicates and conflicts fail closed, restore cursor never replays",()=>{
 const i=fixture(true),r=createVoiceRouter(i);r.reset("match",0);
 const out=r.observe([ev(1),ev(1),ev(2,{visibility:"private"}),ev(3,{cancelled:true}),ev(4,{committed:false}),ev(5),ev(5,{skillId:"alias"}),ev(6,{matchId:"other"}),ev(7,{kind:"die",skillId:null})]);
 assert.deepEqual(out.map(t=>t.sequence),[1,7]);assert.ok(out.every(t=>!t.actualPlayback&&!t.playbackAllowed));
 assert.deepEqual(r.observe([ev(1),ev(7)]),[]);const saved=r.cursor();const n=createVoiceRouter(i);n.reset(saved.matchId,saved.throughSequence);
 assert.deepEqual(n.observe([ev(1),ev(7),ev(8)]).map(t=>t.sequence),[8]);
 assert.deepEqual(n.observe([ev(9,{visibility:"private"}),ev(9)]),[]);
});

test("metadata path tampering and ambiguous mapping cannot mint a route",()=>{
 const i=fixture(true),x=row(i,"hero","one");x.paths[0].path="apps/core/audio/background/foo.mp3";
 assert.equal(createVoiceRouteIndex(i).lookup(ev(1)).status,"invalid-path-metadata");
 const j=fixture(true);j.rows.push({...row(j,"hero","one")});
 assert.equal(createVoiceRouteIndex(j).lookup(ev(1)).status,"ambiguous");
 const k=fixture(true);row(k,"hero","one").paths[0]=null;
 assert.equal(createVoiceRouteIndex(k).lookup(ev(1)).status,"invalid-path-metadata");
});
