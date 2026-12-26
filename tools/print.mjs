// Offline art compiler. Game distributions only contain the finished textures.
// Run from the NSH project root with Node 24+, see docs/art.md.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { catalog, roster } from "../engine/generated.ts";
const require = createRequire(new URL("../.nsh/art-tools/print.cjs",import.meta.url));
const sharp = require("sharp");
const { createCanvas, loadImage, GlobalFonts, Path2D } = require("@napi-rs/canvas");
const src = ".nsh/art-source/", lib = ".nsh/art-tools/", out = "art/";
const num = i => String(i).padStart(2,"0");
const names = "杀 火杀 雷杀 闪 桃 酒 过河拆桥 顺手牵羊 决斗 借刀杀人 无中生有 无懈可击 铁索连环 火攻 万箭齐发 南蛮入侵 桃园结义 五谷丰登 闪电 乐不思蜀 兵粮寸断 诸葛连弩 青釭剑 雌雄双股剑 寒冰剑 古锭刀 贯石斧 青龙偃月刀 丈八蛇矛 方天画戟 朱雀羽扇 麒麟弓 银月枪 八卦阵 仁王盾 藤甲 白银狮子 绝影 爪黄飞电 骅骝 的卢 大宛 赤兔 紫骍 木牛流马".split(" ");
const heroes = "曹操 司马懿 夏侯惇 张辽 许褚 郭嘉 甄姬 刘备 关羽 张飞 诸葛亮 赵云 马超 黄月英 孙权 甘宁 吕蒙 黄盖 周瑜 大乔 陆逊 孙尚香 华佗 吕布 貂蝉".split(" ");
for(const [known, expected] of [[names,catalog.map(x=>x[0])],[heroes,roster.map(x=>x.name)]]) {
  if (known.length!==new Set(expected).size || expected.some(x=>!known.includes(x)))
    throw Error("Update the art mapping for this ruleset");
}
for (const dir of ["cards","heroes","ui"]) mkdirSync(out+dir,{recursive:true});
for (const [alias,file,hash] of [
  ["Brush","mashanzheng-MaShanZheng-Regular.ttf","6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb"],
  ["Script","zcoolxiaowei-ZCOOLXiaoWei-Regular.ttf","a42b620140f493db42f741351dfbf343c0936d58588ee8004b8b2a218d997ff1"]
]) {
  if(createHash("sha256").update(readFileSync(lib+file)).digest("hex")!==hash)throw Error("Check font "+file);
  if(!GlobalFonts.registerFromPath(lib+file,alias))throw Error("Cannot register "+file);
}
const WIDTH=280,HEIGHT=400,INK="#211b17",GILT="#aa7741";
const colorBySlot={weapon:"#594132",armor:"#3d5661",offensive:"#66422c",defensive:"#3f5942",treasure:"#634060"};
const colors=["#8c3023","#225555","#514265","#584737"];
function drawPath(ctx,path,color,weight=0) {
  const p=new Path2D(path);
  if(weight){ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke(p)}
  else {ctx.fillStyle=color;ctx.fill(p)}
}
function centered(ctx,label,face,x,y,width,height,fill,edge,stroke=0) {
  ctx.save();
  ctx.font=face;
  const box=ctx.measureText(label);
  const w=box.actualBoundingBoxLeft+box.actualBoundingBoxRight;
  const h=box.actualBoundingBoxAscent+box.actualBoundingBoxDescent;
  const sx=Math.min(width/w,1),sy=Math.min(height/h,1);
  ctx.translate(x,y);ctx.scale(sx,sy);
  const dx=(box.actualBoundingBoxLeft-box.actualBoundingBoxRight)/2;
  const dy=(box.actualBoundingBoxAscent-box.actualBoundingBoxDescent)/2;
  if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=edge;ctx.lineJoin="round";ctx.strokeText(label,dx,dy)}
  ctx.fillStyle=fill;ctx.fillText(label,dx,dy);ctx.restore();
}
function gradient(ctx,x,y,X,Y,stops) {
  const g=ctx.createLinearGradient(x,y,X,Y);
  for(const [i,c] of stops)g.addColorStop(i,c);
  return g;
}
function diamonds(ctx,x,y,r,fill) {
  drawPath(ctx,`M${x} ${y-r}l${r} ${r}l-${r} ${r}l-${r} -${r}Z`,fill);
}
function frame(ctx) {
  const b=gradient(ctx,0,0,150,390,[[0,"#5a311c"],[.3,"#c1955e"],[.55,"#7a512c"],[.8,"#c69757"],[1,"#775338"]]);
  for (const [d,width,color] of [[1.5,3,"#40251c"],[4.5,3,b],[7.5,1,"#754625"],[11,.8,"#b0824a"]]) {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.strokeRect(d,d,WIDTH-2*d,HEIGHT-2*d);
  }
  for(let i=0;i<4;i++) {
    ctx.save();ctx.translate(i%2?WIDTH:0,i>=2?HEIGHT:0);
    ctx.scale(i%2?-1:1,i>=2?-1:1);
    drawPath(ctx,"M6 41V6H44L39 11H22V16H17V22H11V38Z","#744625");
    drawPath(ctx,"M3 39V3H39 M9 31V9H31 M14 19V14H19","#e9c888",1.5);
    diamonds(ctx,12,12,3,"#ffedbb");
    ctx.restore();
  }
}
// Artwork and typography are independent plates. The soft paper edge hides atlas cuts.
const W=2;
async function printCard(i,img) {
  const [name,family,,,slot,value]=catalog.find(c=>c[0]===names[i]);
  const c=createCanvas(W*WIDTH,W*HEIGHT),ctx=c.getContext("2d");
  ctx.scale(W,W);ctx.imageSmoothingQuality="high";
  ctx.fillStyle=gradient(ctx,0,0,250,395,[[0,"#ffe7be"],[.23,"#fff2d6"],[.57,"#ffeed4"],[.89,"#f6dfb4"],[1,"#e6c187"]]);
  ctx.fillRect(0,0,WIDTH,HEIGHT);
  // Paper fibres and cloud scrolls are baked only once. No per-frame shaders.
  let seed=2227;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let j=0;j<22000;j++){
    const x=rand()*WIDTH,y=rand()*HEIGHT;
    ctx.fillStyle=rand()<.5?"#7c4b1c11":"#fffdee5c";
    ctx.fillRect(x,y,rand()*2,.25+rand());
  }
  for(const [x,y,r] of [[256,33,1],[140,63,-1],[131,30,.72],[87,110,1]]){
    ctx.save();ctx.translate(x,y);ctx.scale(r,Math.abs(r));
    for(let t=0;t<4;t++){
      drawPath(ctx,"M-116 0H-64C-38 0 -24 -36 -3 -24C18 -15 0 8 -12 -3C-18 -10 -9 -16 -6 -11 M-16 7H26C39 7 38 -7 22 -8C12 -13 9 -23 23 -25","#c58f422c",1.05);
      ctx.translate(3,4);ctx.scale(.96,.92);
    }ctx.restore();
  }
  ctx.drawImage(img,7,91,266,266);
  ctx.fillStyle=gradient(ctx,0,90,0,125,[[0,"#fff0d1"],[.2,"#fff0d1f8"],[1,"#fff0d100"]]);ctx.fillRect(6,90,268,35);
  ctx.fillStyle=gradient(ctx,0,330,0,359,[[0,"#f5e0bc00"],[.83,"#f5e0bcfe"],[1,"#f5e0bc"]]);ctx.fillRect(6,330,268,30);
  // Leave the corner index clear for a second reusable plate.
  const accent=name==="火杀"?"#ac2916":name==="雷杀"?"#463263":name==="桃"?"#a12726":INK;
  const len=name.length;
  const size=[0,105,85,66,53,42][len];
  const y=len<3?62:61;
  const cx=len>=3?168:161;
  // The brush typeface lacks two rare characters. Compose their exact radicals
  // instead of falling back to a different platform font for the whole word.
  if(name==="青釭剑"||name==="紫骍"){
    const span=len===3?63:82;
    for(const [j,ch] of Array.from(name).entries()) {
      const x=cx+(j-(len-1)/2)*span;
      const radicals=ch==="釭"?"金工":ch==="骍"?"马辛":"";
      if(!radicals)centered(ctx,ch,size+'px Brush',x,y,span-2,span-1,accent,accent,.8);
      else {
        centered(ctx,radicals[0],size+'px Brush',x-span*.259,y,span*.46,span*.91,accent,accent,2.2);
        centered(ctx,radicals[1],size+'px Brush',x+span*.207,y,span*.54,span*.94,accent,accent,1.7);
      }
    }
  } else centered(ctx,name,size+'px Brush',cx,y,len>=3?188:192,82,accent,accent,len>=3?1.05:.9);
  const tag = ({weapon:"武器  ·  范围 "+value,armor:"防  具",offensive:"坐骑  −1",defensive:"坐骑  +1",treasure:"宝  物"})[slot] || ["基  本","锦  囊","延  时"][family];
  const color=colorBySlot[slot]||colors[family];
  const half=slot==="weapon"?88:slot==="defensive"||slot==="offensive"?70:54;
  ctx.save();ctx.translate(140,365);
  for (const sign of [-1,1]){
    ctx.save();ctx.scale(sign,1);
    const edge=half+13;
    drawPath(ctx,`M${edge} 0H121 M${edge+8} -5H115 M${edge+8} 5H115`,GILT,1.25);
    diamonds(ctx,edge,0,5,GILT);diamonds(ctx,120,0,3,GILT);ctx.restore();
  }
  const trim=(a,h)=>`M-${a} 0 L-${a-12} -${h}H${a-12}L${a} 0L${a-12} ${h}H-${a-12}Z`;
  drawPath(ctx,trim(half+4,19),"#805629");drawPath(ctx,trim(half+2,17.5),"#ffdf92");drawPath(ctx,trim(half,16),color);
  centered(ctx,tag,"26px Script",0,-.4,half*2-29,24,"#ffedc6","#ffedc6",.6);
  ctx.restore();frame(ctx);
  await sharp(c.toBuffer("image/png")).resize(WIDTH,HEIGHT).webp({quality:88,effort:6,smartSubsample:true}).toFile(out+"cards/c"+num(i)+".webp");
}


const indices = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const pipShape=[
  "M0 -19C-5 -11 -18 -4 -18 5C-18 15 -7 17 -2 10L-6 19H6L2 10C7 17 18 15 18 5C18 -4 5 -11 0 -19Z",
  "M0 18C-2 15 -19 4 -19 -7C-19 -20 -5 -21 0 -12C5 -21 19 -20 19 -7C19 4 2 15 0 18Z",
  "M-2 -2C-15 -15 0 -23 6 -17C11 -13 9 -6 2 -2C15 -12 25 3 15 11C11 14 4 13 2 8L7 19H-7L-2 8C-6 16 -18 13 -18 4C-18 -5 -10 -8 -2 -2Z",
  "M0 -20L16 0L0 20L-16 0Z",
];
async function printPips(){
  const c=createCanvas(56*13*2,96*4*2),ctx=c.getContext("2d");ctx.scale(2,2);
  for(let row=0;row<4;row++)for(let col=0;col<13;col++){
    const paint=row%2?"#bc1a19":"#14181c";
    ctx.save();ctx.translate(col*56+28,row*96);
    centered(ctx,indices[col],"bold 54px Georgia, serif",0,26,49,43,paint,paint,.65);
    ctx.translate(0,69);drawPath(ctx,pipShape[row],paint);
    ctx.restore();
  }
  await sharp(c.toBuffer("image/png")).resize(728,384).webp({lossless:true,effort:6}).toFile(out+"ui/pips.webp");
}
async function exportImages() {
  const imports=[],lookup=[];
  for(const [prefix,arr,folder,constant] of [["c",names,"cards","faces"],["h",heroes,"heroes","portraits"],["s",names,"small","smallFaces"],["p",heroes,"small","smallPortraits"]]) {
    lookup.push("export const "+constant+": Readonly<Record<string, typeof c00>> = {");
    for(const [i,n] of arr.entries()){
      const id=prefix+num(i);
      imports.push(`import ${id} from "./${folder}/${id}.webp";`);
      lookup.push(`  "${n}": ${id},`);
    }
    lookup.push("};");
  }
  writeFileSync(out+"assets.ts",['// Generated by tools/print.mjs, keyed by printed name rather than deck position.',
    ...imports,"",...lookup,""].join("\n"));
}
const target=process.argv[2]||"all";
if(["cards","all"].includes(target)){
  await printPips();
  for(let i=0;i<names.length;i++){
    const file=src+"cards-"+num(1+Math.floor(i/6))+".png";
    const left=i%3*512+6,top=Math.floor(i%6/3)*512+6;
    const img=await loadImage(await sharp(file).extract({left,top,width:500,height:500}).png().toBuffer());
    await printCard(i,img);
  }
  console.log("Printed "+names.length+" faces, one pip sheet, "+catalog.length+" cards");
}
if(["heroes","all"].includes(target)){
  for(let i=0;i<heroes.length;i++) {
    const art=sharp(src+"heroes-"+num(1+Math.floor(i/4))+".png");
    if(i<24)art.extract({left:512*(i%2)+6,top:Math.floor(i%4/2)*768+9,width:500,height:750});
    await art.resize(360,540).webp({quality:86,effort:6,smartSubsample:true}).toFile(out+"heroes/h"+num(i)+".webp");
  }
  await sharp(src+"table.png").resize(1452,660).webp({quality:80,effort:6}).toFile(out+"ui/table.webp");
  console.log("Printed "+heroes.length+" portraits and one game table");
}
await exportImages();


if(["all","heroes","ui"].includes(target)) {
  // One shared atlas for the traditional title tabs. Transparent, still legible
  // on high contrast art. Render the name independently of system fonts.
  const c=createCanvas(5*60*2,5*228*2),g=c.getContext("2d");
  g.scale(2,2);
  for(const [i,n] of heroes.entries()){
    const h=roster.find(hero=>hero.name===n);
    const paint=({魏:["#5087c8","#19294c"],蜀:["#379f79","#103b34"],吴:["#cb5030","#661618"],群:["#905980","#3c233e"]})[h.faction];
    g.save();g.translate(i%5*60,Math.floor(i/5)*228);
    const height=52+52*n.length;
    const path=`M3 0H57V${height}L30 ${height+17}L3 ${height}Z`;
    drawPath(g,path,gradient(g,5,3,35,height,[[0,paint[0]],[.38,paint[1]+"fc"],[1,"#140f12d9"]]));
    drawPath(g,path,"#150c05",5);
    drawPath(g,path,gradient(g,0,0,50,height,[[0,"#9b5d2b"],[.25,"#fff2a6"],[.5,"#c18145"],[1,"#fdde93"]]),2.8);
    drawPath(g,`M7 0V${height-4}L30 ${height+12}L53 ${height-4}V0`,"#ead3ac88",.85);
    drawPath(g,"M6 49H22L30 54L38 49H54","#f5ce83",1.5);
    diamonds(g,30,49,3,"#ffebaa");
    centered(g,h.faction,"41px Brush",30,26,42,40,"#fff5bd","#1a0c08",2.2);
    for (let j=0;j<n.length;j++){
      const ch=n[j],y=80+51*j;
      if(ch==="惇"){
        drawPath(g,`M14 ${y-18}l4 -2l-1 40l-3 2zM12 ${y-10}q2 9 -4 12L7 ${y-2}zM19 ${y-11}l6 6l-3 3z`,"#fff2cd");
        centered(g,"享","51px Brush",36,y,30,46,"#fff2cd","#100907",1.6);
      }else centered(g,ch,"49px Brush",30,y,45,46,"#fff2cd","#100907",2.8);
    }
    diamonds(g,30,height+4,4,"#ffebaa");
    g.restore();
  }
  await sharp(c.toBuffer("image/png")).resize(300,1140).webp({quality:93,effort:6,alphaQuality:90,smartSubsample:true}).toFile(out+"ui/tabs.webp");
  const gem=createCanvas(100,100),cx=gem.getContext("2d");
  const gemPath="M52 4 C115 7 110 90 29 96 Q39 84 38 76 C-4 66 -11 7 52 4Z";
  drawPath(cx,gemPath,"#1b130c");
  const grad=cx.createRadialGradient(28,22,2,48,46,50);
  for(const [k,value] of [[0,"#ffffff"],[.25,"#d2ffae"],[.42,"#42f79d"],[.63,"#0ac466"],[.81,"#04743b"],[1,"#012e21"]])
    grad.addColorStop(k,value);
  drawPath(cx,gemPath,grad);
  drawPath(cx,gemPath,"#26140a",7);
  drawPath(cx,gemPath,"#f4d48c",2);
  drawPath(cx,"M17 36 Q29 2 64 17 Q35 17 17 36Z","#fffddc");
  drawPath(cx,"M75 50Q81 78 44 86Z","#9fff51aa");
  await sharp(gem.toBuffer("image/png")).resize(48,48).webp({lossless:true}).toFile(out+"ui/jade.webp");
}


if(["all","launch"].includes(target)) {
  // Resize the old print masters to the largest display size used in the app.
  for(const [id,width] of [["banquet",1584],["title",960],["start",960]]){
    await sharp(id+".png").resize(width).webp({quality:id==="banquet"?86:94,
      alphaQuality:95,effort:6,smartSubsample:true}).toFile(out+"ui/"+id+".webp");
  }
}


if(["all","cards","heroes","small"].includes(target)) {
  mkdirSync(out+"small",{recursive:true});
  for(const [arr,prefix,id,w] of [[names,"cards/c","s",168],[heroes,"heroes/h","p",192]]){
    for(const i of arr.keys()){
      const file=out+prefix+num(i)+".webp";
      await sharp(file).resize(w).webp({quality:85,effort:6,smartSubsample:true}).toFile(out+"small/"+id+num(i)+".webp");
    }
  }
}
