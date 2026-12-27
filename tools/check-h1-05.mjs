import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {h1Trials} from "../engine/abilities/h1-05.ts";
const rows=[
  [16328,36403,9,9,[16319,16329,16331],"baiWuChang",[36385,37412,36406]],
  [16351,36439,12,12,[16346,16353,16355],"luoSha",[36429,36441,43496]],
  [16322,36394,6,6,[16324,16325,16327],"maMian",[36408,36398,43187]],
];
const unique=new Set();
let orders=0;
for(const [id,revision,hp,maxHp,ids,symbol,revisions] of rows){
  const unit="msgs-"+id,versionKey=unit+"-classic";
  const d=JSON.parse(readFileSync("docs/tasks/hero-bundles/deliveries/"+unit+".json"));
  const m=(await import("../engine/abilities/"+unit+".ts"))[symbol];
  assert.deepEqual([d.unit_key,d.versionKey,d.revision,d.hp,d.maxHp],[unit,versionKey,revision,hp,maxHp]);
  assert.equal(m.versionKey,versionKey);
  const skills=ids.map(n=>"sk-"+n);
  assert.deepEqual(d.skills.map(s=>s.skillId),skills);
  assert.deepEqual(m.skillIds,skills);
  assert.equal(d.approved,false);
  assert.match(d.art.handoffSha256,/^[a-f0-9]{64}$/);
  assert.equal(d.integrated,"待制作");
  assert.equal(d.claim,"34b3694eadc899cc9d4924f8332472a100f0777f");
  assert.equal(d.handoff,"841fb458191023460e47ecfea16c640baaaeba5b");
  assert.equal(d.sex,id===16351?"女":"男");
  assert.equal(m.revision,revision);
  assert.match(d.evidenceCommit,/^[a-f0-9]{40}$/);
  assert.deepEqual(d.skills.map(x=>x.revision),revisions);
  assert.ok(d.history && d.historyKind && !d.legacyName);
  for(const file of [d.module,d.test,d.proof])assert.ok(readFileSync(file).length);
  const trial=h1Trials.find(t=>t.versionKey===versionKey);
  assert.deepEqual([d.mode,d.stage,revision],[trial.mode,trial.stage,trial.revision]);
  assert.deepEqual([m.mode,m.stage,m.hp,m.maxHp],[d.mode,d.stage,hp,maxHp]);
  assert.deepEqual(trial.skills.map(([key,title])=>[key,title]),d.skills.map(s=>[s.skillId,s.title]));
  const branches=new Set(trial.skills.flatMap(([key,,bs])=>bs.map(b=>key+"/"+b)));
  const required=new Set([...skills,"intro","win","death","draw","loss"]);
  for(const v of d.voice){
    const {address:a,trigger,subtitle,take,workOrder,approved}=v;
    assert.ok(!("audio" in v));
    if(a.kind==="skill")assert.ok(branches.delete(a.skillId+"/"+a.branchId));
    else assert.equal(a.branchId,"base");
    const source=d.skills.find(s=>s.skillId===a.skillId);
    assert.equal(a.versionKey,versionKey);
    assert.equal(a.sourceId,source?.role??"hero");
    assert.ok(a.kind==="skill"?source:!a.skillId && ["intro","death","win","loss","draw"].includes(a.kind));
    assert.equal(workOrder,versionKey+"-"+(a.skillId??a.kind));
    required.delete(a.skillId??a.kind);
    assert.ok(trigger.trim() && subtitle.trim() && !approved && take===1);
    const token=[a.versionKey,a.sourceId,a.kind,a.skillId,a.branchId,take].join("/");
    assert.ok(!unique.has(token));unique.add(token);
  }
  assert.equal(required.size,0);
  assert.equal(branches.size,0);
  orders+=skills.length+3;
}
assert.equal(unique.size,26);
console.log(rows.length+" exact version bindings, "+orders+" work orders, "+unique.size+" voice addresses");
