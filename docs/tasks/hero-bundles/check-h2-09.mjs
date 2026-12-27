import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {cues as c5366} from "../../../engine/abilities/msgs-5366.ts";
import {cues as c3664} from "../../../engine/abilities/msgs-3664.ts";
import {cues as c12848} from "../../../engine/abilities/msgs-12848.ts";
import {cues as c13224} from "../../../engine/abilities/msgs-13224.ts";
import {cues as c13511} from "../../../engine/abilities/msgs-13511.ts";
import {cues as c4363} from "../../../engine/abilities/msgs-4363.ts";
import {cues as c14390} from "../../../engine/abilities/msgs-14390.ts";
import {cues as c13875} from "../../../engine/abilities/msgs-13875.ts";
import {cues as c13374} from "../../../engine/abilities/msgs-13374.ts";

const pages=[
  [5366,"曹嵩",37596,12232,"男",3,[[5369,"亿金",37595,["treasury","grant","ruin"]],[5370,"惯纵",34557,["provoke"]]]],
  [3664,"杨阜",38216,21809,"男",3,[[3667,"借兵",31298,["take"]],[3668,"扞难",31302,["challenge"]]]],
  [12848,"牵招",31846,27196,"男",4,[[12853,"势吓",27886,["compare","prevent"]],[12854,"镇抚",24438,["shield"]]]],
  [13224,"郭女王",37545,34435,"女",3,[[13226,"易宠",25070,["mark","redirect"]],[13228,"诬诽",25072,["blame","punish"]]]],
  [13511,"胡班",30878,30403,"男",4,[[13552,"义烈",41807,["guard","prevent","recover","pay"]]]],
  [4363,"蒋干",38100,9195,"男",3,[[4364,"盗书",43098,["inspect","correct","wrong"]],[4365,"戴罪",26148,["spare","attach"]]]],
  [14390,"清河公主",38259,30348,"女",3,[[14391,"谮构",43434,["inspect","imitate","replace","mark","loss"]],[14392,"诽离",43423,["discard","clear"]]]],
  [13875,"王经",36868,27575,"男",3,[[13880,"阻进",29316,["slash","dodge","counter"]],[13881,"节谏",37404,["give","redirect","reward"]]]],
  [13374,"蒋济",38315,24920,"男",3,[[13383,"急筹",30016,["record","give"]],[13384,"机论",34490,["draw","imitate"]]]],
];
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const records=[],paths=new Set(),subtitles=new Set(),jobs=new Set();
const cues=[c5366,c3664,c12848,c13224,c13511,c4363,c14390,c13875,c13374].flatMap(Object.values);
for(const [id,name,rev,fileRev,gender,hp,skills] of pages){
  const unit="msgs-"+id,versionKey=unit+"-classic";
  const d=read("deliveries/"+unit+".json"),i=read("integration/"+versionKey+".json");
  assert.equal(d.version_key,versionKey);
  assert.equal(d.hero,name);
  assert.equal(d.initial_shield,0);
  assert.equal(d.mode_icons["身份"],"check");
  assert.equal(d.acceptance.version,versionKey);
  assert.equal(d.acceptance.accepted,false);
  assert.equal(d.acceptance.ranked.enabled,false);
  assert.equal(d.acceptance.livePlayback,null);
  assert.equal(d.portrait.candidate_sha256,null);
  assert.deepEqual(d.acceptance.skills.map(s=>s.branches),skills.map(s=>s[3]));
  assert.equal(d.gender,gender);
  assert.equal(d.hp,hp);
  assert.equal(d.maxHp,hp);
  assert.equal(d.claim,"claimed-batch-09");
  assert.equal(d.batch,"C21");
  assert.equal(d.revision,rev);
  assert.deepEqual(d.modes,["身份"]);
  assert.equal(d.mode_icons["国战"],"times");
  assert.equal(d.portrait.file_revision,fileRev);
  assert.match(d.portrait.reference_sha256,/^[a-f0-9]{64}$/);
  assert.equal(i.versionKey,versionKey);
  assert.deepEqual(i.skills,skills.map(([n])=>"sk-"+n));
  assert.equal(i.source,"../deliveries/"+unit+".json");
  for(const field of ["identityPlayable","activityPlayable","accepted","enabledByDefault"])
    assert.equal(i[field],false);
  for(const path of [d.module,d.tests,d.lean])assert.ok(readFileSync(path).length);
  assert.deepEqual(d.skills.map(s=>s.skillId),i.skills);
  const expected=["intro","death","win"].map(kind=>({kind,versionKey,sourceId:"hero",branchId:"base"}));
  for(const [n,title,revision,branches] of skills){
    const skillId="sk-"+n,s=d.skills.find(s=>s.skillId===skillId);
    assert.equal(s.name,title);
    assert.equal(s.revision,revision);
    assert.equal(s.binding,versionKey+"/"+skillId);
    assert.equal(s.derived,false);
    for(const branchId of branches){
      const address={kind:"skill",versionKey,skillId,sourceId:s.derived?"derived":"printed",branchId};
      assert.ok(cues.some(c=>c.versionKey===versionKey && c.skillId===skillId &&
        c.branchId===branchId && c.kind==="skill" && c.sourceId===address.sourceId));
      expected.push(address);
    }
  }
  assert.equal(d.lines.length,expected.length);
  for(const address of expected){
    const matched=d.lines.filter(({address:a})=>a.kind===address.kind &&
      a.skillId===address.skillId && a.branchId===address.branchId);
    assert.equal(matched.length,1);
    const [l]=matched;
    assert.deepEqual(l.address,address);
    assert.equal(l.work_item,versionKey+"-"+(address.skillId??address.kind));
    jobs.add(l.work_item);
    assert.equal(l.speaker,name);
    assert.equal(l.recording,null);
    assert.equal(l.approved,false);
    assert.ok(l.trigger.trim()&&l.subtitle.trim());
    assert.ok(l.planned_path.startsWith("art/voice/hero/"+unit+"/classic/"));
    assert.ok(!paths.has(l.planned_path)&&!subtitles.has(l.subtitle));
    paths.add(l.planned_path);
    subtitles.add(l.subtitle);
  }
  const match=d.acceptance.identity.match;
  assert.equal(match.versionKey,versionKey);
  assert.ok(match.events.length && match.steps>0 && match.result);
  assert.match(match.saveSha256,/^[a-f0-9]{64}$/);
  assert.match(match.traceSha256,/^[a-f0-9]{64}$/);
  let last=0;
  for(const {at,seq,...origin} of match.events){
    assert.ok(at>0 && at<=match.steps && seq>last);
    last=seq;
    const line=d.lines.find(l=>l.address.skillId===origin.skillId && l.address.branchId===origin.branchId);
    assert.deepEqual(line.address,{kind:"skill",...origin});
  }
  for(const entry of d.acceptance.skills){
    const actual=match.events.filter(e=>e.skillId===entry.skillId).map(e=>e.branchId);
    assert.deepEqual(entry.isolated,[...new Set(actual)].sort());
  }
  assert.ok(readFileSync(d.adapter).length);
  assert.ok(d.acceptance.skills.every(s=>s.isolated.length>0));
  assert.equal(d.mode_icons["排位"],id===4363?"check":undefined);
  if(process.argv.includes("--replayed")){
    const file=".nsh/h209/"+versionKey+".json";
    assert.deepEqual(JSON.parse(readFileSync(file,"utf8")),match);
  }
  records.push(d);
}
assert.equal(cues.length,39);
assert.equal(jobs.size,44);
assert.equal(paths.size,66);
console.log(records.length,"versions,",jobs.size,"jobs,",paths.size,"scripts, 0 recordings");

// Optional path to a trusted #24 snapshot. No registration or audio writes.
if(process.argv[2] && process.argv[2]!=="--replayed"){
  const load=file=>import(pathToFileURL(resolve(process.argv[2],file)).href);
  const {heroRegistry}=await load("engine/hero-registry.ts");
  const {skillKey}=await load("engine/abilities/skill-bundles.ts");
  const {publicVoiceEvents,heroVoiceQueue}=await load("ui/hero-voice.ts");
  const registry=heroRegistry(records.map(d=>({versionKey:d.version_key,name:d.hero,version:d.version})));
  let seq=0;
  const projected=[];
  for(const d of records){
    const key=d.version_key;
    assert.equal(registry.get(key).name,d.hero);
    assert.equal(registry.legacy(d.hero),undefined);
    for(const s of d.skills)assert.equal(skillKey(key,s.skillId),s.binding);
    for(const {address} of d.lines){
      if(address.kind!=="skill")continue;
      const {kind,...origin}=address,s=d.skills.find(v=>v.skillId===address.skillId);
      const e={seq:++seq,turn:1,type:kind,actor:0,name:s.name};
      const [plain]=publicVoiceEvents("h209",[e]);
      assert.equal(plain.address,undefined);
      const [event]=publicVoiceEvents("h209",[{...e,origin}]);
      assert.deepEqual(event,{matchId:"h209",seq,committed:true,visibility:"public",address});
      projected.push(event);
    }
  }
  for(const d of records){
    const match=d.acceptance.identity.match;
    for(const {at,seq,...origin} of match.events){
      const name=d.skills.find(k=>k.skillId===origin.skillId).name;
      const [event]=publicVoiceEvents("h209",[{type:"skill",actor:match.owner,name,seq,origin}]);
      assert.deepEqual(event.address,{kind:"skill",...origin});
    }
  }
  const queue=heroVoiceQueue(records.flatMap(d=>d.lines));
  queue.reset("h209");
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  queue.reset("h209",seq);
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  console.log("E1 registry, E2 keys, #24 public projection and E3 silent queue passed");
}
