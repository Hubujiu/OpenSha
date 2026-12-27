import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {yuanAddresses} from "../../../engine/abilities/msgs-16556.ts";
import {xiahoushiCues} from "../../../engine/abilities/msgs-5356.ts";
import {addresses} from "../../../engine/abilities/msgs-3627.ts";

// Independent C20 jobs and current main-section skill revisions.
const pages=[
  [16556,"缘关羽",37397,37098,null,4,[[16557,"武圣",38944,["use","respond"]],[16559,"义绝",37309,["forbid","spare"]]]],
  [5356,"谋夏侯氏",37948,12218,"女",3,[[5359,"樵拾",20119,["base"]],[5360,"燕语",38998,["cycle","gift"]]]],
  [3627,"谋张飞",36808,7224,"男",4,[[3628,"咆哮",41381,["roar"]],[3629,"协击",41383,["cooperate","strike"]]]],
];
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const records=[],paths=new Set(),subtitles=new Set(),jobs=new Set();
const cues=[yuanAddresses,xiahoushiCues,addresses].flatMap(Object.values);
for(const [id,name,rev,fileRev,gender,hp,skills] of pages){
  const unit="msgs-"+id,versionKey=unit+"-classic",activity=id===16556;
  const d=read("deliveries/"+unit+".json"),i=read("integration/"+versionKey+".json");
  assert.equal(d.version_key,versionKey);
  assert.equal(d.hero,name);
  assert.equal(d.gender,gender);
  assert.equal(d.hp,hp);
  assert.equal(d.maxHp,hp);
  assert.equal(d.claim,"claimed-batch-05");
  assert.equal(d.batch,"C20");
  assert.equal(d.revision,rev);
  assert.deepEqual(d.modes,activity?["活动关卡"]:["身份"]);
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
assert.equal(cues.length,10);
assert.equal(jobs.size,15);
assert.equal(paths.size,19);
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
      const [plain]=publicVoiceEvents("h205",[e]);
      assert.equal(plain.address,undefined);
      const [event]=publicVoiceEvents("h205",[{...e,origin}]);
      assert.deepEqual(event,{matchId:"h205",seq,committed:true,visibility:"public",address});
      projected.push(event);
    }
  }
  const queue=heroVoiceQueue(records.flatMap(d=>d.lines));
  queue.reset("h205");
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  queue.reset("h205",seq);
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  console.log("E1 registry, E2 keys, #24 public projection and E3 silent queue passed");
}

// In I2 f36f6f9 the guardians belong to 驱鬼逐邪. A shared "activity"
// label must not silently admit an unrelated 缘包 encounter.
if(process.argv[3]){
  const load=file=>import(pathToFileURL(resolve(process.argv[3],file)).href);
  const {allowedStage}=await load("engine/pve.ts");
  const {guardians,trainingTable}=await load("standard/pve.ts");
  assert.ok(guardians.length>0);
  for(const {versionKey,stage,revision} of guardians){
    assert.ok(allowedStage(versionKey,revision,stage));
    for(const d of records)assert.equal(allowedStage(d.version_key,d.revision,stage),false);
  }
  for(const d of records)assert.throws(()=>trainingTable(d.version_key),/Unavailable training version/);
  console.log("I2 unrelated stage and training bindings rejected");
}
