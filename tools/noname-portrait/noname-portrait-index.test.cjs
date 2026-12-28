const test=require("node:test"),assert=require("node:assert/strict"),{createHash}=require("node:crypto"),{buildPortraitIndex,attachCanonicalNames}=require("./noname-portrait-index.cjs");
const sourceCommit="a".repeat(40),sha=n=>n.toString(16).padStart(40,"0");
function fixture(){
 const metadata={
  "apps/core/character/a/character.js":`export default {hero:{},re_hero:{},alias:["male","shu",4,[],["character:hero"]],explicit:{img:"image/character/shared.png"}, skin:{img:"image/skin/hero/1.jpg"},remote:{img:"https://example.invalid/hero.jpg"},mode:["male","shu",4,[],["mode:guozhan"]],dynamic:{img:callback()},missing:{}};`,
  "apps/core/character/a/translate.js":`export default {hero:"同名",re_hero:"同名",alias:"别名",explicit:"明确"};`,
  "apps/core/character/b/character.js":`export default {newone:{img:"image/character/shared.png"}};`,
  "apps/core/character/b/translate.js":`export default {newone:"新名"};`
 };
 const image=["hero.jpg","re_hero.jpg","shared.png","male.jpg"].map(n=>"apps/core/image/character/"+n);
 const tree=[...Object.keys(metadata),...image,"apps/core/image/skin/hero/1.jpg","apps/core/audio/skill/hero.mp3"].map((path,i)=>({path,mode:"100644",type:"blob",sha:sha(i+1)}));
 let reads=0;const i=buildPortraitIndex({sourceCommit,tree,readMetadata:f=>{reads++;assert.ok(Object.hasOwn(metadata,f.path));return metadata[f.path];}});assert.equal(reads,4);return i;
}
const row=(i,id)=>i.rows.find(x=>x.characterId===id);
test("base-only exact IDs, same display label and explicit alias path separate, no fallback",()=>{
 const i=fixture();
 assert.equal(row(i,"hero").candidatePath,"apps/core/image/character/hero.jpg");assert.equal(row(i,"re_hero").candidatePath,"apps/core/image/character/re_hero.jpg");
 assert.equal(row(i,"hero").sameDisplayNameCount,2);assert.equal(row(i,"alias").aliasId,"hero");assert.equal(row(i,"alias").sharedReferenceCount,2);
 assert.equal(row(i,"explicit").candidatePath,"apps/core/image/character/shared.png");assert.equal(row(i,"explicit").sharedReferenceCount,2);
 assert.equal(row(i,"missing").state,"missing-base-image");assert.equal(row(i,"missing").assetBlobSha,null);
 for(const id of ["skin","remote","mode","dynamic"])assert.equal(row(i,id).state,"hold");
 assert.ok(i.rows.every(r=>r.sourceDimensions===null&&r.sourceRatio===null&&!r.allowDistribution&&r.visualFidelity==="unverified"));
 assert.equal(i.summary.actualImageReads,0);
});
test("separately pinned canonical registry joins exact identity, not label or uncertain source",()=>{
 const i=fixture(),reg={schema:"opensha-noname-registry/1",upstream:{commit:sourceCommit},characters:i.rows.map(r=>({package:r.characterPack,internalId:r.characterId,name:r.characterId==="missing"?"跨包名称":r.displayName,nameSource:r.characterId==="missing"?{path:"apps/core/character/b/translate.js",blob:sha(1)}:null}))};
 const bytes=Buffer.from(JSON.stringify(reg)),h=createHash("sha256").update(bytes).digest("hex");
 assert.throws(()=>attachCanonicalNames(i,bytes,"0".repeat(64)),/digest/);
 attachCanonicalNames(i,bytes,h);assert.equal(i.canonicalJoin.joined,i.rows.length);assert.equal(i.canonicalJoin.packageNameMissingResolved,1);
 assert.equal(row(i,"missing").canonicalName,"跨包名称");assert.equal(row(i,"missing").displayName,null);assert.equal(row(i,"missing").state,"missing-base-image");
});
