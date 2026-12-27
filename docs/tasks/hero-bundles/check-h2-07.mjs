import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {cues as c13510} from "../../../engine/abilities/msgs-13510.ts";
import {cues as c12529} from "../../../engine/abilities/msgs-12529.ts";
import {cues as c12997} from "../../../engine/abilities/msgs-12997.ts";
import {cues as c3525} from "../../../engine/abilities/msgs-3525.ts";
import {cues as c13478} from "../../../engine/abilities/msgs-13478.ts";
import {cues as c12576} from "../../../engine/abilities/msgs-12576.ts";
import {cues as c3521} from "../../../engine/abilities/msgs-3521.ts";

const pages=[
  [13510,"谋关羽",37709,30421,"男",4,[[13564,"武圣",43141,["focus","convert"]],[13563,"义绝",29277,["spare"]]]],
  [12529,"谋姜维",35432,21825,"男",4,[[15413,"挑衅",43105,["challenge"]],[12531,"志继",34431,["awaken"]]]],
  [12997,"谋孟获",35518,24841,"男",4,[[12994,"祸首",27506,["recover","source"]],[12995,"再起",33011,["rally"]]]],
  [3525,"谋黄忠",38004,6819,"男",4,[[3527,"烈弓",38711,["reveal"]]]],
  [13478,"谋黄月英",33942,30069,"女",3,[[13480,"集智",25890,["draw"]],[13482,"奇才",43151,["install","collect"]]]],
  [12576,"谋法正",35519,22295,"男",3,[[12577,"眩惑",23232,["mark","take"]],[12578,"恩怨",23235,["repay","loss"]]]],
  [3521,"谋马超",38176,6815,"男",4,[[3522,"马术",23556,["distance"]],[3523,"铁骑",43453,["raid","draw","blocked"]]]],
];
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const records=[],paths=new Set(),subtitles=new Set(),jobs=new Set();
const cues=[c13510,c12529,c12997,c3525,c13478,c12576,c3521].flatMap(Object.values);
for(const [id,name,rev,fileRev,gender,hp,skills] of pages){
  const unit="msgs-"+id,versionKey=unit+"-classic";
  const d=read("deliveries/"+unit+".json"),i=read("integration/"+versionKey+".json");
  assert.equal(d.version_key,versionKey);
  assert.equal(d.hero,name);
  assert.equal(d.initial_shield,id===12529?1:0);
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
  assert.equal(d.claim,"claimed-batch-07");
  assert.equal(d.batch,"C20");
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
      const address={kind:"skill",versionKey,skillId,sourceId:"printed",branchId};
      assert.ok(cues.some(c=>c.versionKey===versionKey && c.skillId===skillId &&
        c.branchId===branchId && c.kind==="skill" && c.sourceId==="printed"));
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
  records.push(d);
}
assert.equal(cues.length,20);
assert.equal(jobs.size,34);
assert.equal(paths.size,41);
console.log(records.length,"versions,",jobs.size,"jobs,",paths.size,"scripts, 0 recordings");

// Optional path to a trusted #24 snapshot. No registration or audio writes.
if(process.argv[2]){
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
      const [plain]=publicVoiceEvents("h207",[e]);
      assert.equal(plain.address,undefined);
      const [event]=publicVoiceEvents("h207",[{...e,origin}]);
      assert.deepEqual(event,{matchId:"h207",seq,committed:true,visibility:"public",address});
      projected.push(event);
    }
  }
  const queue=heroVoiceQueue(records.flatMap(d=>d.lines));
  queue.reset("h207");
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  queue.reset("h207",seq);
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  console.log("E1 registry, E2 keys, #24 public projection and E3 silent queue passed");
}
