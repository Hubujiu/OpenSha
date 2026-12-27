import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const rows=[
  [14010,36063,4,4,[14023,14024,14025,14026,14027],"qiLiuHong"],
  [13955,36064,3,4,[13957,13958],"qiSunJian"],
  [13959,36065,4,4,[13960,13961,13962,14095],"qiCaoCao"],
  [14011,36066,3,3,[14020,14021],"qiWangYun"],
  [16493,40102,4,4,[16518,16519],"yuanLuBu"],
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
  assert.ok(d.art.marginsLTRB.every((n,i)=>n>=(i%2?47:31)));
  for(const hash of [d.art.referenceSha256,d.art.localCandidateSHA256])assert.match(hash,/^[a-f0-9]{64}$/);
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
console.log(rows.length+" exact version bindings, "+orders+" work orders, "+unique.size+" voice addresses");
