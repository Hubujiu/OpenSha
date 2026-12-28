import test from "node:test";
import assert from "node:assert/strict";
import {parse} from "acorn";
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {importRegistry,mapLegacy,sha256,sourcePaths,mapPinnedLegacy,LEGACY_SOURCE,PIN,TREE} from "./import.mjs";
import {filterDecision,objectFile,value,UNKNOWN} from "./static.mjs";

test("static parser never evaluates dynamic code or accepts an unknown filter",()=>{
 const ast=s=>parse("("+s+")",{ecmaVersion:"latest"}).body[0].expression;
 for(const [src,expected] of [
  ['mode=>mode==="identity"',"pass"],['mode=>mode==="guozhan"',"reject"],
  ['mode=>{if(mode==="identity") return true;return false;}',"pass"],
  ['mode=>globalThis.fetch("https://invalid.invalid")',"unknown"],
  ['mode=>{if(globalThis.foo)return true;return false;}',"unknown"],
  ['mode=>{while(true){} return true;}',"unknown"]
 ]) assert.equal(filterDecision(ast(src)),expected);
 assert.equal(value(ast("(()=>{throw Error('not executed')})()")),UNKNOWN);
 assert.throws(()=>objectFile("const characters={...getHeroes()}","fixture","characters"));
});
test("legacy same-name and prefix matches remain distinct, never equivalence",()=>{
 const characters=[
  {canonicalId:"standard/a",name:"甲",variant:{}},
  {canonicalId:"diy/a",name:"甲",variant:{}},
  {canonicalId:"other/b",name:"谋甲",variant:{explicitPrefix:"谋"}}];
 const row='version_key,unit_key,hero,version,wiki_revision,reference_url\nlegacy-a,old,甲,经典,12,https://example.invalid/a\n';
 const x=mapLegacy({characters},row).entries[0];
 assert.deepEqual(x.exactLabelCandidates,["standard/a","diy/a"]);
 assert.deepEqual(x.prefixOnlyCandidates,["other/b"]);
 assert.equal(x.semanticEquivalent,false);
 assert.throws(()=>mapLegacy({characters},row+row.split("\n")[1]+"\n"));
});
const manifest=JSON.parse(readFileSync(new URL("./source-manifest.json",import.meta.url)));
test("source manifest has exact pinned tree and no audio, images, or executable skill bodies",()=>{
 assert.equal(manifest.upstream.commit,PIN);assert.equal(manifest.upstream.tree,TREE);
 assert.equal(manifest.sources.length,106);
 assert.deepEqual(manifest.summary,{packages:26,characters:2589,identity:{
  "eligible-default-config-static":2333,"eligible-optional-pack-static":225,"excluded-unseen-or-ai-ban":27,"hold-dynamic-or-conflicting-filter":2,"excluded-identity-filter":2}});
 assert.equal(manifest.replacementGroups,481);
 assert.equal(new Set(manifest.sources.map(s=>s.path)).size,manifest.sources.length);
 for(const s of manifest.sources){assert.match(s.blob,/^[0-9a-f]{40}$/);assert.match(s.sha256,/^[0-9a-f]{64}$/);assert.match(s.path,/^(LICENSE|apps\/core\/game\/config\.json|apps\/core\/character\/(replace\.js|[A-Za-z0-9_-]+\/(character|characterFilter|translate|index)\.js))$/);}
 assert.equal(sha256(readFileSync(new URL("../../LICENSES/noname-GPL-3.0.txt",import.meta.url))),manifest.upstream.licenseSource.sha256);
});
test("exact real pinned data reproduces the complete registry", {skip:!process.env.NONAME_SOURCE_REPO},()=>{
 const repo=process.env.NONAME_SOURCE_REPO, source=process.env.NONAME_SOURCE_DIR;
 assert.deepEqual([...sourcePaths(repo)],[...manifest.sources.map(s=>[s.path,s.blob])]);
 const result=importRegistry(repo,source);
 assert.deepEqual(result.sources,manifest.sources);
 assert.deepEqual(result.summary,manifest.summary);
 assert.equal(result.replacementGroups.length,manifest.replacementGroups);
 assert.equal(sha256(JSON.stringify(result,null,2)+"\n"),manifest.registrySha256);
 assert.equal(new Set(result.characters.map(r=>r.canonicalId)).size,2589);
 for(const r of result.characters) {
  assert.equal(r.canonicalId,r.package+"/"+r.internalId);
  assert.equal(r.playability,"unimplemented-not-accepted");
  assert.equal(r.mode.ranked,"unknown-not-inferred");
  assert.ok(r.unknownFields.every(k=>r[k]===null));
  assert.match(r.source.propertySha256,/^[0-9a-f]{64}$/);
 }
 assert.ok(result.characters.some(r=>r.qualification==="hold-unknown-fields"));
});

test("modified source bytes are rejected before extraction", {skip:!process.env.NONAME_SOURCE_REPO},()=>{
 const dir=mkdtempSync(join(tmpdir(),"opensha-registry-negative-"));
 try {
  writeFileSync(join(dir,"LICENSE"),"not the original license");
  assert.throws(()=>importRegistry(process.env.NONAME_SOURCE_REPO,dir),/source blob LICENSE/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test("exact historical catalog maps 1010 old IDs without merging or qualification", {skip:!process.env.NONAME_SOURCE_REPO||!process.env.NONAME_LEGACY_CSV},()=>{
  const result=importRegistry(process.env.NONAME_SOURCE_REPO,process.env.NONAME_SOURCE_DIR);
  const legacy=mapPinnedLegacy(result,readFileSync(process.env.NONAME_LEGACY_CSV));
  assert.deepEqual(legacy.source,LEGACY_SOURCE);
  const historical=JSON.parse(readFileSync(new URL("./legacy-manifest.json",import.meta.url)));
  assert.deepEqual(legacy.source,historical.source);
  assert.equal(sha256(JSON.stringify(legacy,null,2)+"\n"),historical.mappingSha256);
  assert.equal(legacy.entries.length,1010);
  assert.equal(new Set(legacy.entries.map(r=>r.legacyId)).size,1010);
  assert.ok(legacy.entries.every(r=>r.semanticEquivalent===false && r.status==="review-only"));
  assert.throws(()=>mapPinnedLegacy(result,Buffer.from("tampered")),/legacy roster blob/);
});
