// Only changed portraits go through the PR check. Local "art" checks all
// registered masters. No screenshot engine or third-party inference service.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,readFileSync,writeFileSync,mkdirSync,readdirSync,appendFileSync,statSync} from "node:fs";
import {resolve} from "node:path";
import sharp from "sharp";
import {measure} from "./style.mjs";
import {reviewStudio} from "./studio.mjs";

import {records,ref,layout,control,proofs,masterDir,renderDir} from "./paths.mjs";

const read=file=>JSON.parse(readFileSync(file,"utf8"));
const {characters:cast,drafts=[]}=read(records);
const legacy=read("style-review/legacy.json");
const reports=".nsh/ci/reports/art";
mkdirSync(reports,{recursive:true});
const changed=new Set(process.argv[2]?read(process.argv[2]):[]);
// A new entry in characters.json must not re-render the existing cast.
const all=!changed.size||changed.has(ref)||[...changed].some(k=>k.startsWith("tools/art/"));
const inspect=file=>all||changed.has(file);
const report=[],errors=[],seen=new Set();
const digest=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
const clean=s=>s.normalize("NFKC").replace(/[\p{P}\s]/gu,"").toLowerCase();
const owners=new Map();
const anchor=cast.find(c=>c.portrait===layout);
assert.ok(anchor,"Missing card layout proof");
function register(file,c){
  assert.ok(existsSync(file)&&statSync(file).isFile(),c.id+" missing "+file);
  assert.ok(!owners.has(file),"Duplicate file "+file);
  owners.set(file,c);
}
for(const c of [...cast,...drafts]){
  assert.match(c.id,/^[a-z0-9-]+$/);
  for(const k of ["id","name","face","build","pose","palette","contrast"])
    assert.ok(c[k]?.trim(),c.id+" missing "+k);
  for(const key of ["id="+c.id,"name="+clean(c.name),"face+build="+clean(c.face)+"|"+clean(c.build)]){
    assert.ok(!seen.has(key),c.id+" duplicates "+key);seen.add(key);
  }
}
for(const c of drafts){
  assert.ok(!("portrait" in c)&&!("render" in c),c.id+" has registered art; move the record to characters");
}
const originals=new Map();
const layerFiles=new Set();
for(const c of cast){
  assert.ok(c.portrait?.trim(),c.id+" missing portrait");
  if(c.portrait!==layout)assert.match(c.portrait,/^style-review\/masters\/portraits\/[a-z0-9_-]+\.(png|jpe?g|webp)$/i);
  register(c.portrait,c);
  if(c.render){
    assert.match(c.render,/^art\/heroes\/[a-z0-9_-]+\.(png|jpe?g|webp)$/i);
    register(c.render,c);
  }
  const h=digest(c.portrait);
  assert.ok(!originals.has(h),c.name+" duplicates "+originals.get(h)); originals.set(h,c.name);
  if(c.layers){
    const master=await sharp(c.portrait).metadata();
    for(const kind of ["figure","paper"]){
      const file=c.layers[kind];
      assert.equal(file,masterDir+"/layers/"+c.id+"/"+kind+".png");
      assert.ok(existsSync(file)&&!layerFiles.has(file),c.id+" invalid layer "+file);
      layerFiles.add(file);
      const m=await sharp(file).metadata();
      assert.equal(m.format,"png");
      assert.equal(m.width,master.width,c.id+" layer width differs from master");
      assert.equal(m.height,master.height,c.id+" layer height differs from master");
      if(kind==="figure")assert.equal(m.hasAlpha,true,c.id+" figure layer needs alpha");
    }
  }
}
for(const file of proofs)register(file,anchor);
for(const dir of [masterDir,renderDir]){
  if(!existsSync(dir))continue;
  for(const f of readdirSync(dir,{recursive:true})){
    const file=dir+"/"+f.replaceAll("\\","/");
    if(owners.has(file)||layerFiles.has(file)||!statSync(file).isFile())continue;
    if(dir===renderDir&&legacy[file]&&(!inspect(file)||digest(file)===legacy[file]))continue;
    assert.fail("Missing character record: "+file);
  }
}
const refMetrics=await measure(ref);
function reasons(m){
  const out=[];
  if(m.mean<95||m.mean>221||m.dark>.35)out.push("明暗分布");
  if(m.vivid>.25||m.color>68)out.push("高饱和色块");
  if(m.hard>.145)out.push("硬轮廓");
  if(m.noise>6.8)out.push("高频笔触或噪点");
  return out;
}
assert.equal(reasons(refMetrics).length,0,"Studio reference outside style envelope");
// Keep detecting the very dark, high-frequency negative control.
assert.ok(reasons(await measure(control)).length>=2,"style control lost separation");
const compared=new Set();
for(const [file,c] of owners){
  if(!inspect(file))continue;
  const master=file===c.portrait;
  const m=await measure(file);
  const issues=reasons(m);
  const ratio=m.width/m.height;
  const fatal=[];
  if(master&&(ratio<.63||ratio>.71))fatal.push("画幅偏离 2:3");
  if(master&&(m.width<720||m.height<1080))fatal.push("母版小于 720×1080");
  if(m.contrast<18)fatal.push("画面接近空白");
  if(m.vivid>.4||m.noise>11||issues.length>=2)fatal.push("偏离 Studio 明暗、色彩或平滑度范围");
  const result={file,character:c.name,measurements:m,review:issues,blocking:fatal};
  report.push(result);
  if(fatal.length)errors.push(file+" "+fatal.concat(issues).join("、"));
  console.log(file,issues.length?"人工复核 "+issues.join("、"):"在参考范围内");
  if(c!==anchor&&!compared.has(c.id)){
    compared.add(c.id);
    const thumb=path=>sharp(path).flatten({background:"#f8eed9"}).resize(384,576,{fit:"contain",background:"#f8eed9"}).png().toBuffer();
    const [left,right]=await Promise.all([thumb(ref),thumb(file)]);
    await sharp({create:{width:784,height:576,channels:3,background:"#453e38"}})
      .composite([{input:left,left:0,top:0},{input:right,left:400,top:0}])
      .jpeg({quality:92}).toFile(resolve(reports,c.id+(master?"-master":"-print")+".jpg"));
  }
}
writeFileSync(reports+"/review.json",JSON.stringify({reference:ref,baseline:refMetrics,portraits:report},null,2)+"\n");
if(process.env.GITHUB_STEP_SUMMARY){
  const summary=report.map(r=>"- "+r.character+" `"+r.file+"`　"+(r.blocking.length?"需修改 "+r.blocking.join("、"):r.review.length?"请复核 "+r.review.join("、"):"风格初筛通过"));
  if(!report.length)summary.push("人物记录已核对，无需重新分析图片。");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,["### 武将风格初筛",...summary,
    compared.size?"在 opensha-review 查看对照图，左侧是 Studio 孙尚香疾跑定稿，右侧是候选图。":"",
    "只筛查明显偏差。神态、体型与撞脸由人审。",""].join("\n"));
}
assert.equal(errors.length,0,errors.join("\n"));
await reviewStudio();
