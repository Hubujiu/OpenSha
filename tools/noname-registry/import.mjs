// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {fileURLToPath} from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { parse } from "acorn";
import { key, value, props, objectFile, csv, walk, distinct, norm, UNKNOWN, filterDecision } from "./static.mjs";

export const PIN = "8bacf20aa4be118c50b573678a53b12bf7e34280";
export const TREE = "295b698d6407be077fbb1d3b25c6d5237e4f1490";
export const LEGACY_SOURCE = {
  repository:"https://github.com/Hubujiu/OpenSha",
  commit:"448b582906744048d9c25f67551d66cc66980e7b",
  tree:"ab638e3405ba4343ae33bf847b0574346e2341b2",
  path:"docs/tasks/hero-bundles/roster.csv",
  blob:"98ef1143081b0395223ed068f9542525eb09e7fa",
  sha256:"44f3325e146fdab0e2d4799dcc78bc45340f5ce9e935b4395f24acbd7c8e4177"
};
export const ROOT = "apps/core/character";
const metadata = /^(?:apps\/core\/character\/[A-Za-z0-9_-]+\/(?:character|characterFilter|translate|index)\.js|apps\/core\/character\/replace\.js|apps\/core\/game\/config\.json|LICENSE)$/;
export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const gitBlob = bytes => createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
const ordered = (a,b) => a<b?-1:a>b?1:0;
const add = (m,k,v) => { if(!m.has(k)) m.set(k,[]); m.get(k).push(v); };

export function sourcePaths(repo) {
  const git = (...args) => execFileSync("git",["-C",repo,...args],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
  assert.equal(git("rev-parse",PIN+"^{tree}"),TREE,"upstream source tree");
  return new Map(git("ls-tree","-r",PIN).split("\n").map(line=>{
    const [info,path] = line.split("\t"); return [path,info.split(" ")[2]];
  }).filter(([path])=>metadata.test(path)).sort(([a],[b])=>ordered(a,b)));
}

function readSources(repo, source) {
  const paths = sourcePaths(repo), evidence = new Map(), cache = new Map();
  function read(path) {
    assert.ok(paths.has(path) && metadata.test(path),"metadata path only");
    if(!cache.has(path)){
      const bytes=source?readFileSync(resolve(source,path)):execFileSync("git",["-C",repo,"show",PIN+":"+path],{maxBuffer:16*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
      assert.equal(gitBlob(bytes),paths.get(path),"source blob "+path);
      cache.set(path,bytes.toString("utf8"));
      evidence.set(path,{path,blob:paths.get(path),sha256:sha256(bytes)});
    }
    return cache.get(path);
  }
  return {paths,evidence,read};
}

const clean = v => v===UNKNOWN ? null : v;
function literalRecord(prop, source, text, evidence) {
  return { ...evidence.get(source), line:prop.loc.start.line, propertySha256:sha256(text.slice(prop.start,prop.end)) };
}
function assignment(text,name) {
  let obj;
  walk(parse(text,{sourceType:"module",ecmaVersion:"latest",locations:true}),node=>{
    if(node.type==="AssignmentExpression" && node.left.type==="MemberExpression" && node.left.object.name==="window" && node.left.property.name===name) {
      assert.equal(obj,undefined,"duplicate source assignment");
      obj=node.right;
    }
  });
  assert.equal(obj?.type,"ObjectExpression");
  return obj;
}
export function importRegistry(repo,source) {
  const {paths,evidence,read}=readSources(repo,source);
  const license = read("LICENSE");
  assert.match(license,/GNU GENERAL PUBLIC LICENSE/); assert.match(license,/Version 3, 29 June 2007/);
  const config=JSON.parse(read("apps/core/game/config.json"));
  for(const list of [config.characters,config.forbidai,config.banned])assert.ok(Array.isArray(list));
  const packages=[...paths.keys()].flatMap(p=>p.endsWith("/character.js")?[p.split("/").at(-2)]:[]);
  const translations=new Map(), globally=new Map(), filters=new Map(), rows=[], seen=new Set();
  for(const pack of packages) {
    const base=ROOT+"/"+pack, transFile=base+"/translate.js", transText=read(transFile);
    const local=new Map();
    for(const p of objectFile(transText,transFile,"translates").obj.properties) {
      const id=key(p), label=value(p.value);
      if(typeof id!=="string")continue;
      // An explicit dynamic property invalidates this entry; no stale literal fallback.
      local.set(id,typeof label==="string" ? {label,source:literalRecord(p,transFile,transText,evidence)} : null);
    }
    translations.set(pack,local);
    for(const [id,name] of local)add(globally,id,name);
    const ff=base+"/characterFilter.js";
    if(paths.has(ff)) {
      const text=read(ff);
      for(const p of objectFile(text,ff,"characterFilters").obj.properties)
        add(filters,key(p),{decision:filterDecision(p.value),source:literalRecord(p,ff,text,evidence)});
    }
    const idx=base+"/index.js", indexText=read(idx);
    let registration;
    walk(parse(indexText,{sourceType:"module",ecmaVersion:"latest",locations:true}),n=>{
      if(n.type!=="ObjectExpression")return;
      const m=props(n);
      if(value(m.get("name"))===pack&&m.has("character")&&m.has("skill")){
        assert.equal(registration,undefined,"ambiguous pack registration "+pack);
        registration={connect:clean(value(m.get("connect"))),source:literalRecord(n,idx,indexText,evidence)};
      }
    });
    assert.ok(registration,pack+" registration");
    const file=base+"/character.js", text=read(file);
    for(const p of objectFile(text,file,"characters").obj.properties) {
      const id=key(p), canonicalId=pack+"/"+id;
      assert.equal(typeof id,"string"); assert.ok(!seen.has(canonicalId),"duplicate canonical ID");
      seen.add(canonicalId); assert.equal(p.value.type,"ObjectExpression");
      const m=props(p.value), skills=clean(value(m.get("skills")));
      const tags=["isUnseen","isAiForbidden","isBoss","isHiddenBoss","isMinskin","hasHiddenSkill","dualSideCharacter","initFilters","groupInGuozhan","doubleGroup"].filter(k=>m.has(k)&&value(m.get(k))!==false);
      rows.push({canonicalId,package:pack,internalId:id,hp:clean(value(m.get("hp"))),faction:clean(value(m.get("group"))),sex:clean(value(m.get("sex"))),skills:Array.isArray(skills)&&skills.every(s=>typeof s==="string")?skills:null,tags,defaultPack:config.characters.includes(pack),registration,source:literalRecord(p,file,text,evidence)});
    }
  }
  const replacementFile=ROOT+"/replace.js", replacementText=read(replacementFile);
  const replacementGroups=assignment(replacementText,"noname_character_replace").properties.map(p=>({group:key(p),members:clean(value(p.value)),source:literalRecord(p,replacementFile,replacementText,evidence)}));
  function translated(pack,id) {
    const local=translations.get(pack);
    if(local?.has(id))return local.get(id);
    const candidates=globally.get(id)??[];
    const labels=distinct(candidates.map(x=>x?.label??null));
    return labels.length===1&&labels[0]!==null?candidates[0]:null;
  }
  const idCounts=new Map();for(const r of rows)add(idCounts,r.internalId,r.canonicalId);
  const counts={};
  for(const r of rows) {
    const name=translated(r.package,r.internalId), prefix=translated(r.package,r.internalId+"_prefix");
    r.name=name?.label??null;r.nameSource=name?.source??null;
    r.variant={explicitPrefix:prefix?.label??null,prefixSource:prefix?.source??null,replacementGroups:replacementGroups.filter(g=>g.members?.includes(r.internalId)).map(g=>g.group)};
    r.unknownFields=["name","hp","faction","sex","skills"].filter(k=>r[k]===null);
    const decisions=filters.get(r.internalId)??[], unique=distinct(decisions.map(x=>x.decision));
    let identity="eligible-default-config-static";
    if(r.tags.includes("isUnseen")||r.tags.includes("isAiForbidden")||config.forbidai.includes(r.internalId)||config.banned.includes(r.internalId))identity="excluded-unseen-or-ai-ban";
    else if(r.tags.some(t=>["isBoss","isHiddenBoss","isMinskin"].includes(t)))identity="excluded-special-entity";
    else if(unique.length===1&&unique[0]==="reject")identity="excluded-identity-filter";
    else if(unique.includes("unknown")||unique.length>1)identity="hold-dynamic-or-conflicting-filter";
    else if(idCounts.get(r.internalId).length>1)identity="hold-duplicate-runtime-id";
    else if(!r.defaultPack)identity="eligible-optional-pack-static";
    r.mode={identity,filterEvidence:decisions,ranked:"unknown-not-inferred",other:"unknown-not-evaluated"};
    r.qualification=r.unknownFields.length?"hold-unknown-fields":"static-metadata-only";
    r.playability="unimplemented-not-accepted";
    counts[identity]=(counts[identity]??0)+1;
  }
  assert.equal(evidence.size,paths.size,"unread source metadata");
  return {schema:"opensha-noname-registry/1",upstream:{repository:"https://github.com/libnoname/noname",commit:PIN,tree:TREE,license:"GPL-3.0 license text; upstream attribution retained",licenseSource:evidence.get("LICENSE")},scope:"static single-general offline identity candidates, no runtime or ranked acceptance",sources:[...evidence.values()].sort((a,b)=>ordered(a.path,b.path)),summary:{packages:packages.length,characters:rows.length,identity:counts},characters:rows,replacementGroups};
}
export function mapLegacy(registry,text) {
  const rows=csv(text), keys=new Set();
  return {schema:"opensha-noname-legacy-mapping/1",upstream:PIN,sourceSha256:sha256(text),entries:rows.map(row=>{
    assert.ok(row.hero&&row.version_key&&!keys.has(row.version_key),"legacy version key required and unique");keys.add(row.version_key);
    const exact=registry.characters.filter(r=>norm(r.name)===norm(row.hero));
    const prefix=registry.characters.filter(r=>r.variant.explicitPrefix&&r.name?.startsWith(r.variant.explicitPrefix)&&norm(r.name.slice(r.variant.explicitPrefix.length))===norm(row.hero)&&!exact.includes(r));
    return {legacyId:row.version_key,unit:row.unit_key,name:row.hero,version:row.version,revision:row.wiki_revision,source:row.reference_url,exactLabelCandidates:exact.map(r=>r.canonicalId),prefixOnlyCandidates:prefix.map(r=>r.canonicalId),semanticEquivalent:false,status:"review-only"};
  })};
}
export function mapPinnedLegacy(registry,bytes) {
  assert.equal(gitBlob(bytes),LEGACY_SOURCE.blob,"legacy roster blob");
  assert.equal(sha256(bytes),LEGACY_SOURCE.sha256,"legacy roster exact bytes");
  return {...mapLegacy(registry,bytes.toString("utf8")),source:LEGACY_SOURCE};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [repo,source,out,legacy]=process.argv.slice(2);
  assert.ok(repo&&source&&out,"usage: node import.mjs upstream-git source-directory-or-- output.json [legacy.csv]");
  const registry=importRegistry(repo,source==="-"?null:source);
  if(legacy)registry.legacyMapping=mapPinnedLegacy(registry,readFileSync(legacy));
  writeFileSync(out,JSON.stringify(registry,null,2)+"\n");
  console.log(JSON.stringify(registry.summary));
}
