// Evidence is joined on the original version ID, never by name, position, or by
// the runtime's display key. The semantic path is shared only for *identical*
// text fingerprints, ordered type lists and names. It never installs a rule.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {capabilities} from "./data/capabilities.mjs";
import {demands} from "./data/demands.mjs";
import {atlasAliases} from "./data/atlas-aliases.mjs";

const inputs=[
  ["content/skill-materials/evidence.json","fa8b3c1be84b53ad51cbd7d891b0c8d7af1c686eaff58cc970c561e3ca53da46"],
  ["tools/capability-map/clause-facts.jsonl","3ff2cf2c80a33c7166ef95bd7f73995305f4a9cbabc4994c8110daaef78e5fe9"],
  ["docs/unified/p0/versions.jsonl","bb09dca4a62afdb168a83c42a50fe50636b190d793372ceab9981974b01d4f80"],
  ["content/skill-materials/skills.json","70d9eec5e8a5f148fc43df2d81ca9b8d590eddcb0cebc31a6506a77c517d2b09"],
  ["content/skill-materials/unlinked.json","5c353d4a205f1a5bc8cfbdb7aa3c1e16a67ab9f6b725d59c1b5a3e0d543c8a3a"],
];
// All files used in links to draft evidence and the four modules of the
// optional reference indexer are checked before consulting the worktree.
const supporting=[
  ["tools/skill-materials/evidence.mjs","0fd1cb42371ce98164d6f40a9b1e8606ef6c4120c27dd78eee424c6333e1fc88"],
  ["tools/skill-materials/parse.mjs","17372154b8db93b57ec7e391ef1545e4893115d37963016643e80167f784f7fa"],
  ["tools/skill-materials/links.mjs","39266bb3e3205fc74dd10333d9c3d4bfa76cdaa81cf1e173b087497f0759dc05"],
  ["tools/skill-materials/modes.mjs","19075b42eee978b9afb7cac015b5d461bc8320f4f18bc24fc931bf8c2c3c70db"],
  ["docs/unified/p0/components.md","9e0411f0f66a7b99d7ea6ce245b2c433f3db7b822ea75f30115f41ec6895085e"],
  ["docs/unified/p0/materials.md","c56eb4d1201ebb20ba09c4306223ec6197ce4bc1e617f8e927308e2581e40768"],
  ["docs/skill-materials.md","f27da1e83c19d6eeec5952a9b4a80f64d5ec30d2b59d855a48b491f7e0fbbec5"],
  ["content/skill-sets.ts","51c2988a3ab46642da9284ad74a56a8c59bb4a0932ff056b1a6a42c102916a66"],
  ["engine/atomic/sets.ts","3659d0fa1f742b4ba911cac8b02e7e3ea8c9c383cc806f39edf6514b235d51da"],
];
const pinnedFiles=new Set([...inputs,...supporting].map(([file])=>file));
function evidenceLocation(path) {
  const [file,lines,...extra]=path.split("#");
  const span=/^L([1-9]\d*)(?:-L?([1-9]\d*))?$/.exec(lines);
  assert(!extra.length&&pinnedFiles.has(file)&&span&&(!span[2]||+span[1]<=+span[2]),
    "Invalid material evidence "+path);
  return [file,Number(span[2]??span[1])];
}
const sha=s=>createHash("sha256").update(s).digest("hex");
const read=f=>readFileSync(f,"utf8").replaceAll("\r\n","\n");
const records=s=>s.trimEnd().split("\n").map(JSON.parse);
const data=name=>new URL("./data/"+name+".jsonl",import.meta.url);
const encode=xs=>xs.map(x=>JSON.stringify(x)).join("\n")+"\n";
const identity=v=>JSON.stringify([v.ruleFingerprint,v.types,v.name]);
const key=v=>sha(identity(v)).slice(0,16);
const unknownId="biligame-msgs:skill:16786:16782:"+encodeURIComponent("经典");
const metadataHash="6c9c2935314474f33970b9fde20c0f4876f106dfd6f60d87a212069df481043c";
const verified=new Set(["revision","sameText","atlas","canonical"]);
const capIds=new Set(capabilities.map(([id])=>id));

export async function extractMaterials(dir,sourceFile) {
  const sizes=new Map(),linkedFiles=new Map();
  const checked=([file,hash])=>{
    const body=read(join(dir,file));
    assert.equal(sha(body),hash,"#229 input changed "+file);
    const lines=body.trimEnd().split("\n");
    sizes.set(file,lines.length);
    if(/^content\/skill-materials\/(skills|evidence)\.json$/.test(file))linkedFiles.set(file,lines);
    return body;
  };
  const [evidence,clausesByRule,versions,skills,unlinked]=inputs.map(entry=>{
    const body=checked(entry);
    return entry[0].endsWith("jsonl")?records(body):JSON.parse(body);
  });
  for(const entry of supporting)checked(entry);
  for(const source of readSources()){
    for(const path of source.evidence??[]){
      const [file,line]=evidenceLocation(path);
      assert(line<=sizes.get(file),"Evidence out of range "+path);
      // The two JSON files and versions.jsonl have independent sort orders.
      if(linkedFiles.has(file)){
        const record=JSON.parse(linkedFiles.get(file)[line-1].trim().replace(/,$/,""));
        assert.equal(record.id,versions[source.line-1].id,"Wrong material evidence "+path);
      }
    }
  }
  const facts=new Map(evidence.analyzed.map(row=>[row.id,row]));
  const clauseFacts=new Map(clausesByRule.map((row,i)=>[row.ruleFingerprint,{...row,line:i+1}]));
  const materials=new Map([...skills,...unlinked].map(s=>[s.id,s]));
  assert.equal(materials.size,skills.length+unlinked.length);
  assert.equal(materials.size,versions.length);
  // Optional local, unpublished map of id -> normalized rule. Load the pinned
  // worktree's original indexer only on explicit request, never during CI.
  const source=sourceFile?JSON.parse(read(sourceFile)):null;
  const check=source?await import(pathToFileURL(join(dir,"tools/skill-materials/evidence.mjs"))):null;
  if(source){
    const required=readSources().filter(r=>verified.has(r.provenance));
    const needed=required.map(r=>versions[r.line-1].id);
    for(const id of needed)assert(Object.hasOwn(source,id),"Missing normalized rule "+id);
    for(const id of Object.keys(source))assert(materials.has(id),"Extra normalized rule "+id);
  }
  return versions.map((v,i)=>{
    const {id,name,owner,ownerName,version,historical,revision,ruleFingerprint,
      inclusion,status,review,needs}=v;
    const s=materials.get(id);
    assert(s,"Missing skill "+id);
    materials.delete(id);
    assert.deepEqual([name,owner,ownerName,version,historical,revision,ruleFingerprint],
      [s.name,s.generalId??null,s.generalName??s.declaredOwner,s.version,s.historical??null,
        s.source.revisionId,s.ruleFingerprint],id);
    const unavailable=status==="source-unavailable";
    assert.equal(unavailable,id===unknownId);
    if(source&&Object.hasOwn(source,id)){
      assert.equal(sha(source[id]),s.ruleFingerprint,"Wrong rule "+id);
      assert.deepEqual(check.indexFor(source[id],s.types),s.index,id);
    }
    const clauses=unavailable?0:s.index.count-1;
    const parts=review?.parts??[];
    assert.equal(parts.length,clauses,id);
    assert(parts.every((p,i)=>p.position===i+1),id);
    // Preserve the draft's prior suggestions and gaps separately. They are
    // clause-level hints, never grounds for a live skill -> Effect edge.
    const proof=facts.get(id),detected=clauseFacts.get(ruleFingerprint);
    if(!unavailable){
      assert.equal(proof.ruleFingerprint,ruleFingerprint,id);
      assert.equal(proof.revision,revision,id);
      assert.equal(detected.parts.length,clauses,id);
    }
    const hints=parts.map(({position,...part})=>({...part,detected:detected.parts[position-1]}));
    return {line:i+1,id,name,owner,ownerName,version,historical,types:s.types,derived:s.derived,
      ruleFingerprint,page:s.source.pageId,revision,inclusion,status,clauses,
      path:unavailable?null:key(s),draft:{needs,hints,
        ...(proof?{facts:proof.facts,flags:proof.flags,clauseFactsLine:detected.line}:{}),...(v.wholeRule?{wholeRule:v.wholeRule}:{})}};
  });
}

export function readVersions() {
  const raw=read(data("materials"));
  assert.equal(sha(raw),metadataHash,"Changed material identities or evidence. Recheck the pinned worktree.");
  return records(raw);
}
export function readSources() {
  return records(read(data("sources")));
}
export function readPaths() {
  const rows=records(read(data("paths")));
  const paths=Object.fromEntries(rows.map(({id,...path})=>[id,path]));
  assert.equal(Object.keys(paths).length,rows.length,"Duplicate semantic path");
  return paths;
}

function text(s,id) {
  assert(typeof s==="string"&&s.trim()===s&&s.length&&
    !/[\u0000-\u001f\u007f]|TODO|待补|待定|按规则处理|按描述执行|未映射|占位/i.test(s),"Invalid action text "+id);
}
export function checkPath(path,version,allowed=capIds) {
  const id=version.id;
  assert(path,"Missing semantic path "+id);
  const {gate,cost,target,steps}=path;
  assert.deepEqual(Object.keys(path).sort(),["cost","gate","steps","target"],id);
  for(const entry of [gate,cost,target])text(entry,id);
  let p=0;
  const covered=new Set();
  for(const step of steps){
    const {cond,op,caps}=step;
    assert.deepEqual(Object.keys(step).sort(),caps.length?["caps","cond","op","p"]:["caps","cond","op","p","reason"],id);
    if(!caps.length)text(step.reason,id);
    assert(Number.isSafeInteger(step.p)&&step.p>0&&step.p>=p&&step.p<=version.clauses,"Clause order "+id);
    p=step.p;
    covered.add(p);
    if(cond!=="")text(cond,id);
    text(op,id);
    assert(/[\p{Script=Han}]/u.test(op)||/[=+≤≥\-×÷]/.test(op),"Missing operation "+id);
    assert(Array.isArray(caps)&&new Set(caps).size===caps.length&&caps.every(c=>allowed.has(c)&&c!=="ai"),
      "Unknown or duplicate material capability "+id);
  }
  const absent=Array.from({length:version.clauses},(_,i)=>i+1).filter(n=>!covered.has(n));
  assert.deepEqual(absent,version.unresolved??[],"Incomplete clause coverage "+id);
  // A draft may preserve every clause position but no defensible operation.
  // The equality above still requires every missing clause to be explicit.
  assert(steps.length||(version.provenance==="draft"&&version.clauses>0&&
    version.evidence?.length&&version.note),"No clause evidence "+id);
}

function currentSkills(map) {
  const active=new Map();
  for(const item of map.reference.skills)active.set(item.materialId,item.id);
  for(const item of map.skills.filter(s=>s.pool==="isolated")){
    const m=/^msgs-(\d+)-classic\/sk-(\d+)$/.exec(item.id);
    assert(m,"Cannot identify isolated material "+item.id);
    const id="biligame-msgs:skill:"+m[2]+":"+m[1]+":"+encodeURIComponent("经典");
    assert(!active.has(id),"Multiple runtime owners "+id);
    active.set(id,item.id);
  }
  return active;
}

export function materials(map,rows=readVersions(),paths=readPaths(),sources=readSources()) {
  assert.equal(sources.length,rows.length,"Missing evidence rows");
  const linked=currentSkills(map);
  const draft=new Map([...map.reference.skills,...map.reference.offline].map(r=>[r.materialId,r]));
  const active=new Map(map.skills.map(s=>[s.id,s]));
  const seen=new Set(),identities=new Map(),byCapability={};
  const allowed=new Set(map.capabilities.map(c=>c.id));
  let steps=0,clauses=0,untagged=0;
  const versions=rows.map((input,i)=>{
    const source=sources[i];
    assert.equal(source.line,input.line,"Source index mismatch");
    assert.equal(source.path,input.path,"Source path mismatch");
    assert(Object.keys(source).every(k=>["line","path","provenance","unresolved","note","evidence"].includes(k)),
      "Source cannot override identity "+input.id);
    const v={...input,...source};
    if(v.provenance==="draft")assert(v.evidence?.length,"Missing draft evidence "+v.id);
    if(v.evidence)for(const path of v.evidence)evidenceLocation(path);
    if(verified.has(v.provenance))assert(!v.note&&!v.unresolved&&!v.evidence,"Contradictory source "+v.id);
    if(!verified.has(v.provenance)){
      assert(["parallel","draft","unavailable"].includes(v.provenance),"Missing provenance "+v.id);
      assert.equal(v.provenance==="unavailable",v.path===null);
      if(v.path)text(v.note,v.id);
    }
    if(v.unresolved)assert(v.unresolved.length&&["draft","parallel"].includes(v.provenance),v.id);
    assert.equal(v.line,i+1,"Material index order");
    const {id,status,path}=v;
    assert(!seen.has(id),"Duplicate version "+id);
    seen.add(id);
    assert.equal(v.draft.hints.length,v.clauses,"Missing clause evidence "+id);
    const entry=draft.get(id),skill=linked.get(id);
    assert.equal(status,entry?(entry.id?"installed":"offline"):id===unknownId?"source-unavailable":"unbound",
      "Wrong draft installation status "+id);
    if(entry){
      assert.equal(entry.id,skill,id);
      for(const field of ["ruleFingerprint","revision","name","ownerName"])assert.equal(v[field],entry[field],id);
      draft.delete(id);
    }
    if(skill){
      assert.equal(active.get(skill)?.name,v.name,"Runtime name mismatch "+id);
      linked.delete(id);
    }
    if(id===unknownId){
      assert.equal(v.ruleFingerprint,sha("未知"));
      assert.equal(v.clauses,0);
      assert.equal(path,null,"Unknown rule cannot have an execution path");
      return v;
    }
    assert(v.clauses>0&&path===key(v),"Wrong semantic identity "+id);
    if(identities.has(path))assert.equal(identities.get(path),identity(v),"Conflicting rule identities "+path);
    identities.set(path,identity(v));
    assert(Object.hasOwn(paths,path),"Missing semantic path "+id);
    checkPath(paths[path],v,allowed);
    clauses+=v.clauses;
    for(const [j,step] of paths[path].steps.entries()) {
      steps++;
      if(!step.caps.length)untagged++;
      for(const cap of step.caps)(byCapability[cap]??=[]).push({line:v.line,step:j+1});
    }
    return {...v,...(skill?{skill}:{}),...(entry&&!skill?{offline:entry.skillKey}:{})};
  });
  assert.equal(linked.size,0,"Runtime material missing");
  assert.equal(draft.size,0,"Unmatched draft program");
  assert(seen.has(unknownId),"Missing unavailable rule");
  assert.equal(identities.size,Object.keys(paths).length,"Orphan semantic path");
  const byDemand={};
  for(const [tag,detail,keys] of demands){
    text(detail,tag);
    const caps=keys==="-"?[]:keys.split(" ");
    assert(!Object.hasOwn(byDemand,tag)&&caps.every(k=>allowed.has(k)),"Invalid demand "+tag);
    byDemand[tag]={detail,capabilities:caps,uses:[]};
  }
  for(const {line,id,clauses,draft} of versions){
    const tags=new Set();
    for(const {tag,positions} of draft.needs){
      assert(!tags.has(tag)&&new Set(positions).size===positions.length,"Duplicate demand "+id);
      tags.add(tag);
      assert(Object.hasOwn(byDemand,tag),"Unknown material demand "+tag);
      assert(positions.length&&positions.every(p=>Number.isInteger(p)&&p>=0&&p<=clauses),id);
      byDemand[tag].uses.push({line,positions});
    }
  }
  for(const key of Object.keys(byDemand))assert(byDemand[key].uses.length,"Unused material demand "+key);
  // Aliases only affect discovery. Never overwrite the revision, mode or
  // program used for the exact-ID join, even for two byte-identical texts.
  const names=new Set(versions.filter(v=>!v.historical).map(v=>JSON.stringify([v.ownerName,v.name,v.version])));
  for(const [owner,name,version,line] of atlasAliases){
    const v=versions[line-1],key=JSON.stringify([owner,name,version]);
    assert(v&&v.ownerName===owner&&!v.historical&&!v.atlasAlias&&!names.has(key),"Invalid atlas alias "+key);
    names.add(key);
    v.atlasAlias={name,version};
  }
  const count=f=>versions.filter(f).length;
  const totals={versions:versions.length,available:count(v=>v.path),paths:identities.size,clauses,steps,untagged,
    verified:count(v=>verified.has(v.provenance)),demands:demands.length,
    positions:Object.values(byDemand).flatMap(d=>d.uses).reduce((n,u)=>n+u.positions.length,0),
    verifiedProduct:count(v=>v.status==="installed"&&verified.has(v.provenance)),
    parallel:count(v=>v.provenance==="parallel"),draft:count(v=>v.provenance==="draft"),
    unresolved:versions.reduce((n,v)=>n+(v.unresolved?.length??0),0),
    historical:count(v=>v.historical),derived:count(v=>v.derived),
    owners:new Set(versions.filter(v=>v.inclusion==="included").map(v=>v.owner)).size,
    product:count(v=>v.skill&&v.status==="installed"),isolated:count(v=>v.skill&&v.status==="unbound"),
    offline:count(v=>v.offline),unbound:count(v=>v.status==="unbound"),unknown:count(v=>v.path===null)};
  return {totals,versions,paths,byCapability,byDemand,
    snapshot:sha(JSON.stringify([rows,sources,paths,demands,atlasAliases]))};
}

if(import.meta.main) {
  const [command,dir,archive,...rest]=process.argv.slice(2);
  assert((command==="check"||command==="write"&&dir)&&!rest.length,
    "node tools/p0/materials.mjs write WORKTREE | check [WORKTREE [NORMALIZED_RULES.json]]");
  if(dir){
    const extracted=encode(await extractMaterials(dir,archive));
    if(command==="write")writeFileSync(data("materials"),extracted);
    else assert(extracted===read(data("materials")),"Snapshot differs from pinned worktree");
    console.log("Version snapshot SHA-256",sha(extracted));
  }
  if(command==="check"){
    const {readReference,currentInventory}=await import("./reference.mjs");
    const map={...await currentInventory(),capabilities:capabilities.map(([id])=>({id})),reference:readReference()};
    console.log(materials(map).totals);
  }
}
