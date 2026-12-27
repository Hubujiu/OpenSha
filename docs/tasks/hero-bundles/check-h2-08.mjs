import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {cues as c1189} from "../../../engine/abilities/msgs-1189.ts";
import {cues as c3439} from "../../../engine/abilities/msgs-3439.ts";
import {cues as c3432} from "../../../engine/abilities/msgs-3432.ts";
import {cues as c1637} from "../../../engine/abilities/msgs-1637.ts";
import {cues as c2828} from "../../../engine/abilities/msgs-2828.ts";
import {cues as c4408} from "../../../engine/abilities/msgs-4408.ts";
import {cues as c3024} from "../../../engine/abilities/msgs-3024.ts";
import {cues as c328} from "../../../engine/abilities/msgs-328.ts";
import {cues as c344} from "../../../engine/abilities/msgs-344.ts";

const pages=[
  [1189,"SP关羽",41418,1982,"男",4,[[1237,"武圣",38938,["convert"]],[1239,"单骑",19742,["awaken"]],[1240,"马术",2000,["ride"]],[1243,"怒斩",43079,["free","boost"]]]],
  [3439,"曹昂",38931,6515,"男",4,[[3440,"慷忾",38859,["assist"]]]],
  [3432,"诸葛诞",6526,6508,"男",4,[[3433,"功獒",6527,["grow"]],[3434,"举义",21804,["awaken"]],[3435,"崩坏",6532,["decline"]],[3436,"威重",6531,["draw"]]]],
  [1637,"王朗",37640,2955,"男",3,[[1635,"鼓舌",29206,["compare"]],[1636,"激词",29204,["boost","extra"]]]],
  [2828,"毛玠",38309,5179,"男",3,[[2829,"秉清",43375,["draw","discard","damage"]]]],
  [4408,"阮慧",35841,9380,"女",3,[[4409,"明察",20216,["reveal"]],[4410,"敬重",20217,["mark"]]]],
  [3024,"刘晔",41482,5781,"男",3,[[3027,"破橹",41413,["cart","arm"]],[3028,"筹略",41415,["gift","copy"]]]],
  [328,"王元姬",34642,692,"女",3,[[332,"谦冲",32226,["choose"]],[335,"尚俭",19281,["end"]],[327,"帷幕",29202,["block"]],[334,"明哲",29241,["draw"]]]],
  [344,"羊徽瑜",37605,728,"女",3,[[345,"弘仪",25851,["mark","red","black"]],[348,"劝封",25852,["inherit","rescue"]]]],
];
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const records=[],paths=new Set(),subtitles=new Set(),jobs=new Set();
const cues=[c1189,c3439,c3432,c1637,c2828,c4408,c3024,c328,c344].flatMap(Object.values);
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
  assert.equal(d.claim,"claimed-batch-08");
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
    assert.equal(s.derived,[1240,1243,3435,3436,327,334].includes(n));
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
  if(id===2828)assert.equal(d.excluded_jobs[0].work_item,versionKey+"-sk-2830");
  if(process.argv.includes("--replayed")){
    const file=".nsh/h208/"+versionKey+".json";
    assert.deepEqual(JSON.parse(readFileSync(file,"utf8")),match);
  }
  records.push(d);
}
assert.equal(cues.length,31);
assert.equal(jobs.size,49);
assert.equal(paths.size,58);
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
      const [plain]=publicVoiceEvents("h208",[e]);
      assert.equal(plain.address,undefined);
      const [event]=publicVoiceEvents("h208",[{...e,origin}]);
      assert.deepEqual(event,{matchId:"h208",seq,committed:true,visibility:"public",address});
      projected.push(event);
    }
  }
  for(const d of records){
    const match=d.acceptance.identity.match;
    for(const {at,seq,...origin} of match.events){
      const name=d.skills.find(k=>k.skillId===origin.skillId).name;
      const [event]=publicVoiceEvents("h208",[{type:"skill",actor:match.owner,name,seq,origin}]);
      assert.deepEqual(event.address,{kind:"skill",...origin});
    }
  }
  const queue=heroVoiceQueue(records.flatMap(d=>d.lines));
  queue.reset("h208");
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  queue.reset("h208",seq);
  queue.observe(projected);
  assert.equal(queue.take(),undefined);
  console.log("E1 registry, E2 keys, #24 public projection and E3 silent queue passed");
}
