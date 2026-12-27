import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {cues as c1659} from "../../../engine/abilities/msgs-1659.ts";
import {cues as c2759} from "../../../engine/abilities/msgs-2759.ts";
import {cues as c1556} from "../../../engine/abilities/msgs-1556.ts";

const pages=[
  [1659,"界法正",22192,10467,"男",3,[[4723,"眩惑",40729,["expose"]],[4725,"恩怨",40739,["thanks","resent"]]]],
  [2759,"界廖化",39005,10629,"男",4,[[4775,"当先",38849,["start","gain"]],[4777,"伏枥",21142,["recover","flip"]]]],
  [1556,"界马岱",35820,10643,"男",4,[[4778,"马术",22031,["ride"]],[4780,"潜袭",21148,["ambush"]]]],
];
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const records=[],paths=new Set(),subtitles=new Set(),jobs=new Set();
const cues=[c1659,c2759,c1556].flatMap(Object.values);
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
  assert.equal(d.claim,"claimed-batch-10");
  assert.equal(d.batch,"C18");
  assert.equal(d.revision,rev);
  assert.deepEqual(d.modes,["身份"]);
  assert.equal(d.mode_icons["国战"],"check");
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
  const runs=[d.acceptance.identity.match,...d.acceptance.identity.additional];
  assert.equal(runs.length,id===2759?2:1);
  assert.equal(d.faction,"蜀");
  assert.ok(readFileSync(d.adapter).length);
  assert.deepEqual(d.deferred,{versionKey:unit+"-guozhan",claim:"claimed-deferred-mode",tested:false});
  for(const [index,match] of runs.entries()){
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
    if(process.argv.includes("--replayed")){
      const stem=".nsh/h210/"+versionKey+(index?"-"+match.seed:"");
      assert.deepEqual(JSON.parse(readFileSync(stem+".json","utf8")),match);
    }
  }
  for(const entry of d.acceptance.skills){
    const actual=runs.flatMap(r=>r.events).filter(e=>e.skillId===entry.skillId).map(e=>e.branchId);
    assert.deepEqual(entry.isolated,[...new Set(actual)].sort());
    assert.deepEqual(entry.isolated,entry.branches.slice().sort());
  }
  records.push(d);
}
assert.equal(cues.length,9);
assert.equal(jobs.size,15);
assert.equal(paths.size,18);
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
      const [plain]=publicVoiceEvents("h210",[e]);
      assert.equal(plain.address,undefined);
      const [event]=publicVoiceEvents("h210",[{...e,origin}]);
      assert.deepEqual(event,{matchId:"h210",seq,committed:true,visibility:"public",address});
      projected.push(event);
    }
  }
  for(const d of records){
    for(const match of [d.acceptance.identity.match,...d.acceptance.identity.additional])
    for(const {at,seq,...origin} of match.events){
      const name=d.skills.find(k=>k.skillId===origin.skillId).name;
      const [event]=publicVoiceEvents("h210",[{type:"skill",actor:match.owner,name,seq,origin}]);
      assert.deepEqual(event.address,{kind:"skill",...origin});
    }
  }
  const queue=heroVoiceQueue(records.flatMap(d=>d.lines));
  queue.reset("h210");
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  queue.reset("h210",seq);
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  console.log("E1 registry, E2 keys, #24 public projection and E3 silent queue passed");
}
