// Check the committed review records against fresh per-version kernel receipts.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {versions} from "../../engine/abilities/h109.ts";
const read=path=>JSON.parse(readFileSync(path,"utf8"));
const titles=new Set(),lines=new Set();
let steps=0,seen=0;
for(const h of versions){
  const key=h.versionKey;
  const d=read("docs/tasks/hero-bundles/deliveries/"+key.replace("-classic","")+".json");
  assert.deepEqual([d.versionKey,d.name,d.revision,d.hp,d.sex,d.faction],[key,h.name,h.revision,h.hp,h.gender,"蜀"]);
  assert.equal(d.maxHp,h.name==="关银屏"?4:h.hp);
  assert.deepEqual(d.trial,read(".nsh/h109/"+key+".json"));
  assert.equal(d.trial.versionKey,key);
  assert.ok(d.trial.events.length && d.history && d.pending && !d.approved && !d.recording.files.length);
  assert.deepEqual(d.targetModes.enabled,[]);
  assert.match(d.art.handoffSha256,/^[a-f0-9]{64}$/);
  steps+=d.trial.steps;
  const tests=readFileSync(d.test,"utf8");
  for(const s of d.skills){
    const id=key+"/"+s.skillId;
    assert.ok(!titles.has(id) && s.cases.length && s.cases.every(t=>t.includes(key+"-"+s.skillId) && tests.includes(t)));
    titles.add(id);
    const fired=d.trial.events.filter(e=>e.skillId===s.skillId);
    assert.equal(s.identityEvent,fired.length>0);
    if(fired.length)seen++;
    assert.equal(d.voice.filter(v=>v.address.skillId===s.skillId && v.address.sourceId===s.role).length,1);
  }
  for(const e of d.trial.events){
    assert.ok(d.skills.some(s=>s.skillId===e.skillId && s.role===e.sourceId));
    assert.deepEqual(d.voice.find(v=>v.address.skillId===e.skillId).address,
      {kind:"skill",versionKey:e.versionKey,sourceId:e.sourceId,skillId:e.skillId,branchId:e.branchId});
  }
  for(const v of d.voice){
    assert.equal(v.address.versionKey,key);
    assert.ok(!v.approved && !v.audio && v.subtitle.trim() && !lines.has(v.subtitle));
    lines.add(v.subtitle);
  }
}
assert.deepEqual([versions.length,titles.size,lines.size],[9,18,63]);
console.log({steps,identitySkills:seen,skills:titles.size,subtitles:lines.size});
