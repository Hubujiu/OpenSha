// Pinned crosswalk to PR #229. Its programs and atom backends are evidence
// about that worktree only. Never union its Effect kinds with this engine's.
//
// node tools/p0/reference.mjs write /path/to/229   (or check /path/to/229)
// node tools/p0/reference.mjs check               (no second worktree needed)
//
// reference.jsonl and reference-offline.jsonl each have one row per material
// version. id is the current audit key and is absent on offline rows. skillKey
// always has the numeric owner and skill components, even for legacy generals.
// The revision and fingerprint belong to the skill material, not the general.
// reference-index.jsonl starts with the runtime inventory and lab rules. Each
// following row is one draft Effect with compact structural discriminators.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const commit="c860daa73556290ff75696102af03528f2596817";
const root=fileURLToPath(new URL("../../",import.meta.url));
const data=fileURLToPath(new URL("./data",import.meta.url));
const inputs={
  "ability-inventory.json":"8006a906535b97339b7f0e4164f37d96ce21de9fd4f2296e3b7b3e21a749e1fb",
  "p0/versions.jsonl":"bb09dca4a62afdb168a83c42a50fe50636b190d793372ceab9981974b01d4f80",
  "p0/rule-routes.jsonl":"eb52a88c56de7922b88369d280816e391422ebb78d04cd1bdc82cfbc17450d8a",
  "p0/handlers.jsonl":"5d926dcf33a2f2781ca2a57067ddc91fd5c4975e9f3bd7bf0c396b2dc4b96efe",
  "p0/atom-routes.jsonl":"1939ee222faeefda51626aa6efd8be9f53c3f47af7df0d6d84d3acdc25223d15",
};
const digest=s=>createHash("sha256").update(s).digest("hex");
const read=path=>readFileSync(path,"utf8").replaceAll("\r\n","\n");
const lines=s=>s.trimEnd().split("\n").map(line=>JSON.parse(line));
const sorted=values=>[...new Set(values)].sort();
const distinct=(rows,key)=>{
  const index=new Map(rows.map(r=>[key(r),r]));
  assert.equal(index.size,rows.length,"Duplicate reference identity "+key);
  return index;
};
const routeId=r=>r.key+"#"+r.id;
const shapeTerms=items=>items.map(({field,value})=>[field,value]);
const kinds=rows=>rows.map(e=>e.kind);
const atoms=rows=>sorted(rows.flatMap(r=>r.atoms.map(a=>a.atom)));
const isProduct=h=>h.pool==="base"||h.pool==="extension";
const difference=(main,draft)=>{
  const a=new Set(main),b=new Set(draft);
  return {shared:sorted(a.intersection(b)),mainOnly:sorted(a.difference(b)),referenceOnly:sorted(b.difference(a))};
};

// Resolve the material owner numerically. Require the exact runtime key in
// that owner's *declared slot* before consulting a human-readable title.
function material(v) {
  const parsed=/^biligame-msgs:skill:(\d+):(\d+):([^:]+)$/.exec(v.id);
  assert(parsed && v.inclusion==="included" && v.historical===null,v.id);
  assert.equal(v.owner,"biligame-msgs:general:"+parsed[2]);
  assert.equal(decodeURIComponent(parsed[3]),"经典");
  assert.equal(v.version,"经典");
  const versionKey="msgs-"+parsed[2]+"-classic",skillKey=versionKey+"/sk-"+parsed[1];
  const {name,ownerName,revision,ruleFingerprint,rules}=v;
  return {versionKey,skillKey,name,ownerName,materialId:v.id,revision,ruleFingerprint,rules};
}

function slotIndex(map) {
  const byId=distinct(map.skills,s=>s.id);
  const entries=[];
  for(const hero of map.heroes.filter(isProduct)) {
    for(const [scope,ids] of [["initial",hero.printed],["derived",hero.acquired]]) {
      for(const id of ids) {
        const skill=byId.get(id);
        assert(skill && skill.pool===hero.pool && skill.owners.includes(hero.key),id);
        assert.equal(!!skill.acquired,scope==="derived",id);
        entries.push({hero,skill,scope});
      }
    }
  }
  return distinct(entries,x=>[x.hero.key,x.scope,x.skill.runtimeKey].join("|"));
}

function verifyEdges(r,handlers,registry,offline) {
  for(const edge of [...r.backend,...r.context]) {
    const h=handlers.get(edge.kind);
    assert(h && !edge.unresolvedShape,routeId(r)+" "+edge.kind);
    if(edge.unique) {
      assert.equal(h.shapes.length,1);
      assert.equal(h.shapes[0].id,edge.unique);
    } else assert(edge.branches?.length,routeId(r));
    for(const [id,field,value] of edge.branches??[]) {
      const shape=h.shapes.find(s=>s.id===id);
      const branch=shape?.branches.find(b=>b.field===field&&b.value===value);
      assert(branch?.rules.some(rule=>routeId(rule)===routeId(r)),routeId(r)+" "+id+" "+value);
    }
    for(const [id,...refs] of edge.skillSites??[]) {
      const {direct,factory}=h.shapes.find(s=>s.id===id).sites;
      const indices=new Set([...direct,...factory.map(([i])=>i)]);
      assert(refs.every(i=>indices.has(i)),id);
    }
  }
  for(const {atom,effects} of r.atoms) {
    const a=registry.get(atom);
    if(offline)assert(a.offlineReferences?.some(ref=>ref.version===offline&&routeId(ref)===routeId(r)),atom);
    else assert(a.references.some(([key,id])=>key===r.key&&id===r.id),atom);
    assert(effects.every(k=>kinds(r.backend).includes(k)&&kinds(a.native).includes(k)),atom);
  }
}

// Only read pinned JSON, never import or run code from the other worktree.
export function extractReference(worktree,map) {
  const source=name=>{
    const body=read(join(worktree,"docs","unified",name));
    assert.equal(digest(body),inputs[name],"Wrong #229 input "+name+" at "+commit);
    return name.endsWith(".jsonl")?lines(body):JSON.parse(body);
  };
  const inventory=source("ability-inventory.json");
  const materials=source("p0/versions.jsonl");
  const routes=source("p0/rule-routes.jsonl");
  const handlers=source("p0/handlers.jsonl");
  const registry=distinct(source("p0/atom-routes.jsonl"),r=>r.id);
  const byKind=distinct(handlers,h=>h.kind);
  const programs=distinct(routes,routeId);
  const products=distinct(inventory.products,h=>h.versionKey);
  const current=slotIndex(map);
  const skills=[],offline=[];
  for(const v of materials) {
    if(v.status==="offline") {
      const item=material(v);
      for(const rule of item.rules) {
        assert.equal(rule.key,item.skillKey);
        verifyEdges(rule,byKind,registry,v.id);
      }
      offline.push(item);
      continue;
    }
    if(v.status!=="installed")continue;
    const item=material(v);
    const {scope,key,profile,assessment=null,boundary=null,ruleIds}=v.binding;
    const owner=products.get(item.versionKey);
    const target=current.get([item.versionKey,scope,key].join("|"));
    assert(owner&&target,v.id);
    assert.equal(owner.name,item.ownerName);
    assert.equal(profile,owner.name+"/"+key);
    assert.deepEqual(item.rules.map(r=>r.id),ruleIds);
    if(scope==="initial") {
      const slot=owner.skills.find(s=>s.mappingKey===key);
      assert(slot&&slot.key===key,v.id);
      assert.equal(slot.qualifiedKey,key.includes("/")?key:owner.versionKey+"/"+key);
      assert.deepEqual(slot.dslRuleIds,ruleIds);
    } else {
      assert.equal(scope,"derived");
      const grant=inventory.derivedGrants.find(g=>g.key===key);
      assert(grant?.requiresSpent && item.rules.every(r=>r.requiresSpent===grant.requiresSpent),key);
    }
    for(const rule of item.rules) {
      assert.equal(rule.key,key);
      assert.deepEqual(rule,programs.get(routeId(rule)));
      assert(programs.delete(routeId(rule)));
    }
    skills.push({id:target.skill.id,runtimeKey:key,scope,assessment,boundary,...item});
  }
  for(const rule of routes)verifyEdges(rule,byKind,registry);
  const labRules=[...programs.values()];
  assert.deepEqual(sorted(labRules.map(r=>r.id)),[101,102,103,104,105]);
  const runtimeKeys=sorted(inventory.skillMappings.map(row=>row.key));
  const compact=handlers.map(({kind,shapes})=>({kind,shapes:shapes.map(s=>({
    id:s.id,required:s.required,optional:s.optional,branches:shapeTerms(s.branches),
    ...(s.parameters?{parameters:shapeTerms(s.parameters)}:{}),
  }))}));
  return {commit,skills,offline,labRules,runtimeKeys,handlers:compact};
}

const files=["reference.jsonl","reference-offline.jsonl","reference-index.jsonl"];
function encode(snapshot) {
  const {skills,offline,handlers,...head}=snapshot;
  return [skills,offline,[head,...handlers]].map(rows=>rows.map(r=>JSON.stringify(r)+"\n").join(""));
}

export function readReference() {
  const payload=files.map(f=>read(join(data,f)));
  // Check the pinned projection even in CI where the second worktree is absent.
  assert.equal(digest(payload.join("")),"0e780cc6ab0d884a82c8b99951404a7328b38b102a01f4ff5409937e430913ed",
    "Stale #229 projection. Rebuild from "+commit);
  const [skills,offline,[head,...handlers]]=payload.map(lines);
  return {...head,skills,offline,handlers};
}

// Runtime keys identify loadout checks, not unique implementations. Preserve
// all four printed/acquired pairs and keep isolated trials out of the draft.
export function reference(map,snapshot=readReference()) {
  const {skills,offline,labRules,runtimeKeys,handlers}=snapshot;
  assert.equal(snapshot.commit,commit);
  const current=slotIndex(map);
  assert.equal(current.size,skills.length);
  distinct(skills,s=>s.id);
  distinct([...skills,...offline],s=>s.skillKey);
  const byKind=distinct(handlers,h=>h.kind);
  const shapes=distinct(handlers.flatMap(h=>h.shapes),s=>s.id);
  const rules=skills.flatMap(s=>s.rules);
  const dormant=offline.flatMap(s=>s.rules);
  distinct([...rules,...labRules,...dormant],routeId);
  for(const item of [...skills,...offline]) {
    assert(item.rules.length,item.skillKey);
    const [owner,skill]=item.skillKey.split("/");
    assert.equal(owner,item.versionKey);
    assert.equal(item.materialId,"biligame-msgs:skill:"+skill.slice(3)+":"+owner.split("-")[1]+":"+encodeURIComponent("经典"));
    assert.match(item.ruleFingerprint,/^[a-f0-9]{64}$/);
    if(item.id===undefined) {
      assert(item.rules.every(r=>r.programKind && !r.dispatcher && r.key===item.skillKey));
      assert(!map.skills.some(s=>s.runtimeKey===item.skillKey),item.skillKey);
      continue;
    }
    const entry=current.get([owner,item.scope,item.runtimeKey].join("|"));
    assert(entry,item.skillKey);
    assert.equal(entry.skill.id,item.id);
    assert.equal(entry.skill.name,item.name);
    assert.equal(entry.hero.name,item.ownerName);
    if(entry.hero.pool==="extension")assert.equal(item.skillKey,item.runtimeKey);
    assert(item.rules.every(r=>r.key===item.runtimeKey && r.dispatcher?.file && r.origin),item.id);
    if(item.scope==="derived") {
      for(const rule of item.rules) {
        assert.equal(rule.scope?.role,"grant");
        assert.equal(rule.scope.grantKey,item.runtimeKey);
        assert.equal(rule.scope.sourceKey,rule.requiresSpent);
        assert(map.grants.some(g=>g.via==="spent" && g.from===rule.requiresSpent && g.to===item.id),item.id);
        const source=rules.find(r=>r.id===rule.id && r.key===rule.requiresSpent);
        assert(source?.scope?.role==="source" && source.scope.grantKey===item.runtimeKey,item.id);
      }
    }
  }
  for(const rule of [...rules,...labRules,...dormant]) {
    if(rule.scope) {
      assert.deepEqual(rule.atoms.map(a=>a.atom),rule.scope.ownAtoms);
      assert.deepEqual(kinds(rule.backend),rule.scope.ownBackend);
    }
    for(const edge of [...rule.backend,...rule.context]) {
      const effect=byKind.get(edge.kind);
      assert(effect && (edge.unique||edge.branches?.length),routeId(rule));
      if(edge.unique)assert.deepEqual(effect.shapes.map(s=>s.id),[edge.unique]);
      for(const [id,field,value] of edge.branches??[]) {
        const shape=effect.shapes.find(s=>s.id===id);
        assert(shape?.branches.some(([f,v])=>f===field&&v===value),routeId(rule)+" "+id);
      }
    }
  }
  const keys=Object.groupBy(map.skills,r=>r.runtimeKey);
  const runtime=difference(Object.keys(keys),runtimeKeys);
  runtime.duplicates=Object.fromEntries(Object.entries(keys).filter(([,v])=>v.length>1)
    .map(([name,items])=>[name,items.map(s=>s.id)]));
  // Comparing kind names only. The two inventories use different definitions
  // of a branch, so no equivalence follows from the intersection.
  const effects=difference(kinds(map.effects),byKind.keys());
  const assessments={};
  for(const {assessment} of skills)if(assessment)assessments[assessment]=(assessments[assessment]??0)+1;
  const totals={skills:skills.length,rules:rules.length,programs:new Set(rules.map(r=>r.id)).size,
    atoms:atoms(rules).length,offline:offline.length,offlineRules:dormant.length,offlineAtoms:atoms(dormant).length,
    runtimeKeys:runtimeKeys.length,effects:handlers.length,shapes:shapes.size,
    branches:[...shapes.values()].reduce((n,s)=>n+s.branches.length,0),assessments};
  return {commit,skills,offline,labRules,handlers,runtime,effects,totals};
}

export async function currentInventory() {
  const {inspect}=await import("./inspect.mjs");
  const {registry}=await import("./registry.mjs");
  const scan=inspect(root),{expected,heroes,grants}=registry(scan);
  return {heroes,grants,skills:[...expected.values()],effects:Object.keys(scan.effects).map(kind=>({kind}))};
}

if(import.meta.main) {
  const [, ,command,worktree,...rest]=process.argv;
  assert((command==="check"||command==="write"&&worktree)&&!rest.length,
    "node tools/p0/reference.mjs write WORKTREE | check [WORKTREE]");
  const map=await currentInventory();
  const snapshot=worktree?extractReference(worktree,map):readReference();
  const {totals,runtime,effects}=reference(map,snapshot);
  for(const [i,body] of encode(snapshot).entries()) {
    const path=join(data,files[i]);
    if(command==="write")writeFileSync(path,body);
    else assert(read(path)===body,"Stale #229 snapshot "+files[i]);
  }
  console.log({commit,totals,duplicates:runtime.duplicates,mainOnly:runtime.mainOnly,
    sharedEffects:effects.shared.length,mainOnlyEffects:effects.mainOnly,referenceOnlyEffects:effects.referenceOnly});
}
