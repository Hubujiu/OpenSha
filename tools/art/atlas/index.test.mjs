import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash} from "node:crypto";
import {readFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import sharp from "sharp";
import {overlap} from "./layers.mjs";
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
