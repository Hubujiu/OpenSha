// Run after the eight isolated identity replays. Optionally check against #24.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {mengCue,meng,key1462,mengSkills} from "../../engine/abilities/msgs-1462.ts";
import {identity} from "../../standard/identity.ts";
import {newMatch,encode} from "../../engine/match.ts";
import {restore,encode as save} from "../../.nsh/h1462/engine/match.ts";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const dir="docs/tasks/hero-bundles/";
const d=read(dir+"deliveries/msgs-1462.json"),r=read(dir+"H2-1462-results.json");
assert.deepEqual(read(".nsh/h1462/results.json"),r);
assert.deepEqual([d.version_key,d.hero,d.faction,d.hp,d.revision],[key1462,meng.name,"蜀",4,41796]);
assert.deepEqual(d.skills.map(({name,skillId,revision})=>({name,skillId,revision})),mengSkills);
assert.deepEqual(d.skills.map(s=>s.binding),meng.skills);
assert.deepEqual(d.modes,["身份"]);
assert.equal(d.companion.status,"claimed-deferred-mode");
assert.equal(new Set(d.lines.map(x=>x.work_item)).size,5);
assert.equal(new Set(d.lines.map(x=>x.planned_path)).size,8);
assert.ok(d.lines.every(x=>x.subtitle.trim() && x.approved===false && x.recording===null));
const events=r.games.flatMap(g=>g.events);
for(const x of events){
  const {seq,at,...origin}=x;
  assert.deepEqual(origin,mengCue(x.branchId).origin);
  const l=d.lines.filter(t=>t.address.branchId===x.branchId);
  assert.equal(l.length,1);
  assert.deepEqual(l[0].address,{kind:"skill",...origin});
}
assert.equal(new Set(events.map(x=>x.branchId)).size,5);
const scenario=identity(4);
const legacy=encode(newMatch(scenario,11));
assert.equal(save(restore(scenario,legacy)),legacy);
console.log("1462 receipts, bindings, 8 subtitles and stock draft save round trip passed");
if(process.argv[2]){
  const load=p=>import(pathToFileURL(resolve(process.argv[2],p)).href);
  const {heroRegistry}=await load("engine/hero-registry.ts");
  const {skillKey}=await load("engine/abilities/skill-bundles.ts");
  const {heroVoiceQueue,pilotSpeech}=await load("ui/hero-voice.ts");
  const registry=heroRegistry([{versionKey:key1462,name:d.hero,version:d.version}]);
  assert.equal(registry.get(key1462).name,d.hero);
  assert.equal(registry.legacy("谋孟获"),undefined);
  for(const s of d.skills)assert.equal(skillKey(key1462,s.skillId),s.binding);
  const queue=heroVoiceQueue(d.lines);
  queue.reset("meng");
  queue.observe(d.lines.map((x,i)=>({matchId:"meng",seq:i+1,address:x.address,committed:true,visibility:"public"})));
  assert.equal(queue.take(),undefined);
  const speech=pilotSpeech();
  for(const [general,concealed,origin] of [[meng,true,mengCue("source").origin],[{...meng,versionKey:"msgs-1462-guozhan"},false,mengCue("source").origin],
    [meng,false,{...mengCue("source").origin,sourceId:"other"}],[meng,false,{...mengCue("immune").origin,skillId:"sk-220"}]]){
    speech.reset("meng");
    assert.deepEqual(speech.observe({players:[{general,concealed}],
      events:[{seq:1,type:"skill",actor:0,name:"祸首",origin}]},0),[]);
    assert.equal(speech.take(),undefined);
  }
  console.log("#24 E1/E2 keys, E3 negative projections and unapproved silence passed");
}
