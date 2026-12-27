import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash} from "node:crypto";
import {readFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {crc32} from "node:zlib";
import sharp from "sharp";
import {overlap} from "./layers.mjs";
import {partition, verifySplit, writeSplit, splitPng} from "./split.mjs";
import {partitionForeground,inspectForeground,verifyForeground,writeForegroundSplit,auditDirectory,stackOrder} from "./foreground.mjs";
import {compile, report, roster, verifyInput, verifyPage} from "./index.mjs";

const [row] = roster(["C11"]);
const original = row.id+".png";
const files = ["/local/reference/originals/"+original, "/local/eval/skill.png"];
const args = {transparent_background:true, prompt:"静态对照", referenced_image_paths:files};
const page = {...row, page:2865, verified:true, original, status:"matched", candidate:"文件:何进-经典形象.jpg",
  url:"https://patchwiki.biligame.com/images/msgs/a/a1/example.jpg",width:120,height:180};
const notes = {face:"骨相",build:"身量",pose:"动作",palette:"色调",contrast:"对照",scene:"场景",review:"待复核"};
const write = (f,item) => writeFileSync(f,JSON.stringify(item));
const fixture = async t => {
  const root=mkdtempSync(join(tmpdir(),"opensha-atlas-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const dir=join(root,"studio-review"), src=join(root,"reference");
  for(const sub of ["eval","reference/originals","studio-review"])mkdirSync(join(root,sub),{recursive:true});
  copyFileSync(new URL("../../../.agents/skills/opensha-art/references/studio-sun.png",import.meta.url),
    join(root,"eval/skill.png"));
  const bytes=await sharp({create:{width:120,height:180,channels:3,background:"#345678"}}).png().toBuffer();
  writeFileSync(join(src,"originals",original),bytes);
  const metadata={...page,digest:createHash("sha256").update(bytes).digest("hex")};
  write(join(src,"C11.json"),{[row.id]:metadata});
  const draft=async(name,x,input=args) => {
    const w=720,h=1080,data=Buffer.alloc(w*h*4);
    for(let y=55;y<1025;y++) data.fill(255,4*(y*w+x),4*(y*w+w-40));
    const out=await sharp(data,{raw:{width:w,height:h,channels:4}}).png().toBuffer();
    writeFileSync(join(dir,name+".png"),out);
    write(join(dir,name+".json"),input);
  };
  return {root,dir,src,metadata,draft};
};

test("C11 从何进开始，批次与版本键唯一",()=>{
  assert.equal(row.name,"何进");
  assert.equal(roster(["C11","C12"]).length,50);
  assert.throws(()=>roster(["C11","C11"]));
  assert.throws(()=>roster(["C99"]));
  assert.throws(()=>roster(["../C11"]));
});

test("页号、名称、修订与版本须同时一致，拒绝同名其他版或头像",()=>{
  verifyPage(row,page);
  for(const changes of [{page:1},{rev:1},{name:"界何进"},{version:"国战"},{verified:false},
    {candidate:"文件:何进-国战-经典形象.jpg"},{candidate:"文件:何进-头像.png"},
    {candidate:"文件:点击上传.png"},{original:"../../x.jpg"},{url:"https://example.com/game.jpg"}])
    assert.throws(()=>verifyPage(row,{...page,...changes}));
});

test("跨版同图须有该版本卡面证据，不接受同页其他形象",()=>{
  const duel={...row,id:"msgs-2865-duel",version:"1V1"};
  const d={...page,...duel,original:duel.id+".jpg",checkedCard:true};
  assert.throws(()=>verifyPage(duel,d));
  const card={url:d.url,alt:d.candidate.slice(3),version:"1V1",story:["何进","1V1"]};
  verifyPage(duel,{...d,cards:[card]});
  // BWIKI's 1V1 card can show an explicit mode and filename without a story.
  verifyPage(duel,{...d,cards:[{...card,story:[]}]});
  for(const entry of [{...card,story:["何进","经典"]},{...card,alt:"另一幅.jpg"},{...card,url:""}])
    assert.throws(()=>verifyPage(duel,{...d,cards:[entry]}));
});

test("首稿必须是版本原画、定稿的有序双图，修订可调整输入顺序",()=>{
  const check = inputs => verifyInput({...args,referenced_image_paths:inputs},original,row.id);
  assert.deepEqual(check(files),["版本原画","风格定稿"]);
  for(const inputs of [[],[files[1]],files.toReversed(),[files[0],files[0]],
    [files[0].replace("classic","duel"),files[1]]])assert.throws(()=>check(inputs));
  assert.throws(()=>verifyInput({...args,prompt:" "},original,row.id));
  assert.throws(()=>verifyInput({...args,transparent_background:false},original,row.id));
  const edit={...args,referenced_image_paths:["/local/studio-review/"+original,files[0]]};
  assert.throws(()=>verifyInput(edit,original,row.id));
  assert.deepEqual(verifyInput(edit,original,row.id,new Set([original])),["待修稿","版本原画"]);
});

test("未核原画不输出试稿，挡住已出图的占位行",async t=>{
  const {root,src,metadata,draft}=await fixture(t);
  write(join(src,"C11.json"),{[row.id]:{...metadata,status:"placeholder",reason:"剪影"}});
  const [hold]=await compile(root,[row]);
  assert.equal(hold.state,"待核");
  assert.equal(hold.drafts.length,0);
  await draft(row.id,40);
  await assert.rejects(compile(root,[row]),/禁止补画/);
});

test("核对文件摘要和原始尺寸，不追随外部输入路径",async t=>{
  const {root,src,metadata}=await fixture(t);
  for (const changes of [{digest:"changed"},{width:60},{priorFile:{digest:"wrong",name:row.id+".jpg"}}]) {
    write(join(src,"C11.json"),{[row.id]:{...metadata,...changes}});
    await assert.rejects(compile(root,[row]));
  }
});

test("首稿、留白和选稿单独计量，记录不完整时不计入已对照",async t=>{
  const {root,dir,draft}=await fixture(t);
  const run=async()=> (await compile(root,[row]))[0];
  assert.equal((await run()).state,"已核图");
  await draft(row.id,0);
  assert.equal((await run()).state,"复核中");
  const record=join(dir,row.id+".record.json");
  write(record,notes);
  assert.equal((await run()).state,"待修");
  const id=row.id+"-r2";
  await draft(id,40,{...args,referenced_image_paths:[files[0],"/local/studio-review/"+original]});
  write(record,{...notes,selected:id,firstReview:"左侧触边"});
  const checked=await run();
  assert.equal(checked.state,"待复核");
  assert.equal(checked.chosen,1);
  assert.deepEqual(checked.drafts.map(d=>d.margins[0]),[0,40]);
  assert.equal(checked.drafts[0].review,"左侧触边");
  assert.equal(checked.drafts[1].review,"待复核");
  write(record,{...notes,selected:id+"-missing"});
  await assert.rejects(run(),/选稿不存在/);
});

test("相同图像不可重复登记为两次出稿",async t=>{
  const {root,draft}=await fixture(t);
  await draft(row.id,40);
  await draft(row.id+"-r2",40);
  await assert.rejects(compile(root,[row]),/重复/);
});

test("离线页面的记录安全保留原文，脚本和样式无需外部加载",()=>{
  const rows=[{...row,note:"一段 <文字> 和 </script> 记号"}];
  const html=report(rows);
  const block=html.match(/id="records">([\s\S]*?)<\/script>/)[1];
  assert.ok(!block.includes("<"));
  assert.deepEqual(JSON.parse(block),rows);
  assert.doesNotMatch(html,/<script[^>]+\bsrc=|__LOGIC__|__RECORDS__/);
});

test("按实际透明度叠加计算轮廓交并比，不重复计交叠面积",()=>{
  const m=overlap([0,128,128,129],[80,0,70,126],[80,127,90,127]);
  assert.deepEqual(m,{common:2,missing:1,extra:1,ratio:.5});
  assert.throws(()=>overlap([0],[0],[0]));
  assert.throws(()=>overlap([0],[0],[]));
});

async function layerFixture(t) {
  const {root,dir,metadata,draft}=await fixture(t);
  const sub="layers/"+row.id+"/";
  mkdirSync(join(dir,sub),{recursive:true});
  const src="/local/studio-review/"+original;
  const layerInput={...args,referenced_image_paths:[src]};
  const sha=name=>createHash("sha256").update(readFileSync(join(dir,name+".png"))).digest("hex");
  const run=async()=> (await compile(root,[row]))[0];
  await draft(row.id,40);
  write(join(dir,row.id+".record.json"),notes);
  await draft(sub+"figure",50,layerInput);
  await draft(sub+"paper",55,layerInput);
  const review={id:row.id,name:row.name,source_sha256:metadata.digest,selection_sha256:sha(row.id),
    figure_sha256:sha(sub+"figure"),paper_sha256:sha(sub+"paper"),
    figure:"主将与前军",paper:"背景与旗帜",status:"待复核",review:"右下角待核"};
  return {dir:join(dir,sub),review,run,layerInput,path:join(dir,sub,"review.json")};
}

test("分层记录就绪后才展示人物和纸底，读取相对路径并测量边界",async t=>{
  const {review,run,path}=await layerFixture(t);
  assert.equal((await run()).layers,undefined);
  write(path,review);
  const r=await run();
  assert.equal(r.layers.figure.file,"layers/"+row.id+"/figure.png");
  assert.equal(r.layers.paper.margins[0],55);
  assert.equal(r.layers.coverage.missing,10*970);
  assert.equal(r.layers.coverage.extra,0);
  assert.equal(r.layers.status,"待复核");
  assert.ok(report([r]).includes("拆看图层"));
});

test("分层试稿不允许串版、跳过原画校验或冒称已验收",async t=>{
  const {dir,review,run,path,layerInput}=await layerFixture(t);
  for (const changes of [{id:"其他"},{name:"起何进"},{status:"通过"},{source_sha256:"changed"},
    {selection_sha256:"old"},{figure_sha256:"wrong"},{paper_sha256:"wrong"}]){
    write(path,{...review,...changes});
    await assert.rejects(run(),/分层|已变更/);
  }
  write(path,review);
  write(join(dir,"paper.json"),{...layerInput,referenced_image_paths:["/local/studio-review/other.png"]});
  await assert.rejects(run(),/分层输入/);
  write(join(dir,"paper.json"),layerInput);
  copyFileSync(join(dir,"figure.png"),join(dir,"paper.png"));
  write(path,{...review,paper_sha256:review.figure_sha256});
  await assert.rejects(run(),/重复/);
});

test("单传原图不能代替选稿，修订层须保留可核对的首稿",async t=>{
  const {dir,review,run,path,layerInput}=await layerFixture(t);
  const file=join(dir,"figure.json");
  write(path,review);
  write(file,{...layerInput,referenced_image_paths:[files[0]]});
  await assert.rejects(run(),/未引用分层选稿/);
  const initial="/local/studio-review/layers/"+row.id+"/first/figure.png";
  write(file,{...layerInput,referenced_image_paths:[initial]});
  await assert.rejects(run(),/初稿未保留/);
  mkdirSync(join(dir,"first"));
  copyFileSync(join(dir,"figure.png"),join(dir,"first","figure.png"));
  const first=join(dir,"first","figure.json");
  write(first,{...layerInput,referenced_image_paths:["/local/studio-review/another.png"]});
  await assert.rejects(run(),/初稿选图不符/);
  write(first,layerInput);
  assert.equal((await run()).layers.figure.sha,review.figure_sha256);
  write(path,{...review,status:"需修改"});
  assert.equal((await run()).state,"待修");
});

test("独立复核绑定原画、选稿与两层，换稿后不能沿用旧意见",async t=>{
  const {dir,review,run,path}=await layerFixture(t);
  const sub=join(dir,"../../inspection");
  mkdirSync(sub);
  const file=join(sub,row.id+".json");
  const note={...review,face:"神情",clothes:"肩甲",pose:"托颏",props:"剑",camera:"前景",
    scene:"旗阵",layerReview:"人物右移",imageStatus:"待复核",layerStatus:"需修改",private:"不应导出"};
  write(file,note);
  await assert.rejects(run(),/缺分层记录/);
  write(path,review);
  const r=await run();
  assert.equal(r.state,"待修");
  assert.equal(r.inspection.props,"剑");
  assert.equal(r.inspection.private,undefined);
  assert.equal(r.inspection.imageStatus,"待复核");
  for (const k of ["source_sha256","selection_sha256","paper_sha256","figure_sha256","name","id"]) {
    write(file,{...note,[k]:"other"});
    await assert.rejects(run(),/独立复核与当前版本或文件不符/);
  }
  for (const changes of [{camera:" "},{props:null},{layerReview:""},{imageStatus:"通过"},{layerStatus:"已交付"}]) {
    write(file,{...note,...changes});
    await assert.rejects(run(),/独立复核/);
  }
  write(file,{...note,layerStatus:"待复核"});
  assert.equal((await run()).state,"待复核");
  write(path,{...review,status:"需修改"});
  assert.equal((await run()).state,"待修");
});

test("互补图层按原坐标保留半透明、全透明像素及隐藏 RGB",()=>{
  const source = Buffer.from([2,3,4,0, 9,8,7,1, 255,250,228,253, 6,4,0,128]);
  const mask = Buffer.from([255,255,0,255]);
  const r = partition(source,mask);
  assert.deepEqual(r.figure,Buffer.from([0,0,0,0, 9,8,7,1, 0,0,0,0, 6,4,0,128]));
  assert.deepEqual(r.paper, Buffer.from([2,3,4,0, 0,0,0,0, 255,250,228,253, 0,0,0,0]));
  assert.deepEqual([r.pixels,r.front,r.back],[4,1,1]);
  assert.throws(()=>partition(source,Buffer.from([0,254,0,255])),/只能是/);
  assert.throws(()=>partition(source,Buffer.from([0,0,255])),/大小不符/);
  assert.throws(()=>partition(source,Buffer.alloc(4)),/可见内容/);
  assert.throws(()=>partition(source,Buffer.alloc(4,255)),/可见内容/);
});

const maskPng = (bytes,width,height)=>sharp(bytes,{raw:{width,height,channels:1}})
  .toColourspace("b-w").png().toBuffer();

test("原位回拼按人物透明度选择原始 RGBA，仍逐点核对蒙版归属和另一层的空值",async()=>{
  const raw = {width:4,height:1,channels:4};
  const png = bytes=>sharp(Buffer.from(bytes),{raw}).png().toBuffer();
  const source = await png([21,47,93,0, 9,8,7,1, 255,250,228,253, 6,4,0,128]);
  const fg = await png([0,0,0,0, 9,8,7,1, 0,0,0,0, 6,4,0,128]);
  const bg = await png([21,47,93,0, 0,0,0,0, 255,250,228,253, 0,0,0,0]);
  const check = async (mask,f=fg,b=bg)=>verifySplit(source,await maskPng(Buffer.from(mask),4,1),f,b);
  const counts = {pixels:4,front:1,back:1,mismatches:0,overlap:0};
  assert.deepEqual(await check([255,255,0,255]),counts);
  assert.deepEqual(await check([0,255,0,255]),counts);
  await assert.rejects(check([255,0,0,255]),/RGBA 不符 \(1, 0\)/);
  await assert.rejects(check([1,255,0,255]),/只能是/);
  const stray = await png([21,47,93,0, 0,1,0,0, 255,250,228,253, 0,0,0,0]);
  await assert.rejects(check([255,255,0,255],fg,stray),/RGBA 不符 \(1, 0\)/);
});

test("精确分层拒绝解码后有四通道的索引色和含动画控制块的 PNG",async()=>{
  const raw = {width:3,height:1,channels:4};
  const data = Buffer.from([12,23,34,0, 1,2,3,205, 4,5,6,255]);
  const indexed = await sharp(data,{raw}).png({palette:true}).toBuffer();
  const mask = await maskPng(Buffer.from([0,255,0]),3,1);
  assert.equal(indexed[25],3);
  await assert.rejects(splitPng(indexed,mask),/RGBA/);
  const png = await sharp(data,{raw}).png().toBuffer();
  const control = Buffer.alloc(20);
  control.writeUInt32BE(8);
  control.write("acTL",4);
  control.writeUInt32BE(2,8);
  control.writeUInt32BE(crc32(control.subarray(4,16)),16);
  const animated = Buffer.concat([png.subarray(0,33),control,png.subarray(33)]);
  await assert.rejects(splitPng(animated,mask),/单帧/);
});

test("精确分层拒绝相同轮廓内换色、重叠、漏像素、错尺寸和非灰度蒙版",async()=>{
  const raw = {width:3,height:1,channels:4};
  const png = bytes=>sharp(Buffer.from(bytes),{raw}).png().toBuffer();
  const source = await png([10,20,30,0, 4,50,60,250, 50,40,30,128]);
  const mask = await maskPng(Buffer.from([0,255,0]),3,1);
  const {figure,paper} = await splitPng(source,mask);
  const f = await png(figure), p = await png(paper);
  assert.deepEqual(await verifySplit(source,mask,f,p),{pixels:3,front:1,back:1,mismatches:0,overlap:0});
  const check = (f,p)=>assert.rejects(verifySplit(source,mask,f,p),/RGBA 不符/);
  await check(source,p);
  await check(f,source);
  for(const [buffer,channel] of [[figure,4],[figure,7],[paper,0],[paper,11]]) {
    const edit = Buffer.from(buffer);
    edit[channel] ^= 1;
    if (buffer === figure) await check(await png(edit),p);
    else await check(f,await png(edit));
  }
  await assert.rejects(splitPng(source,source),/灰度蒙版/);
  await assert.rejects(splitPng(source,await maskPng(Buffer.from([0,255,0]),1,3)),/尺寸/);
  await assert.rejects(verifySplit(source,mask,p,f),/RGBA 不符/);
});

async function preciseFixture(t) {
  const fixture = await layerFixture(t);
  const {dir,review,path} = fixture;
  write(path,{...review,status:"需修改"});
  const master = readFileSync(join(dir,"../..",original));
  const maskBytes = Buffer.alloc(720*1080);
  for (let y=0; y<1080; y++) maskBytes.fill(255,720*y+150,720*y+475);
  const mask = await maskPng(maskBytes,720,1080);
  const dst = join(dir,"split");
  await writeSplit(master,mask,dst);
  const sha = key=>createHash("sha256").update(readFileSync(join(dst,key+".png"))).digest("hex");
  const note = {...review, method:"rgba-partition-v1", seed_figure_sha256:review.figure_sha256,
    underpaint_sha256:review.paper_sha256, mask_sha256:sha("mask"), figure_sha256:sha("figure"),
    paper_sha256:sha("paper"), review:"原位拆分"};
  return {...fixture, master, mask, dst, precise:join(dst,"review.json"), note};
}

test("精确层报告齐备才切换，补全背景独立保留，重跑不能覆盖目录",async t=>{
  const {master,mask,run,review,note,precise,dst}=await preciseFixture(t);
  assert.equal((await run()).layers.exact,undefined);
  await assert.rejects(writeSplit(master,mask,dst),{code:"EEXIST"});
  write(precise,note);
  const r=await run();
  assert.equal(r.layers.exact.pixels,720*1080);
  assert.deepEqual(r.layers.coverage,{common:640*970,missing:0,extra:0,ratio:1});
  assert.equal(r.layers.underpaint.sha,review.paper_sha256);
  assert.equal(r.layers.trial.figure.sha,review.figure_sha256);
  assert.equal(r.layers.mask.sha,note.mask_sha256);
  assert.equal(r.layers.trial.status,"需修改");
  assert.equal(r.state,"待复核");
  write(precise,{...note,status:"需修改"});
  assert.equal((await run()).state,"待修");
});

test("精确分层校验依据、蒙版、两层字节、补全背景及独立复核摘要",async t=>{
  const {run,dir,path,note,precise,dst}=await preciseFixture(t);
  for(const key of ["method","source_sha256","selection_sha256","seed_figure_sha256","underpaint_sha256",
    "mask_sha256","figure_sha256","paper_sha256","status","paper","figure","review"]) {
    write(precise,{...note,[key]:""});
    await assert.rejects(run(),/精确分层/);
  }
  write(precise,note);
  const inspection = join(dir,"../../inspection");
  mkdirSync(inspection);
  const file = join(inspection,row.id+".json");
  const qa = {...note,face:"神情",clothes:"肩甲",pose:"托颏",props:"剑",camera:"前景",
    scene:"旗阵",layerReview:"轮廓",imageStatus:"待复核",layerStatus:"待复核"};
  for(const key of ["mask_sha256","underpaint_sha256","paper_sha256","figure_sha256"]) {
    write(file,{...qa,[key]:"过期"});
    await assert.rejects(run(),/独立复核/);
  }
  write(file,qa);
  assert.equal((await run()).inspection.layerReview,"轮廓");
  // Even a newly signed PNG cannot move a single pixel between layers.
  const png = join(dst,"paper.png");
  const {data,info} = await sharp(png).raw().toBuffer({resolveWithObject:true});
  data[4*(720*70+44)] = 0;
  const altered = await sharp(data,{raw:info}).png().toBuffer();
  writeFileSync(png,altered);
  write(precise,{...note,paper_sha256:createHash("sha256").update(altered).digest("hex")});
  await assert.rejects(run(),/RGBA 不符/);
  rmSync(path);
  await assert.rejects(run(),/缺精确分层对应的试稿记录/);
});

test("直接标注选稿可独立拆分，禁止借用或遗留其他稿件的图层记录",async t=>{
  const {run,path,dir,note,precise}=await preciseFixture(t);
  const direct={...note,basis:"selection-only"};
  delete direct.seed_figure_sha256;
  delete direct.underpaint_sha256;
  write(precise,direct);
  await assert.rejects(run(),/试稿记录冲突/);
  rmSync(path);
  write(precise,{...direct,seed_figure_sha256:note.seed_figure_sha256});
  await assert.rejects(run(),/精确分层依据不符/);
  write(precise,direct);
  const r=await run();
  assert.equal(r.layers.underpaint,undefined);
  assert.equal(r.layers.trial,undefined);
  assert.equal(r.layers.exact.mismatches,0);
  const inspection=join(dir,"../../inspection");
  mkdirSync(inspection);
  const file=join(inspection,row.id+".json");
  const qa={...direct,face:"神情",clothes:"肩甲",pose:"托颏",props:"剑",camera:"前景",
    scene:"旗阵",layerReview:"轮廓",imageStatus:"待复核",layerStatus:"待复核"};
  write(file,qa);
  assert.equal((await run()).inspection.layerReview,"轮廓");
  write(file,{...qa,underpaint_sha256:note.underpaint_sha256});
  await assert.rejects(run(),/多出补全背景/);
});

test("三层原位分割、卡位112×160与人物触边分开记录",async()=>{
  const width=8,height=8,rgba=Buffer.alloc(width*height*4),labels=Buffer.alloc(width*height);
  for(let y=1;y<7;y++)for(let x=1;x<7;x++){
    const p=y*width+x;
    rgba.set([x*20,y*20,80,255],p*4);
    labels[p]=x<3?0:x<5?127:255;
  }
  rgba.set([30,40,50,0],0);labels[0]=255;
  rgba.set([80,90,100,127],4*4);
  rgba.set([60,70,80,255],4*3);labels[3]=127;
  const png=await sharp(rgba,{raw:{width,height,channels:4}}).png().toBuffer();
  const mask=await maskPng(labels,width,height),layers=await partitionForeground(png,mask);
  const {evidence,cardImages}=await verifyForeground(png,mask,layers);
  assert.equal(evidence.mismatches,0);
  assert.equal(evidence.overlap,0);
  assert.equal(evidence.geometry.figure.touching,true);
  assert.equal(evidence.geometry.figure.meetsMasterTarget,false);
  assert.equal(evidence.card.mismatches,0);
  for(const bytes of Object.values(cardImages)){
    const m=await sharp(bytes).metadata();assert.equal(m.width,112);assert.equal(m.height,160);
  }
  await assert.rejects(verifyForeground(png,mask,layers,["paper","foreground","figure"]),/顺序|叠放/);
  const badLabels=Buffer.from(labels);badLabels[1]=128;
  await assert.rejects(partitionForeground(png,await maskPng(badLabels,width,height)),/仅允许/);
  const small=await sharp({create:{width:7,height:8,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer();
  await assert.rejects(verifyForeground(png,mask,{...layers,foreground:small}),/尺寸不符/);
  const badStack={...layers,foreground:png};
  const bad=await inspectForeground(png,mask,badStack);
  assert.ok(bad.evidence.overlap>0&&bad.evidence.wrongMember>0);
  await assert.rejects(verifyForeground(png,mask,badStack),/RGBA 不符/);
  const changed=Buffer.from(rgba);changed[4*(3*width+3)]=255;
  const changedPng=await sharp(changed,{raw:{width,height,channels:4}}).png().toBuffer();
  const changedLayers=await partitionForeground(changedPng,mask);
  const visible=await inspectForeground(png,mask,changedLayers);
  assert.ok(visible.evidence.visibleMismatch>0&&visible.evidence.card.mismatches>0);
  const diff=await sharp(visible.cardImages.diff).raw().toBuffer();
  assert.ok(diff.some(v=>v!==0));
});

test("三层对照册绑定前景、卡位摘要、原始蒙版及复核意见，保留两层兼容",async t=>{
  const {dir,review,run}=await layerFixture(t);
  const master=readFileSync(join(dir,"../..",original));
  const plane=Buffer.alloc(720*1080);
  for(let y=0;y<1080;y++){
    plane.fill(127,720*y+150,720*y+400);
    plane.fill(255,720*y+400,720*y+470);
  }
  const mask=await maskPng(plane,720,1080),dst=join(dir,"split3");
  const e=await writeForegroundSplit(master,mask,dst);
  const sha=k=>createHash("sha256").update(readFileSync(join(dst,k+".png"))).digest("hex");
  const note={...review,method:"rgba-partition-v2",basis:"selection-only",order:[...stackOrder],
    mask_sha256:sha("mask"),figure_sha256:sha("figure"),paper_sha256:sha("paper"),
    foreground_sha256:sha("foreground"),foreground:"桌前景"};
  const path=join(dst,"review.json");
  assert.equal((await run()).layers,undefined);
  write(path,note);
  const r=await run(), layers=r.layers;
  assert.equal(layers.foreground.sha,note.foreground_sha256);
  assert.equal(layers.card.width,112);assert.equal(layers.card.height,160);
  assert.equal(layers.card.mismatches,0);
  assert.equal(layers.exact.mismatches,0);
  assert.equal(layers.status,"待复核");
  assert.equal(layers.geometry.master.meetsMasterTarget,true);
  assert.equal(e.sha256.foreground,note.foreground_sha256);
  assert.ok(report([r]).includes("前景层")||report([r]).includes("独立前景"));
  write(path,{...note,foreground_sha256:"wrong"});
  await assert.rejects(run(),/摘要不符/);
  write(path,{...note,order:["paper","foreground","figure"]});
  await assert.rejects(run(),/依据不符 order/);
  write(path,note);
  const inspection=join(dir,"../../inspection");mkdirSync(inspection);
  const q=join(inspection,row.id+".json"),qa={...note,face:"神情",clothes:"肩甲",pose:"托颏",props:"剑",camera:"取景",
    scene:"旗阵",layerReview:"轮廓",imageStatus:"待复核",layerStatus:"待复核"};
  write(q,{...qa,foreground_sha256:undefined});
  await assert.rejects(run(),/前景|foreground_sha256/);
  write(q,qa);assert.equal((await run()).inspection.layerReview,"轮廓");
  const file=join(dst,"card-master.png"),bytes=readFileSync(file);
  writeFileSync(file,Buffer.concat([bytes,Buffer.from([0])]));
  await assert.rejects(run(),/卡位证据已变化/);
  writeFileSync(file,bytes);
  const newReport=join(dir,"audit3");assert.equal((await auditDirectory(master,dst,newReport)).mismatches,0);
  await assert.rejects(auditDirectory(master,dst,newReport),/EEXIST/);
});
