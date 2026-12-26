// Only changed portraits go through the PR check. Local "art" checks all
// registered masters. No screenshot engine or third-party inference service.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,readFileSync,writeFileSync,mkdirSync,readdirSync,appendFileSync,statSync} from "node:fs";
import {resolve} from "node:path";
import sharp from "sharp";
import {measure} from "./style.mjs";

const read=file=>JSON.parse(readFileSync(file,"utf8"));
const records=".agents/skills/opensha-art/references/characters.json";
const cast=read(records).characters;
const legacy=read("style-review/legacy.json");
const ref="style-review/masters/paper-xiahou.png";
const reports=".nsh/ci/reports/art";
mkdirSync(reports,{recursive:true});
const changed=new Set(process.argv[2]?read(process.argv[2]):[]);
const all=!changed.size||changed.has(records)||[...changed].some(k=>k.startsWith("tools/art/"));
const inspect=file=>all||changed.has(file);
const report=[],errors=[],seen=new Set();
const digest=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
const clean=s=>s.normalize("NFKC").replace(/[\p{P}\s]/gu,"").toLowerCase();
const keys=["id","name","face","build","pose","portrait"];
assert.ok(cast.length>0&&cast.some(c=>c.portrait===ref),"Missing V5 anchor");
for(const c of cast){
  assert.match(c.id,/^[a-z0-9-]+$/);
  for(const k of [...keys,"palette","contrast"])assert.ok(c[k]?.trim(),c.id+" missing "+k);
  assert.match(c.portrait,/^style-review\/masters\/(portraits\/)?[a-z0-9_-]+\.(png|jpe?g|webp)$/i);
  assert.ok(existsSync(c.portrait),c.id+" master missing");
  for(const k of keys){
    const key=k+"="+clean(c[k]);assert.ok(!seen.has(key),c.id+" duplicates "+k);seen.add(key);
  }
}
const registered=new Set(cast.map(c=>c.portrait));
const dataFiles=[...registered];
const list=dir=>existsSync(dir)?readdirSync(dir,{recursive:true}).map(f=>dir+"/"+f.replaceAll("\\","/")):[];
for(const file of list("style-review/masters/portraits")){
  if(inspect(file)&&statSync(file).isFile())assert.ok(registered.has(file),"Missing character record: "+file);
}
for(const f of list("art/heroes")){
  if(!inspect(f)||!statSync(f).isFile()||digest(f)===legacy[f])continue;
  const owner=cast.find(c=>c.render===f);
  assert.ok(owner,"Add an approved master and render path for "+f);
  dataFiles.push(f);
}
const refMetrics=await measure(ref);
function reasons(m){
  const out=[];
  if(m.mean<95||m.mean>221||m.dark>.23)out.push("明暗分布");
  if(m.vivid>.14||m.color>68)out.push("高饱和色块");
  if(m.hard>.065)out.push("硬轮廓");
  if(m.noise>6.2)out.push("高频笔触或噪点");
  return out;
}
assert.equal(reasons(refMetrics).length,0,"V5 reference outside style envelope");
// The earlier sharp portrait must not pass as a substitute for the ink wash.
assert.ok(reasons(await measure("style-review/masters/xiahou.png")).length>=2,"style control lost separation");
const originals=new Map();
for(const c of cast){
  const h=digest(c.portrait);
  assert.ok(!originals.has(h),c.name+" duplicates "+originals.get(h)); originals.set(h,c.name);
}
for(const file of dataFiles.filter(inspect)){
  const master=registered.has(file);
  const c=cast.find(x=>x.portrait===file||x.render===file);
  const m=await measure(file);
  const issues=reasons(m);
  const ratio=m.width/m.height;
  const fatal=[];
  if(ratio<.63||ratio>.71)fatal.push("画幅偏离 2:3");
  if(master&&(m.width<720||m.height<1080))fatal.push("母版小于 720×1080");
  if(m.contrast<18)fatal.push("画面接近空白");
  if(m.vivid>.4||m.noise>11||issues.length>=2)fatal.push("偏离水墨基准");
  const result={file,character:c.name,measurements:m,review:issues,blocking:fatal};
  report.push(result);
  if(fatal.length)errors.push(file+" "+fatal.concat(issues).join("、"));
  console.log(file,issues.length?"人工复核 "+issues.join("、"):"在参考范围内");
  if(file!==ref){
    const thumb=path=>sharp(path).resize(384,576,{fit:"contain",background:"#f8eed9"}).png().toBuffer();
    const [left,right]=await Promise.all([thumb(ref),thumb(file)]);
    await sharp({create:{width:784,height:576,channels:3,background:"#453e38"}})
      .composite([{input:left,left:0,top:0},{input:right,left:400,top:0}])
      .jpeg({quality:92}).toFile(resolve(reports,c.id+(master?"-master":"-print")+".jpg"));
  }
}
writeFileSync(reports+"/review.json",JSON.stringify({baseline:refMetrics,portraits:report},null,2)+"\n");
if(process.env.GITHUB_STEP_SUMMARY){
  const summary=report.map(r=>"- "+r.character+"　"+(r.blocking.length?"需修改":r.review.length?"请复核 "+r.review.join("、"):"风格初筛通过"));
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,["### 武将风格初筛",...summary,
    "只筛查明显偏差。图中左侧是第五稿，右侧是候选图。神态、体型与撞脸由人审。",""].join("\n"));
}
assert.equal(errors.length,0,errors.join("\n"));
