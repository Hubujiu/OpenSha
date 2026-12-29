import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {inspect} from "./inspect.mjs";
import {build,definitions} from "./build.mjs";
import {checkOrigins,checkPage,lookup,root} from "./index.mjs";
import {evidence} from "./evidence.mjs";
import {render} from "./render.mjs";

const scan=inspect(root), map=build(scan);
const skill=id=>map.skills.find(s=>s.id===id);
const jobs=ref=>map.byEffect[ref].steps.map(s=>s.skill);
const effect=k=>map.effects.find(e=>e.kind===k);
const invalid=(mutate,reason)=>{
  const data=structuredClone(definitions);
  mutate(data);
  assert.throws(()=>build(scan,data),reason);
};

test("separate all product versions, additional learned keys, laboratory and isolated bindings",()=>{
  const n=map.totals;
  assert.deepEqual([n.base,n.extension,n.productVersions,n.productPrinted,n.productAcquired,n.productSkills],[25,54,79,133,3,136]);
  assert.equal(n.skills,294);
  assert.equal(map.skills.filter(s=>s.pool==="isolated").length,12);
  assert.equal(map.skills.filter(s=>s.pool==="probe"&&s.acquired).length,9);
  assert.equal(map.heroes.filter(h=>h.pool==="isolated").length,6);
  assert.equal(map.heroes.filter(h=>h.pool==="probe").length,60);
  assert.equal(map.heroes.filter(h=>h.pool==="trial").length,8);
  assert.deepEqual(lookup(map,"skill","马术").map(s=>s.id).sort(),[
    "mashu","msgs-1541-classic/sk-1539","msgs-1556-classic/sk-4778","msgs-2200-classic/sk-2201","msgs-3521-classic/sk-3522"]);
  assert.equal(skill("mashu").owners.length,2);
  assert.equal(skill("jizhi").route,"dsl");
  assert.equal(skill("rejizhi").route,"native");
  assert.deepEqual(lookup(map,"hero","msgs-3120-classic")[0].acquired,["msgs-3120-classic/sk-3123"]);
  assert.throws(()=>lookup(map,"skill","sk-00"),/No exact entry/);
});

test("all paths and typed branch sites close in both directions",()=>{
  assert.deepEqual([map.totals.effects,map.totals.scheduler,map.totals.resolver,map.totals.cases],[158,7,151,367]);
  const {shapes,directShapes,factoryShapes}=map.totals;
  assert.deepEqual([shapes,directShapes,factoryShapes],[326,300,35]);
  for(const e of map.effects) {
    const sites=e.shapes.flatMap(s=>s.sites.map(x=>x.factory??x));
    for(const p of e.producers)assert(sites.some(x=>x.file===p.file&&x.line===p.line&&x.end===p.end),e.kind);
  }
  const branches=map.effects.flatMap(e=>e.branches);
  for(const b of branches){
    assert(jobs(b.ref).length,b.ref);
    assert(b.sites.some(s=>s.role==="handler"||s.role==="body"),b.ref+" consumption");
    for(const role of ["type","producer"])assert(b.sites.some(s=>s.role===role),b.ref+" "+role);
  }
  for(const e of map.effects) {
    assert(Object.values(map.byEffect[e.kind]).some(links=>links.length),e.kind);
    for(const x of map.byEffect[e.kind].steps) {
      assert(x.refs.every(ref=>skill(x.skill).steps[x.step-1].effects.includes(ref)));
    }
  }
  for (const s of map.skills)for (const step of s.steps){
    for(const key of step.effects)assert(map.byEffect[key].steps.some(x=>x.skill===s.id&&x.step===step.index),s.id+" "+key);
    for(const key of step.capabilities)assert(map.byCapability[key].steps.some(x=>x.skill===s.id&&x.step===step.index),s.id+" "+key);
  }
  assert.equal(effect("bus").field,"frame.op");
  assert.equal(effect("loyalty").field,"choice.kind");
  assert.equal(effect("afterDamage").field,"reaction");
  assert.equal(effect("matching").field,"skill");
  assert.equal(effect("target").dispatch.calls[0].call,"beginTarget");
  assert(map.byEffect["h4a.draw"].steps.every(s=>s.dormant));
  for(const [k,source] of [["trait","engine/traits.ts"],["control","engine/abilities/control.ts"]]){
    const sites=effect(k).branches.find(b=>b.value==="应战").sites.filter(s=>s.role==="handler");
    assert(sites.length&&sites.every(s=>s.file===source));
  }
});

test("indirect dispatch uses a checked range in the corresponding function",()=>{
  const bodies=ref=>lookup(map,"effect",ref).branches[0].sites.filter(s=>s.role==="body");
  assert.equal(map.totals.indirect,22);
  assert.equal(bodies("privateCompare.peer")[0].symbol,"h2-yang-compare.compareStep");
  assert.equal(bodies("qianCompare.peer")[0].symbol,"h2-qian.qianStep");
  assert.match(bodies("sun.patient")[0].detail,/摸 2/);
  assert.match(bodies("sun.self")[0].detail,/摸 1/);
  assert.match(bodies("forecast.大雾")[0].detail,/fog/);
  invalid(d=>d.indirect.pop(),/Indirect branches/);
  invalid(d=>d.indirect[0][1]="game.begin",/Wrong dispatch target/);
  invalid(d=>d.indirect[0][2]="unknownSnippet",/body anchor/);
  invalid(d=>d.shared[0][2]="if",/Non-unique/);
});

test("every installed program reaches its own continuations and native operation",()=>{
  const ask=map.rules.filter(r=>r.body.ask);
  assert(ask.length);
  for(const r of ask)for(const ref of ["open","enter","eval","answer","output","return","close"])
    assert(jobs("bus."+ref).includes(r.skill),r.skill+" "+ref);
  assert(map.byEffect["bus.output"].cards.includes("无中生有"));
  assert(!map.byEffect["bus.answer"].cards.includes("无中生有"));
  invalid(d=>{
    const r=d.skills.find(s=>s.id==="jizhi");
    for(const step of r.steps)step[1]=step[1].replace(" bus.return","");
  },/Missing rule path standard\/2 bus.return/);
});

test("shared comparison core keeps separate winners, partial prompts and receipts",()=>{
  assert.deepEqual(jobs("privateCompare.peer"),["msgs-3664-classic/sk-3668"]);
  assert.deepEqual(jobs("qianCompare.peer"),["msgs-12848-classic/sk-12853"]);
  assert.match(lookup(map,"effect","privateCompare.peer").links.steps[0].detail,/密封/);
  assert.equal(lookup(map,"effect","privateCompare.peer").branches.length,1);
  assert.throws(()=>lookup(map,"effect","privateCompare.offer"),/Unknown Effect/);
  const batch=skill("msgs-13676-classic/sk-13704");
  assert.match(batch.guard,/初始欠弃恰好 1/);
  assert.match(batch.steps[1].detail,/多张批次的最后一张不能单独触发/);
  assert.deepEqual(batch.steps[1].effects,[]); // discard action, not the discard job
  assert(batch.steps[2].sources.includes("qing-closing.qingAnswer"));
});

test("event origins, grant parents, variant subscriptions and exclusions",()=>{
  checkOrigins(map);
  for(const [parent,child,origin] of [["3120-classic/sk-3122","3120-classic/sk-3123","sk-3122"],
    ["3004-classic/sk-3642","3004-classic/sk-3007","derived"],["263-classic/sk-265","263-classic/sk-273","sk-265"]]) {
    const id="msgs-"+child;
    assert(map.grants.some(g=>g.from==="msgs-"+parent&&g.to===id&&g.via==="spent"));
    assert(skill(id).acquired&&map.origins.some(o=>o.skill===id&&o.sourceId===origin));
  }
  assert(!map.grants.some(g=>g.via==="mask"&&["hujia","jijiang","jiuyuan"].includes(g.to)));
  assert(map.grants.some(g=>g.from==="hunzi"&&g.to==="reyingzi"));
  assert(map.grants.some(g=>g.from==="hunzi"&&g.to==="gzyinghun"));
  assert(!map.grants.some(g=>g.from==="hunzi"&&g.to==="yingzi"));
  const ce=lookup(map,"hero","probe/孙策")[0];
  assert.deepEqual(ce.acquired,["reyingzi","gzyinghun"]);
  assert(ce.skills.some(s=>s.id==="gzyinghun"&&s.owners.includes("probe/孙坚")));
  assert(lookup(map,"hero","probe/司马懿·神")[0].acquired.includes("wansha"));
  assert(lookup(map,"hero","probe/吕布·神")[0].acquired.includes("wushuang"));
  const cap=skill("msgs-2762-classic/sk-2773");
  assert(cap.steps.some(s=>s.sources.includes("rules.turnLimit")&&s.capabilities.includes("limit")));
  assert(map.origins.some(o=>o.skill===cap.id&&o.sourceId==="-"&&o.step===2));
  assert.equal(map.grants.filter(g=>g.via==="talent").length,14);
  assert.equal(skill("msgs-13406-classic/sk-13408").route,"hybrid");
  for (const offset of [200,400]){
    const copy=map.rules.find(r=>r.id===7+offset);
    assert.equal(copy.copiedFrom,7);
    assert(copy.requireAll.some(g=>g.marked?.n===6+offset));
    assert(copy.requireAll.some(g=>g.hasSkill?.name==="英姿"));
  }
  const altered=structuredClone(map);
  altered.origins[0].branchId="not-a-real-branch";
  assert.throws(()=>checkOrigins(altered),/Missing origin evidence/);
});

test("all standard faces, DSL declarations and custom behaviour stay distinguishable",()=>{
  assert.equal(map.totals.faces,45);
  assert.equal(map.cards.flatMap(c=>c.ids).length,162);
  assert.equal(lookup(map,"card","draw")[0].ids.length,0);
  assert.equal(lookup(map,"card","无中生有")[0].behaviour,"program");
  assert.equal(map.rules.find(r=>r.id===5).card,"无中生有");
  assert.deepEqual([map.timings.length,map.queries.length,map.language.Operation.length],[48,34,10]);
  assert.equal(map.language.Operation.find(r=>r.key==="mark").effects.length,0);
  assert.deepEqual(map.language.Operation.find(r=>r.key==="takeJudgement").effects,["gain"]);
  assert.equal(lookup(map,"query","@damage")[0].bounds,"0…255");
  assert.equal(lookup(map,"mode","烽火").length,1);
});

test("reject partial or invented entries even when a namesake or a total survives",()=>{
  invalid(d=>d.skills.splice(d.skills.findIndex(s=>s.id==="msgs-1556-classic/sk-4778"),1),/Skill inventory missing.*sk-4778/);
  invalid(d=>d.skills.push(d.skills[0]),/Skill duplicate/);
  invalid(d=>d.skills[0].steps[0][0]="zones.fake",/source zones.fake/);
  invalid(d=>d.skills[0].steps[0][1]="bus.bad",/Effect bus.bad/);
  invalid(d=>d.skills[0].steps[0][2]="invented",/capability invented/);
  invalid(d=>d.skills[0].write="p.unknown",/write p.unknown/);
  invalid(d=>d.skills[0].cost="",/Missing detail/);
  invalid(d=>d.origins.find(o=>o[2]==="sk-265")[2]="sk-3122",/Invalid event origin/);
  invalid(d=>d.effectGroups["比赛模式"].pop(),/Effect kinds missing/);
  invalid(d=>d.axes.pop(),/Additional literal fields/);
  invalid(d=>d.queries.pop(),/Queries missing/);
  invalid(d=>d.cardPaths[0][0]="杀 火杀",/Card names missing/);
  invalid(d=>d.skills.find(s=>s.id==="yingzi").rules=[6],/Unmapped installed rule 7/);
});

test("evidence requires a passing complete suite and exact tokens including versions",()=>{
  const names=map.skills.map(s=>"["+s.id+"] "+s.name);
  const xml=items=>'<testsuites tests="'+items.length+'">'+items.map(name=>
    '<testcase classname="tests/example.test.ts" name="'+name+'"/>').join("")+'</testsuites>';
  const valid=xml(names);
  assert.equal(evidence(valid,map.skills).matchedSkills,map.skills.length);
  assert.throws(()=>evidence(valid.replace("sk-264]","sk-2649]"),map.skills),/sk-264 /);
  assert.throws(()=>evidence(valid.replace("msgs-263-classic/sk-264]","msgs-264-classic/sk-264]"),map.skills),/sk-264 /);
  assert.throws(()=>evidence(valid.replace('tests="294"','tests="295"'),map.skills),/Incomplete/);
  assert.throws(()=>evidence(valid.replace("</testsuites>","<skipped/></testsuites>"),map.skills),/passing suite/);
});

test("draft keys resolve one current program without changing the execution index",()=>{
  for(const item of map.reference.skills){
    const [s,...others]=lookup(map,"skill",item.skillKey);
    assert.equal(others.length,0);
    assert.equal(s.id,item.id);
    assert.equal(s.reference.materialId,item.materialId);
    for(const key of s.boundary?.sources??[])assert(s.locations[key]);
  }
  assert.match(skill("lijian").boundary.detail,/决斗/);
  assert(skill("yiji").boundary.sources.includes("view.perspective"));
  invalid(d=>d.baseDifferences.push(d.baseDifferences[0]),/Invalid boundary/);
  invalid(d=>d.extensionDifferences[0][1]="unverified.symbol",/boundary source/);
});

test("pages are portable, anchors exist and drift fails closed",()=>{
  const pages=render(map);
  pages["tests.md"]=readFileSync(join(root,"docs/p0/tests.md"),"utf8");
  const anchors=Object.fromEntries(Object.entries(pages).map(([key,text])=>
    [key,new Set(Array.from(text.matchAll(/<a id="([^"]+)">/g),m=>m[1]))]));
  for(const [file,text] of Object.entries(pages)){
    assert(!text.includes(root),"Absolute path "+file);
    assert(!text.includes("[object Object]"),file);
    const ids=[...text.matchAll(/<a id="([^"]+)">/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length,"Duplicate anchors "+file);
    for(const [,target,hash] of text.matchAll(/\]\(([^#)\n]*)(?:#([^)\n]+))?\)/g)){
      if(target.startsWith("https://github.com/Hubujiu/OpenSha/blob/"+map.reference.commit+"/"))continue;
      if(target.startsWith("../../")){
        assert(existsSync(join(root,target.slice(6))),target);
      }else{
        const dest=pages[target||file];
        assert(dest,"Missing page "+target);
        if(hash)assert(anchors[target||file].has(hash),"Missing "+target+"#"+hash);
      }
    }
  }
  assert.throws(()=>checkPage("example","one\ntwo","one\nthree"),/line 2/);
});
