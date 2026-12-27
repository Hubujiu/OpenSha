import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";

// Independent C19/C20 manifest. The optional argument points at a trusted
// checkout of #24. No registry writes, save migration or audio assets.
const pages=[
  [3051,"严颜",41441,3052,40028,"拒战",5856,["yang","yin"]],
  [2872,"陈到",35025,2877,30036,"往烈",5279,["insist"]],
  [1893,"魏延",34841,1894,20548,"狂骨",3390,["base"]],
];
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const {juzhan}=await import("../../../engine/abilities/msgs-3051.ts");
const {address}=await import("../../../engine/abilities/msgs-2872.ts");
const {kuangguAddress}=await import("../../../engine/abilities/msgs-1893.ts");
const cues=[juzhan.yang,juzhan.yin,address,kuangguAddress];
const records=[],paths=new Set(),subtitles=new Set();
for(const [id,name,rev,skill,skillRev,title,fileRev,branches] of pages){
  const unit="msgs-"+id,versionKey=unit+"-classic",skillId="sk-"+skill;
  const d=read("deliveries/"+unit+".json"),i=read("integration/"+versionKey+".json");
  assert.equal(d.version_key,versionKey);
  assert.equal(d.hero,name);
  assert.equal(d.claim,"claimed-batch-04");
  assert.equal(d.batch,id===1893?"C20":"C19");
  assert.equal(d.revision,rev);
  assert.deepEqual(d.modes,["身份","欢乐"]);
  assert.equal(d.portrait.file_revision,fileRev);
  assert.match(d.portrait.reference_sha256,/^[a-f0-9]{64}$/);
  assert.equal(i.versionKey,versionKey);
  assert.deepEqual(i.skills,[skillId]);
  assert.equal(i.source,"../deliveries/"+unit+".json");
  assert.equal(i.identityPlayable,false);
  assert.equal(i.accepted,false);
  assert.equal(d.skills.length,1);
  const [s]=d.skills;
  assert.equal(s.name,title);
  assert.equal(s.revision,skillRev);
  assert.equal(s.skillId,skillId);
  assert.equal(s.binding,versionKey+"/"+skillId);
  assert.equal(s.derived,false);
  for(const path of [d.module,d.tests,d.lean])assert.ok(readFileSync(path).length);
  const addresses=["intro","death","win"].map(kind=>({kind,versionKey,sourceId:"hero",branchId:"base"}))
    .concat(branches.map(branchId=>({kind:"skill",versionKey,skillId,sourceId:"printed",branchId})));
  assert.equal(d.lines.length,addresses.length);
  for(const address of addresses){
    const matched=d.lines.filter(l=>l.address.kind===address.kind && l.address.branchId===address.branchId);
    assert.equal(matched.length,1);
    const [l]=matched;
    assert.deepEqual(l.address,address);
    if(address.kind==="skill")assert.deepEqual(cues.shift(),address);
    assert.equal(l.work_item,versionKey+"-"+(address.skillId??address.kind));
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
assert.equal(cues.length,0);
console.log(records.length,"versions, 12 jobs,",paths.size,"scripts, 0 recordings");
if(process.argv[2]){
  const load=file=>import(pathToFileURL(resolve(process.argv[2],file)).href);
  const {heroRegistry}=await load("engine/hero-registry.ts");
  const {skillKey}=await load("engine/abilities/skill-bundles.ts");
  const {publicVoiceEvents,heroVoiceQueue}=await load("ui/hero-voice.ts");
  const registry=heroRegistry(records.map(d=>({versionKey:d.version_key,name:d.hero,version:d.version})));
  let seq=0;
  const projected=[];
  for(const d of records){
    const key=d.version_key,[s]=d.skills;
    assert.equal(registry.get(key).name,d.hero);
    assert.equal(registry.legacy(d.hero),undefined);
    assert.equal(skillKey(key,s.skillId),s.binding);
    for(const {address} of d.lines){
      if(address.kind!=="skill")continue;
      const {kind,...origin}=address;
      const e={seq:++seq,turn:1,type:kind,actor:0,name:s.name};
      const [plain]=publicVoiceEvents("h204",[e]);
      assert.equal(plain.address,undefined);
      const [event]=publicVoiceEvents("h204",[{...e,origin}]);
      assert.deepEqual(event,{matchId:"h204",seq,committed:true,visibility:"public",address});
      projected.push(event);
    }
  }
  const queue=heroVoiceQueue(records.flatMap(d=>d.lines));
  queue.reset("h204");
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  queue.reset("h204",seq);
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  console.log("E1 registry, E2 keys, #24 public projection and E3 silent queue passed");
}
