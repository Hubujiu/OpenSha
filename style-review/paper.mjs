// Renders one proof. This is independent of the pack compiler and loads no game logic.
import {separate} from "./separate.mjs";
import {heroProof} from "./paper-hero.mjs";
import {createRequire} from "node:module";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
process.chdir(fileURLToPath(new URL(".",import.meta.url)));
const req=createRequire(new URL("../tools/art/proof.cjs",import.meta.url));
const {createCanvas,GlobalFonts,Path2D,convertSVGTextToPath}=req("@napi-rs/canvas");
const sharp=req("sharp");
const write=(file,data)=>writeFileSync(file,data);
const paths=JSON.parse(readFileSync("../tools/art/fonts.json","utf8"));
for(const {alias,file,sha256} of paths){
  const path=resolve("../.nsh/art-tools",file);
  if(createHash("sha256").update(readFileSync(path)).digest("hex")!==sha256)throw Error("Unexpected font "+file);
  if(!GlobalFonts.registerFromPath(path,alias))throw Error("Missing "+file);
}
// CI prints to scratch space and never writes accepted plates or references.
const check=process.argv.includes("--check");
const out=check?"../.nsh/ci/reprint/preview/":"../../dist/style-review/v5/";
mkdirSync(out,{recursive:true});
const svg=(w,h,content)=>`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${content}</svg>`;
const img=(b,type="jpeg")=>"data:image/"+type+";base64,"+b.toString("base64");
const fontPath=(str,family)=>{
  const content=svg(3000,310,`<text x="0" y="249" font-size="210" font-family="${family}">${str}</text>`);
  const result=convertSVGTextToPath(Buffer.from(content)).toString();
  const shapes=Array.from(result.matchAll(/<path [^>]*d="([^"]+)"/g),m=>m[1]);
  if(shapes.length!==1)throw Error("Use a single supported character "+str);
  const d=shapes[0];
  return {d,bounds:new Path2D(d).computeTightBounds()};
};
function glyph(str,x,y,w,h,fill="#1b1522",family="brush",angle=0,outline=0) {
  const {d,bounds:[x1,y1,x2,y2]}=fontPath(str,family);
  return `<path fill="${fill}" stroke="${fill}" stroke-linejoin="round" stroke-width="${outline}" transform="translate(${x} ${y}) rotate(${angle}) scale(${w/(x2-x1)} ${h/(y2-y1)}) translate(${-(x2+x1)/2} ${-(y2+y1)/2})" d="${d}"/>`;
}

// Matte paper proof, kept separate from the old bronze study.
const assets=check?"../.nsh/ci/reprint/paper/":"assets/paper/";
mkdirSync(assets,{recursive:true});
const image=async name=>img(await sharp("masters/paper-"+name+".png")
  .jpeg({quality:94,mozjpeg:true,chromaSubsampling:"4:4:4"}).toBuffer());
const paper=await image("stock"),thunder=await image("thunder"),portrait=await image("xiahou");
const ink="#262828",indigo="#293951",red="#ab4232";
const defs=`<defs>
  <clipPath id="cut"><rect x="1" y="1" width="838" height="1198" rx="43"/></clipPath>
  <linearGradient id="wash" x2="0" y2="1">
    <stop stop-color="#000"/><stop offset=".092" stop-color="#fff"/><stop offset=".82" stop-color="#fff"/><stop offset="1" stop-color="#000"/>
  </linearGradient>
  <linearGradient id="portrait-wash" x2="0" y2="1">
    <stop stop-color="#000"/><stop offset=".087" stop-color="#fff"/><stop offset=".79" stop-color="#fff"/><stop offset="1" stop-color="#171717"/>
  </linearGradient>
  <linearGradient id="edge" x2="1" y2="0">
    <stop stop-color="#333"/><stop offset=".069" stop-color="#fff"/><stop offset=".944" stop-color="#fff"/><stop offset="1" stop-color="#333"/>
  </linearGradient>
  <linearGradient id="margin" x2="1" y2="0">
    <stop stop-color="#000"/><stop offset=".12" stop-color="#242424"/><stop offset=".27" stop-color="#fff"/><stop offset="1" stop-color="#fff"/>
  </linearGradient>
  <mask id="card-wash"><rect width="840" height="840" y="252" fill="url(#wash)"/></mask>
  <mask id="side-wash"><rect width="840" height="1200" fill="url(#edge)"/></mask>
  <mask id="left-wash"><rect width="840" height="1200" fill="url(#margin)"/></mask>
  <mask id="hero-wash"><rect width="840" height="1200" fill="url(#portrait-wash)"/></mask>
</defs>`;
function drawBase(id,art="",data=""){
 return svg(840,1200,`<title>${id}</title>${defs}
   <g clip-path="url(#cut)">
     <image id="stock" width="840" height="1200" xlink:href="${paper}" preserveAspectRatio="xMidYMid slice"/>
     ${art}
     ${data}
   </g>
   <rect id="paper-edge" x="2" y="2" width="836" height="1196" rx="42" fill="none" stroke="#75634d" stroke-opacity=".17" stroke-width="2"/>
 `);
}
const base=drawBase("纸牌基座");
const rank=`<g id="pip" fill="${ink}" opacity=".96">
  <path d="M68 63h82l-6 20H80l-2 32q12-10 31-10 47 0 47 37 0 40-50 40-18 0-31-6-13-6-13-17c0-17 23-19 26 0 2 10 9 14 19 14 17 0 22-15 22-30 0-18-6-29-24-29q-18 0-31 17l-9-4z" transform="translate(-4 -9) scale(.89 .815)"/>
  <path transform="translate(93 201) scale(1.04)" d="M-5 -6 C-29 -22 -20 -45 0 -45 C23 -45 28 -18 5 -6 L6 -3 Q28 -21 40 -4 C59 26 20 43 5 17 L4 18 Q5 30 17 41 H-17 Q-6 30 -4 18 L-5 17 C-20 43 -59 26 -40 -4 Q-28 -21 -6 -3Z"/>
</g>`;
const category=`<g id="basic-seal" transform="translate(682 109) rotate(3)" fill="none" opacity=".93">
  <path d="M-4 0Q7-3 34-2L64 -1Q68 51 65 120Q38 122 -4 119L-5 57Z" stroke="${red}" stroke-linecap="round" stroke-width="4"/>
  ${glyph("基",31,31,50,47,red,"brush",-2,2.3)}
  ${glyph("本",31,87,52,47,red,"brush",-2,2.4)}
</g>`;
const cardTitle=`<g id="name" opacity=".94">
    ${glyph("雷",323,142,188,191,indigo,"brush",-3,1)}
    ${glyph("杀",536,141,236,218,ink,"brush",1,1.1)}
  </g>`;
const cardInk=`<g id="lettering">${rank}${cardTitle}${category}</g>`;
const illustration=`<g id="illustration" mask="url(#side-wash)"><image x="0" y="252" width="840" height="840" mask="url(#card-wash)" xlink:href="${thunder}"/></g>`;
const card=drawBase("雷杀 · 梅花五",illustration,cardInk);
await separate({svg,sharp,assets,glyph,cardArt:defs+illustration,cardTitle,category});
const {assemble,layers}=heroProof({svg,paper,portrait,glyph});
const hero=assemble(4);
for(const [id,[size,content]] of Object.entries(layers)){
  const source=svg(size.width,size.height,content);
  const width=Math.round(size.width*(["binding","portrait"].includes(id)?2/3:1.5));
  await sharp(Buffer.from(source),{density:144}).resize(width).webp({
    quality:91,smartSubsample:true,effort:6,lossless:id!=="portrait"&&id!=="binding"
  }).toFile(assets+id+".webp");
}
const {loadImage}=req("@napi-rs/canvas");
for(const [name,source] of Object.entries({base,thunder:card,xiahou:hero})){
  write(out+name+".svg",source);
  await sharp(Buffer.from(source),{density:108}).resize(840,1200).png().toFile(out+name+".png");
  await sharp(out+name+".png").resize(560,800).webp({quality:90,smartSubsample:true,effort:6}).toFile((name==="base"?assets:out)+name+".webp");
}
await sharp("masters/paper-xiahou.png").jpeg({quality:95,mozjpeg:true,chromaSubsampling:"4:4:4"}).toFile(out+"xiahou-art.jpg");
await sharp("masters/paper-xiahou.png").resize(720).webp({quality:90,smartSubsample:true,effort:6}).toFile(assets+"xiahou-art.webp");


// A neutral linen mat and the shadow from a single die-cut paper sheet.
// Master PNGs above contain neither the mock table nor a dropped shadow.
let seed=3811;
const r=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
const W=2020,H=1000;
const cloth=createCanvas(W,H),ctx=cloth.getContext("2d"),px=ctx.createImageData(W,H);
const threads=Array.from({length:W+H+10},()=>r());
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=4*(x+W*y),dx=x/W,dy=y/H;
  const thread=2.65*Math.sin(1.12*x+.25*Math.sin(.108*y))+2.9*Math.cos(.96*y+.15*Math.cos(.22*x));
  const v=64+thread+(r()+r()-1)*5+(threads[x]+threads[W+y]-1)*3+34*(1-dx)*(1-dy)
      +11*Math.exp(-22*(dx+dy*.32-.49)**2)-13*Math.exp(-22*(dx+dy*.25-1.15)**2)-12*dy;
  px.data[k]=v*1.015;px.data[k+1]=v*.997;px.data[k+2]=v*.918;px.data[k+3]=255;
}
ctx.putImageData(px,0,0);
await sharp(cloth.toBuffer("image/png")).resize(1440).webp({quality:91,effort:6}).toFile(assets+"cloth.webp");
const row=createCanvas(402,188),mini=row.getContext("2d");
mini.fillStyle="#4b4a43";mini.fillRect(0,0,402,188);
for(const [i,name] of ["base","thunder","xiahou"].entries()){
  const paperCard=await loadImage(out+name+".png");
  ctx.save();ctx.translate(362+i*648,500+[1,-5,2][i]);ctx.rotate([-.027,.009,.032][i]);
  for(const [x,y,blur,a] of [[5,14,21,.32],[2,5,5,.40],[1,3,1.7,.32]]){
    ctx.save();ctx.shadowColor="rgba(18,14,9,"+a+")";ctx.shadowBlur=blur;ctx.shadowOffsetX=x;ctx.shadowOffsetY=y;
    ctx.fillStyle="#ded6c3";ctx.beginPath();ctx.roundRect(-293,-418,586,837,29);ctx.fill();ctx.restore();
  }
  ctx.beginPath();ctx.roundRect(-293,-416,586,838,30);ctx.fillStyle="#c8bca9";ctx.fill();
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(paperCard,-294,-420,588,840);ctx.restore();
  const icon=await sharp((name==="base"?assets:out)+name+".webp").resize(112,160).webp({quality:88,smartSubsample:true}).toBuffer();
  mini.drawImage(await loadImage(icon),i*130+15,14);
}
write(out+"review.jpg",await sharp(cloth.toBuffer("image/png")).jpeg({quality:94,mozjpeg:true,chromaSubsampling:"4:4:4"}).toBuffer());
write(out+"size.png",row.toBuffer("image/png"));

if(check){
  const {readdirSync}=await import("node:fs");
  const {default:assert}=await import("node:assert/strict");
  const approved="assets/paper/";
  assert.deepEqual(readdirSync(assets).sort(),readdirSync(approved).sort(),"Plate inventory changed");
  for(const name of readdirSync(approved)){
    const a=readFileSync(approved+name), b=readFileSync(assets+name);
    assert.ok(a.equals(b),name+" differs from the checked-in print. Inspect the source and reprint intentionally.");
  }
  console.log("Verified "+readdirSync(approved).length+" independent plates against their sources.");
}
