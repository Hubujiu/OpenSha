import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {inspect} from "./inspect.mjs";
import {build,definitions} from "./build.mjs";
import {checkOrigins,checkPage,lookup,root} from "./index.mjs";
import {evidence} from "./evidence.mjs";
import {render} from "./render.mjs";
import {createHash} from "node:crypto";
import {html} from "./html.mjs";
import {atlas} from "./atlas.mjs";
import {labels,readObservations,summarize} from "./observations.mjs";
import {collect} from "./observe.mjs";
import {materials,readVersions,readSources,checkPath} from "./materials.mjs";

const scan=inspect(root), map=build(scan);
map.observations=readObservations(root,map);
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
  const t=map.totals;
  assert.deepEqual([t.origins,t.isolatedOrigins,t.publicOrigins,t.silentOrigins],[193,13,179,13]);
  const isolated=map.origins.filter(o=>skill(o.skill).pool==="isolated");
  assert.equal(new Set(isolated.map(o=>o.skill)).size,12);
  assert.deepEqual(isolated.filter(o=>o.skill.endsWith("/sk-3488")).map(o=>o.step),[1,2]);
  assert.deepEqual(isolated.filter(o=>o.sourceId==="-").map(o=>skill(o.skill).name),["怀子"]);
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

test("branch execution and reverse links cover all 367 selectors without sibling leakage",()=>{
  const branches=map.effects.flatMap(e=>e.branches);
  const selectors=Object.entries(scan.effects).flatMap(([kind,e])=>(e.cases??[]).map(v=>kind+"."+v));
  assert.equal(branches.length,367);
  assert.deepEqual(branches.map(b=>b.ref).sort(),selectors.sort());
  const incoming=new Map(),uses=new Map(),absent=new Map();
  const add=(index,key,source)=>{
    if(!index.has(key))index.set(key,new Set());
    index.get(key).add(source);
  };
  const edges=(index,from,to)=>{
    for(const ref of to){
      assert(Object.hasOwn(map.byEffect,ref),from+" → "+ref);
      add(index,ref,from);
      add(index,ref.split(".")[0],from);
    }
  };
  let total=0;
  for(const b of branches){
    const result=lookup(map,"effect",b.ref);
    assert.deepEqual(result.branches,[b],b.ref);
    const shapes=effect(b.ref.split(".")[0]).shapes;
    assert.deepEqual(b.shapeIds,shapes.flatMap((s,i)=>s.selectors.includes(b.value)?[i+1]:[]),b.ref);
    assert.deepEqual(result.shapes,b.shapeIds.map(n=>shapes[n-1]),b.ref);
    assert(result.shapes.length&&result.shapes.every(s=>s.selectors.includes(b.value)),b.ref);
    assert(!Object.hasOwn(result,"omitted"),b.ref);
    assert(result.detail.trim()&&result.capabilities.length&&b.sources.length,b.ref);
    for(const key of ["detail","capabilities","continuations"])assert.deepEqual(result[key],b[key],b.ref);
    assert.deepEqual(Object.keys(result.locations),b.sources,b.ref);
    for(const id of b.capabilities){
      assert(Object.hasOwn(map.byCapability,id),b.ref+" "+id);
      add(uses,id,b.ref);
    }
    edges(incoming,b.ref,b.continuations);
    total+=b.continuations.length;
  }
  assert.equal(map.totals.branchEdges,total);
  assert.equal(lookup(map,"effect","pilot.answer").shapes.length,1);
  assert.equal(lookup(map,"effect","bus.open").shapes[0].fields.frame,"BusFrame");
  for(const e of map.effects)if(e.omitted){
    for(const cap of e.omitted.capabilities)assert(map.byCapability[cap].omitted.includes(e.kind));
    for(const n of e.omitted.shapeIds)assert(Object.hasOwn(e.shapes[n-1].fields,e.field.split(".")[0]+"?"));
  }
  for(const e of map.effects)if(e.omitted)edges(absent,e.kind,e.omitted.continuations);
  const exact=(list,index,key)=>assert.deepEqual(list.toSorted(),[...(index.get(key)??[])].sort(),key);
  for(const [ref,links] of Object.entries(map.byEffect)){
    exact(links.continuedByBranch,incoming,ref);
    exact(links.continuedByOmission,absent,ref);
  }
  for(const [id,links] of Object.entries(map.byCapability))exact(links.branches,uses,id);
});

test("branch lookup separates sealed cards, synchronous payment and queued recovery",()=>{
  const find=ref=>lookup(map,"effect",ref);
  const owner=find("qianCompare.owner"),peer=find("qianCompare.peer");
  assert.deepEqual(owner.continuations,["qianCompare.peer"]);
  assert.deepEqual(peer.continuations,["discard"]);
  assert(!owner.capabilities.includes("reveal")&&peer.capabilities.includes("reveal"));
  assert.deepEqual(peer.links.continuedByBranch,["qianCompare.owner"]);
  assert(!find("discard").links.continuedByBranch.includes("qianCompare.owner"));
  const answer=find("pilot.answer");
  assert.deepEqual(answer.continuations.toSorted(),["payment","pilot.reward","seizure","take"]);
  assert(answer.locations["payment.payment"]&&answer.locations["seizure.wonClash"]);
  assert(find("ability.比点").continuations.includes("payment"));
  assert(find("slots.献装").continuations.includes("bus.open"));
  const draw=find("dz.draw"),heal=find("dz.heal");
  assert.deepEqual(draw.continuations,["loseMaxHp"]);
  assert.deepEqual(heal.continuations,["heal","loseMaxHp"]);
  assert(draw.capabilities.includes("draw")&&!draw.capabilities.includes("heal"));
  assert(heal.capabilities.includes("heal")&&!heal.capabilities.includes("draw"));
});

test("omitted selectors keep the injury entry and declined loyalty off the named branches",()=>{
  assert.equal(map.totals.omitted,2);
  assert.deepEqual(map.effects.filter(e=>e.omitted).map(e=>e.kind).sort(),["afterDamage","loyalty"]);
  const start=lookup(map,"effect","afterDamage").omitted;
  const pass=lookup(map,"effect","loyalty").omitted;
  assert(start.sources.includes("skills.afterDamage"));
  for(const b of effect("afterDamage").branches){
    assert(start.continuations.includes(b.ref),b.ref);
    assert.deepEqual(map.byEffect[b.ref].continuedByOmission,["afterDamage"]);
    assert(!b.continuations.some(c=>c.startsWith("afterDamage.")),b.ref);
  }
  assert(pass.sources.includes("loyalty-window.resolveLoyalty"));
  assert.deepEqual(pass.continuations,[]);
  assert(pass.capabilities.includes("expire")&&!pass.capabilities.includes("gain"));
  invalid(d=>d.omitted.pop(),/Omitted selectors/);
  invalid(d=>d.branches.pop(),/Branch inventory/);
  invalid(d=>d.branches[0][3]="bus.unknown",/successor bus.unknown/);
});

test("the material ledger preserves every fixed identity, type and numbered clause",()=>{
  const {versions,totals:t,paths,snapshot}=map.materials;
  assert.match(snapshot,/^[0-9a-f]{64}$/);
  assert.deepEqual([t.versions,t.available,t.owners,t.paths,t.clauses,t.derived,t.historical],
    [2648,2647,697,2129,4905,180,643]);
  assert.deepEqual(["included","reference","unlinked"].map(k=>versions.filter(v=>v.inclusion===k).length),
    [2614,26,8]);
  assert.deepEqual([t.product,t.isolated,t.offline,t.unbound,t.unknown],[136,12,23,2488,1]);
  assert.deepEqual([t.verified,t.verifiedProduct,t.parallel,t.draft,t.unresolved],[2494,134,85,68,16]);
  assert.equal(new Set(versions.map(v=>v.id)).size,t.versions);
  assert.equal(new Set(versions.filter(v=>v.skill).map(v=>v.skill)).size,t.product+t.isolated);
  assert.equal(versions.filter(v=>v.unresolved).length,10);
  let count=0;
  for(const v of versions){
    assert.equal(v.draft.hints.length,v.clauses,v.id);
    if(!v.path)continue;
    const p=paths[v.path],missing=v.unresolved??[];
    assert.deepEqual([...new Set(p.steps.map(s=>s.p)),...missing].sort((a,b)=>a-b),
      Array.from({length:v.clauses},(_,i)=>i+1),v.id);
    for(const s of p.steps){
      assert.equal(!s.caps.length,Boolean(s.reason),v.id);
      count++;
    }
    if(v.skill)assert.equal(skill(v.skill).name,v.name,v.id);
    if(v.offline)assert(!v.skill,v.id);
  }
  assert.equal(count,t.steps);
});

test("the offline atlas reader rejects other input before evaluating any page or loading a worktree",async()=>{
  await assert.rejects(atlas("not-a-checkout",import.meta.filename),/Unexpected atlas bytes/);
});

test("Pei Xiu's live public trace allows a third divisor draw in one turn",async()=>{
  const {atlasAt}=await import("../../tests/atlas-pilot.ts");
  const {perspective}=await import("../../engine/index.ts");
  const {state}=atlasAt(13,41);
  const events=perspective(state,4).events;
  const draws=[];
  for(const [i,e] of events.entries()){
    if(e.turn!==3||e.actor!==3||e.type!=="skill"||e.origin?.skillId!=="sk-4369")continue;
    assert.equal(e.origin.versionKey,"msgs-4367-classic");
    const next=events[i+1];
    assert.equal(next.type,"draw");
    assert.equal(next.actor,e.actor);
    assert.equal(next.turn,e.turn);
    draws.push([e.origin.branchId,next.amount]);
  }
  assert.deepEqual(draws,[["divisor",1],["both",1],["divisor",1]]);
  assert.match(skill("msgs-4367-classic/sk-4369").cost,/主线未设此上限/);
});

test("a broad identity tag cannot turn a card replacement into a hero change",()=>{
  const {versions,paths,byCapability,byDemand}=map.materials;
  const v=versions[1073];
  assert.equal(v.name,"固势");
  assert.deepEqual(v.unresolved,[1,2]);
  assert.deepEqual(paths[v.path].steps,[]);
  assert(byDemand["character.transform"].uses.some(u=>u.line===v.line));
  assert(!Object.values(byCapability).flat().some(u=>u.line===v.line));
  assert.throws(()=>checkPath(paths[v.path],{...v,unresolved:[1]}),/Incomplete clause/);
  assert.throws(()=>checkPath(paths[v.path],{...v,provenance:"atlas"}),/No clause evidence/);
  assert(paths[versions[1072].path].steps.some(s=>s.op.includes("替换")));
});

test("atlas display aliases keep mode, release and owner distinct",()=>{
  const {versions}=map.materials;
  const names=versions.filter(v=>v.atlasAlias);
  assert.equal(names.length,14);
  assert(names.every(v=>!v.historical));
  assert.deepEqual(lookup(map,"material","擅政").filter(v=>v.atlasAlias).map(v=>[v.line,v.name,v.version]),
    [[850,"奢权","巅峰2"],[851,"奢权","经典"]]);
  assert.equal(versions[1459].ruleFingerprint,versions[1460].ruleFingerprint);
  assert.deepEqual(versions[1459].atlasAlias,{name:"尽瘁",version:"巅峰"});
  assert.equal(versions[1460].atlasAlias,undefined);
  assert(!versions[11].atlasAlias);
  assert.equal(versions[10].atlasAlias.name,"灭吴");
});

test("material, runtime and draft queries preserve multiple meanings and unbound versions",()=>{
  const query=k=>lookup(map,"material",k);
  const [unknown]=query("16786@37845");
  assert.equal(unknown.name,"窥目");
  assert.equal(unknown.execution,null);
  assert.equal(unknown.skill,undefined);
  assert.equal(unknown.provenance,"unavailable");
  assert.deepEqual(query(unknown.id),query("#"+unknown.line));
  assert.equal(query("1168@20127").length,2);
  assert.equal(query("制衡").length,10);
  assert.equal(query("msgs-4367-classic/sk-4369")[0].provenance,"parallel");
  const offline=lookup(map,"program","501059");
  assert.equal(offline[0].id,undefined);
  assert.equal(query(offline[0].materialId)[0].offline,offline[0].skillKey);
  assert.throws(()=>lookup(map,"skill",offline[0].skillKey),/No exact entry/);
  assert.equal(lookup(map,"program","1000004").length,2);
  assert.equal(lookup(map,"program","103")[0].scope,"lab");
  assert.throws(()=>query("16786@37844"),/No exact entry/);
  assert.throws(()=>lookup(map,"program","1000004x"),/No exact entry/);
});

test("version/step indices and draft demand positions round-trip independently",()=>{
  const {versions,byDemand,byCapability,paths,totals}=map.materials;
  assert.equal(Object.keys(byDemand).length,119);
  assert.deepEqual(Object.keys(byDemand).filter(k=>!byDemand[k].capabilities.length),
    ["card.introduce","card.remove","health.set"]);
  const demands={},caps={};
  for(const {line,draft,path} of versions){
    for(const {tag,positions} of draft.needs)(demands[tag]??=[]).push({line,positions});
    if(path)paths[path].steps.forEach((s,i)=>{
      for(const cap of s.caps)(caps[cap]??=[]).push({line,step:i+1});
    });
  }
  let positions=0;
  for(const [key,record] of Object.entries(byDemand)){
    assert.deepEqual(demands[key],record.uses,key);
    const result=lookup(map,"demand",key);
    for(const u of result.uses){
      assert.equal(versions[u.line-1].id,u.id);
      positions+=u.positions.length;
    }
    for(const cap of record.capabilities)
      assert(lookup(map,"capability",cap).demands.some(d=>d.tag===key),key);
  }
  assert.deepEqual(caps,byCapability);
  assert.equal(positions,15036);
  assert.equal(positions,totals.positions);
  assert.throws(()=>lookup(map,"demand","constructor"),/Unknown material demand/);
});

test("reject missing steps, misplaced evidence and unsupported capability guesses",()=>{
  const {paths,versions}=map.materials,rows=readVersions(),sources=readSources();
  const first=rows[0].path;
  assert.throws(()=>materials(map,rows,{...paths,[first]:undefined},sources),/Missing semantic path/);
  assert.throws(()=>materials(map,rows,paths,[{...sources[0],id:rows[1].id},...sources.slice(1)]),/override/);
  assert.throws(()=>materials(map,rows,paths,[{...sources[0],path:"x"},...sources.slice(1)]),/Source path/);
  const v=versions.find(x=>x.clauses>1&&x.provenance==="revision");
  function reject(change,re){
    const p=structuredClone(paths[v.path]);
    change(p);
    assert.throws(()=>checkPath(p,v),re);
  }
  reject(p=>p.steps.reverse(),/Clause order/);
  reject(p=>p.steps=p.steps.filter(s=>s.p!==1),/Incomplete clause coverage/);
  reject(p=>p.steps[0]={p:1,cond:"",op:"捏造能力",caps:["unknown"]},/Unknown or duplicate/);
  reject(p=>p.steps[0].op="按规则处理",/Invalid action text/);
  reject(p=>p.steps[0]={p:1,cond:"",op:"未说明",caps:[]},/biligame/);
});

test("offline report embeds only data and the single authorized script",()=>{
  const value="</script><script>alert(1)</script>&'$&$1\u2028\u2029";
  const body=html({text:value},value);
  const scripts=[...body.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,2);
  assert.match(scripts[0][1],/application\/json/);
  assert.deepEqual(JSON.parse(scripts[0][2]),{text:value});
  const digest=createHash("sha256").update(scripts[1][2]).digest("base64");
  assert(body.includes("default-src 'none'"));
  assert(body.includes("script-src 'sha256-"+digest+"'"));
  assert(!body.includes(value));
});

test("runtime evidence separates observed, omitted, indirect and dormant paths",()=>{
  const show=ref=>lookup(map,"effect",ref);
  const {effects,origins}=labels(map);
  assert.equal(new Set(effects).size,158+367+2);
  assert.equal(origins.length,179);
  assert.deepEqual(show("loyalty.?").continuations,[]);
  assert(show("afterDamage.?").continuations.includes("h4b2.offerYin"));
  assert.throws(()=>show("pilot.?"),/Unknown omitted/);
  const stale=render({...map,observations:undefined});
  assert.match(stale["observations.md"],/node tools\/p0\/observe.mjs write/);
  assert.doesNotMatch(stale["observations.md"],/366\/367/);
  // A different source fingerprint intentionally hides the snapshot. The
  // link checks above still run in that case, including the rerun page.
  const obs=map.observations;
  if(!obs)return;
  assert.deepEqual(obs.totals,{tests:1067,kinds:158,branches:366,omitted:2,origins:179});
  assert.deepEqual(Object.entries(obs.byEffect).filter(([,ids])=>!ids.length).map(([k])=>k),["h4a.draw"]);
  for(const ref of ["dz.draw","guan.clear","mouCao.reduce","h4b2.rewardDraw","sunLiu.gui","h207.loot","han.skipSupply"])
    assert(show(ref).observed.some(s=>s.startsWith("tests/p0-")),ref);
  assert(show("loyalty.?").observed.length&&show("afterDamage.?").observed.length);
  assert.deepEqual(show("h4a.draw").observed,[]);
  const [jingce]=lookup(map,"skill","msgs-2846-classic/sk-2847");
  assert(jingce.origins.find(o=>o.branchId==="draw").observed.some(t=>t.includes("精策")));
  const [silent]=lookup(map,"skill","msgs-2213-classic/sk-2242");
  assert.equal(silent.origins[0].observed,undefined);
});

test("runtime collector keeps application observations inside a single passing test",()=>{
  const sample={effects:["x","x.a"],origins:["s/printed/b"]};
  const start=' info js @@P0BEGIN@@["x.test.ts","A"]@@END@@';
  const app=" info js @@P0CHILD@@E1@@END@@";
  const end=' info js @@P0@@["x.test.ts","A",[0],[0],[]]@@END@@';
  const trace=(...lines)=>collect(lines.join("\n"),sample);
  assert.deepEqual(trace(app,start,end),[["x.test.ts / A",["x"],["s/printed/b"]]]);
  assert.deepEqual(trace(start,app,app,end),[["x.test.ts / A",["x","x.a"],["s/printed/b"]]]);
  assert.throws(()=>trace(start,start,end),/Overlapping/);
  assert.throws(()=>trace(start),/Unfinished/);
  assert.throws(()=>trace(start,app.replace("E1","E2"),end),/Unknown observation/);
  assert.throws(()=>trace(start,end.replace('"A"','"B"')),/Misattributed/);
  assert.throws(()=>trace(start,end,start,end),/Duplicate/);
  const head={tests:1},row=["x.test.ts / A",["dz.draw"],[]];
  assert.throws(()=>summarize(map,head,[row]),/Branch without parent/);
  const xml='<testsuites tests="1"><testcase classname="x.test.ts" name="B"/></testsuites>';
  assert.throws(()=>summarize(map,head,[row],xml),/identities differ/);
});
