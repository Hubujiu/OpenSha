import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Independent C18 job keys from edf693c and the assigned page revisions.
const pages=[
  [16203,41638,[16204,16206,16207],[]],
  [3264,24686,[4757],[4758,4759]],
  [1505,37569,[4802,4805],[]],
  [1796,36815,[4674,4676,4679],[4677]],
  [1791,35429,[4680,4683],[4682]],
];
const paths=new Set(),addresses=new Set(),lines=new Set();
for(const [id,rev,initial,derived] of pages){
  const unit="msgs-"+id,key=unit+"-classic";
  const d=JSON.parse(readFileSync(new URL("./deliveries/"+unit+".json",import.meta.url),"utf8"));
  assert.equal(d.version_key,key);
  assert.equal(d.revision,rev);
  assert.equal(d.claim,"claimed-batch-02");
  const ids=initial.concat(derived).map(n=>"sk-"+n);
  const tasks=ids.concat(["intro","death","win"]).map(s=>key+"-"+s);
  assert.deepEqual(d.skills.map(s=>s.skillId),ids);
  const code=readFileSync(d.module,"utf8");
  assert.ok(code.includes(key));
  for(const s of d.skills){
    assert.ok(code.includes(s.skillId));
    assert.equal(s.binding,key+"/"+s.skillId);
    assert.equal(s.derived,derived.includes(Number(s.skillId.slice(3))));
    assert.ok(s.revision>0);
  }
  assert.deepEqual(new Set(d.lines.map(l=>l.work_item)),new Set(tasks));
  for(const l of d.lines){
    const a=l.address;
    assert.equal(a.versionKey,key);
    assert.equal(l.work_item,key+"-"+(a.skillId??a.kind));
    assert.equal(a.kind==="skill",!!a.skillId);
    assert.equal(a.sourceId,({"sk-4758":"sk-4757","sk-4759":"sk-4757","sk-4677":"sk-4679","sk-4682":"sk-4683"})[a.skillId]??(a.skillId?"printed":"hero"));
    assert.equal(l.approved,false);
    assert.ok(l.subtitle.trim()&&l.speaker.trim()&&l.trigger.trim());
    const tuple=[key,a.kind,a.skillId,a.sourceId,a.branchId].join("/");
    assert.ok(!addresses.has(tuple)&&!paths.has(l.planned_path)&&!lines.has(l.subtitle));
    addresses.add(tuple);
    paths.add(l.planned_path);
    lines.add(l.subtitle);
    assert.ok(l.planned_path.startsWith("art/voice/hero/"+unit+"/classic/"));
  }
  const [left,top,right,bottom]=d.portrait.alpha_margins_ltrb;
  assert.ok(left>=31&&top>=47&&right>=31&&bottom>=47);
  for(const digest of Object.values(d.portrait.sha256))assert.match(digest,/^[0-9a-f]{64}$/);
  console.log(key,tasks.length,"jobs",d.lines.length,"scripts",d.lines.filter(l=>l.recording).length,"recordings");
}
assert.equal(lines.size,46);
