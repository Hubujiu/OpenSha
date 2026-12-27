import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const rows=[
  [16520,40075,4,4,[16522,16524],"yuanTanShiHuai"],
  [16607,40101,4,4,[16608,16657],"yuanGaoShun"],
  [14380,41546,3,3,[14382,14384,14385],"youCuiJun"],
  [14386,41751,3,3,[14388,14405,14406],"youShiTao"],
  [16749,37715,4,4,[16759],"yiLiuBei"],
];
const unique=new Set();
let orders=0;
for(const [id,revision,hp,maxHp,ids,symbol] of rows){
  const unit="msgs-"+id,versionKey=unit+"-classic";
  const d=JSON.parse(readFileSync("docs/tasks/hero-bundles/deliveries/"+unit+".json"));
  const m=(await import("../engine/abilities/"+unit+".ts"))[symbol];
  assert.deepEqual([d.unit_key,d.versionKey,d.revision,d.hp,d.maxHp],[unit,versionKey,revision,hp,maxHp]);
  assert.equal(m.versionKey,versionKey);
  const skills=ids.map(n=>"sk-"+n);
  assert.deepEqual(d.skills.map(s=>s.skillId),skills);
  assert.deepEqual(m.skillIds,skills);
  assert.equal(d.approved,false);
  assert.match(d.art.referenceSha256,/^[a-f0-9]{64}$/);
  assert.equal(d.integrated,"待制作");
  assert.equal(d.claim,"ba716138e0fffd894393f5088e35d06b3e8e9a50");
  assert.equal(d.handoff,"841fb458191023460e47ecfea16c640baaaeba5b");
  if(id===16749)assert.match(d.availability,/爆料/);
  const required=new Set([...skills,"intro","win","death","draw","loss"]);
  for(const {address:a,trigger,subtitle,take,workOrder,approved} of d.voice){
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
  orders+=skills.length+3;
}
assert.equal(unique.size,45);
console.log(rows.length+" exact version bindings, "+orders+" work orders, "+unique.size+" voice addresses");
