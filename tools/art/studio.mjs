import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from "node:fs";
import sharp from "sharp";
import {studioRecords} from "../../art/studio-records.ts";
import {b01Records} from "../../art/b01-records.ts";

// Integrity and runtime reachability, not an artwork approval or licence grant.
export async function reviewStudio() {
  const bindings=readFileSync("art/studio.ts","utf8");
  const declared=new Set(),report=[];
  for(const item of studioRecords){
    assert.match(item.id,/^[a-z0-9]+$/);
    assert.ok(!declared.has(item.id),"Duplicate Studio version "+item.id);
    declared.add(item.id);
    assert.equal(item.status,"review-only",item.id+" requires an explicit separate acceptance before any licence change");
    for(const field of ["name","version","artist","notes"])assert.ok(item[field]?.trim(),item.id+" missing "+field);
    assert.match(item.source,/^https:\/\/wiki\.biligame\.com\/msgs\//);
    assert.equal(item.image,"docs/art-studio/portraits/"+item.id+".png");
    assert.equal(item.prompt,"docs/art-studio/prompts/"+item.id+".md");
    assert.match(item.sourceCommit,/^[a-f0-9]{40}$/);
    assert.ok(bindings.includes('import '+item.id+' from "../'+item.image+'";'),item.id+" missing runtime image import");
    const bytes=readFileSync(item.image);
    assert.equal(createHash("sha256").update(bytes).digest("hex"),item.sha256,item.id+" source bytes changed");
    const blob=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
    assert.equal(blob,item.sourceBlob,item.id+" source Git blob changed");
    const prompt=readFileSync(item.prompt,"utf8");
    assert.ok(prompt.includes(item.source)&&prompt.includes(item.artist),item.id+" provenance differs from original prompt");
    const picture=sharp(bytes,{failOn:"warning"});
    const metadata=await picture.metadata();
    assert.equal(metadata.format,"png");
    assert.equal(metadata.width,1024);assert.equal(metadata.height,1536);
    assert.equal(metadata.hasAlpha,true,item.id+" lost transparency");
    const {data,info}=await picture.ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const cornerAlpha=[[0,0],[info.width-1,0],[0,info.height-1],[info.width-1,info.height-1]]
      .map(([x,y])=>data[(y*info.width+x)*info.channels+3]);
    assert.ok(cornerAlpha.every(alpha=>alpha<128),item.id+" opaque corner");
    report.push({id:item.id,name:item.name,version:item.version,status:item.status,sourceCommit:item.sourceCommit,
      sourceBlob:blob,sha256:item.sha256,width:metadata.width,height:metadata.height,cornerAlpha,bytes:bytes.length});
  }
  const available=readdirSync("docs/art-studio/portraits").filter(x=>x.endsWith(".png")).map(x=>x.slice(0,-4)).sort();
  assert.deepEqual([...declared].sort(),available,"Every available Studio selection must have a visible registry entry");
  for(const item of b01Records){
    assert.equal(item.status,"original-candidate");
    assert.equal(item.license,"CC-BY-4.0");
    assert.equal(item.sourceCommit,"934944d798fdde58328caa35fea0d5584272c7ec");
    assert.ok(!declared.has(item.id),"Duplicate B01 version "+item.id);declared.add(item.id);
    assert.equal(item.sources.length,4,item.id+" needs master, figure, paper and card preview");
    const alias="b"+item.id.split("-")[1];
    for(const [key,path] of [[alias,item.image],[alias+"Figure",item.layers.figure],[alias+"Paper",item.layers.paper]])
      assert.ok(bindings.includes('import '+key+' from "../'+path+'";'),item.id+" missing visible "+path);
    const sources=[];
    for(const source of item.sources){
      const bytes=readFileSync(source.path);
      assert.equal(bytes.length,source.bytes,source.path+" length changed");
      assert.equal(createHash("sha256").update(bytes).digest("hex"),source.sha256,source.path+" bytes changed");
      assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),source.blob,source.path+" blob changed");
      const m=await sharp(bytes).metadata();
      assert.equal(m.format,"png");
      const preview=source.path===item.preview;
      assert.equal(m.width,preview?112:1024);assert.equal(m.height,preview?160:1536);
      if(source.path===item.layers.figure)assert.equal(m.hasAlpha,true,item.id+" figure layer lost alpha");
      sources.push({...source,width:m.width,height:m.height});
    }
    report.push({id:item.id,name:item.name,version:item.version,status:item.status,license:item.license,sourceCommit:item.sourceCommit,sources});
  }
  assert.ok(!readFileSync("art/assets.ts","utf8").includes("studio"),"Review images must not silently replace match portraits");
  mkdirSync(".nsh/ci/reports/art",{recursive:true});
  writeFileSync(".nsh/ci/reports/art/studio.json",JSON.stringify({count:report.length,portraits:report},null,2)+"\n");
  console.log("Portrait gallery: "+studioRecords.length+" unchanged Studio selections + "+b01Records.length+" original B01 masters and layers, exact provenance and runtime bindings checked");
  return report;
}

if(import.meta.main)await reviewStudio();
