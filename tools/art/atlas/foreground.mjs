
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import sharp from "sharp";
import {decode} from "./split.mjs";

export const stackOrder = Object.freeze(["paper","figure","foreground"]);
const digest = b => createHash("sha256").update(b).digest("hex");
const labels = new Map([[0,"paper"],[127,"figure"],[255,"foreground"]]);
const raw = (width,height,channels=4) => ({width,height,channels});
const encode = (data,width,height) => sharp(data,{raw:raw(width,height)}).png({compressionLevel:5,adaptiveFiltering:true}).toBuffer();
const role = (mask, alpha) => {
  assert.ok(labels.has(mask),"三层蒙版仅允许 0、127、255");
  return alpha === 0 ? "paper" : labels.get(mask);
};

export async function partitionForeground(selection, mask) {
  const master = await decode(selection,false), plane = await decode(mask,true,master);
  const layers = Object.fromEntries(stackOrder.map(k => [k,Buffer.alloc(master.data.length)]));
  for (let p=0,i=0;p<plane.data.length;p++,i+=4) {
    master.data.copy(layers[role(plane.data[p],master.data[i+3])],i,i,i+4);
  }
  return Object.fromEntries(await Promise.all(stackOrder.map(async k=>[k,await encode(layers[k],master.width,master.height)])));
}

function geometry(data,width,height) {
  let minX=width,minY=height,maxX=-1,maxY=-1,count=0;
  for (let p=0,i=3;p<width*height;p++,i+=4) {
    if (data[i]<128) continue;
    const x=p%width,y=Math.floor(p/width);
    minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);count++;
  }
  const margins=count ? [minX,minY,width-1-maxX,height-1-maxY] : null;
  const thresholds=[Math.ceil(width*.03),Math.ceil(height*.03),Math.ceil(width*.03),Math.ceil(height*.03)];
  return {count,margins,thresholds,touching:!!margins?.includes(0),meetsMasterTarget:!!margins?.every((v,i)=>v>=thresholds[i])};
}

// Use a separate source-over oracle to inspect the proposed visible stack.
// Logical membership is checked independently against the ternary mask;
// exclusive partition also preserves RGB beneath zero alpha in the paper layer.
function blendPixel(target,src,i) {
  const a=src[i+3], b=target[i+3];
  if (!a) return;
  if (!b || a===255) {src.copy(target,i,i,i+4);return;}
  const scale=a*255+b*(255-a);
  for (let k=0;k<3;k++) target[i+k]=Math.round((src[i+k]*a*255+target[i+k]*b*(255-a))/scale);
  target[i+3]=Math.round(scale/255);
}

async function mini(data,width,height) {
  // A deterministic offline 112 × 160 contain raster, not a device screenshot.
  return sharp(data,{raw:raw(width,height)}).resize(112,160,{fit:"contain",background:{r:0,g:0,b:0,alpha:0}})
    .raw().toBuffer({resolveWithObject:true});
}

export async function inspectForeground(selection,mask,layers,order=stackOrder) {
  assert.deepEqual(order,[...stackOrder],"前景层必须在人物后叠放：paper → figure → foreground");
  assert.deepEqual(Object.keys(layers).sort(),[...stackOrder].sort(),"三层文件缺失或多余");
  const master=await decode(selection,false),plane=await decode(mask,true,master);
  const {width,height}=master;
  const decoded=Object.fromEntries(await Promise.all(stackOrder.map(async k=>[k,(await decode(layers[k],false,master)).data])));
  const geometryByRole=Object.fromEntries([["master",master.data],...Object.entries(decoded)].map(([k,d])=>[k,geometry(d,width,height)]));
  const composed=Buffer.alloc(master.data.length);
  const counts={mismatches:0,overlap:0,missing:0,extra:0,wrongMember:0,visibleMismatch:0};
  let firstMismatch=null;
  for (let p=0,i=0;p<plane.data.length;p++,i+=4) {
    const expected=role(plane.data[p],master.data[i+3]);
    const occupied=stackOrder.filter(k=>decoded[k][i+3]!==0);
    if(occupied.length>1) counts.overlap++;
    if(master.data[i+3] && !occupied.length) counts.missing++;
    if(!master.data[i+3] && occupied.length) counts.extra++;
    const original=master.data.readUInt32LE(i);
    const bad=stackOrder.some(k=>decoded[k].readUInt32LE(i)!==(k===expected?original:0));
    if(bad) {
      counts.mismatches++;
      if(firstMismatch===null) firstMismatch=[p%width,Math.floor(p/width)];
    }
    if(occupied.some(k=>k!==expected)) counts.wrongMember++;
    for(const k of order) blendPixel(composed,decoded[k],i);
    const ma=master.data[i+3],ca=composed[i+3];
    if(ma!==ca || (ma&&master.data.readUInt32LE(i)!==composed.readUInt32LE(i))) counts.visibleMismatch++;
  }
  const [a,b]=await Promise.all([mini(master.data,width,height),mini(composed,width,height)]);
  for(const {info,data} of [a,b]) {
    assert.equal(info.width,112);assert.equal(info.height,160);assert.equal(info.channels,4);assert.equal(data.length,112*160*4);
  }
  const diff=Buffer.alloc(a.data.length);let cardMismatch=0;
  for(let i=0;i<diff.length;i+=4) {
    const alpha=a.data[i+3];
    if(alpha===b.data[i+3] && (!alpha || a.data.readUInt32LE(i)===b.data.readUInt32LE(i))) continue;
    cardMismatch++;diff[i]=255;diff[i+3]=255;
  }
  const cardImages=Object.fromEntries(await Promise.all([["master",a.data],["composite",b.data],["diff",diff]].map(async ([k,d])=>[k,await encode(d,112,160)])));
  const evidence={
    method:"rgba-partition-v2",order:[...stackOrder],width,height,
    sha256:{selection:digest(selection),mask:digest(mask),...Object.fromEntries(stackOrder.map(k=>[k,digest(layers[k])]))},
    geometry:geometryByRole,pixels:width*height,...counts,firstMismatch,
    card:{width:112,height:160,method:"sharp-contain-transparent",mismatches:cardMismatch,
      sha256:Object.fromEntries(Object.entries(cardImages).map(([k,v])=>[k,digest(v)]))}
  };
  return {evidence,cardImages};
}

export async function verifyForeground(selection,mask,layers,order=stackOrder) {
  const out=await inspectForeground(selection,mask,layers,order), e=out.evidence;
  for(const k of stackOrder) assert.ok(e.geometry[k].count,k+" 层需要可见像素；无前景请走兼容两层流程");
  assert.equal(e.mismatches,0,"图层与选稿或蒙版 RGBA 不符，首处 "+e.firstMismatch+"，交叠 "+e.overlap);
  assert.equal(e.visibleMismatch,0,"可见叠放结果与选稿不符");
  assert.equal(e.card.mismatches,0,"112 × 160 卡位采样存在差异");
  return out;
}

function saveNew(directory, files) {
  mkdirSync(directory);
  for(const [name,b] of Object.entries(files)) writeFileSync(join(directory,name),b,{flag:"wx"});
}
const filesFor = ({evidence,cardImages}) => ({
  ...Object.fromEntries(Object.entries(cardImages).map(([k,b])=>["card-"+k+".png",b])),
  "evidence.json":JSON.stringify(evidence,null,2)+"\n"
});

export async function writeForegroundSplit(selection,mask,directory) {
  const layers=await partitionForeground(selection,mask), out=await verifyForeground(selection,mask,layers);
  saveNew(directory,{...Object.fromEntries(Object.entries(layers).map(([k,b])=>[k+".png",b])),
    "mask.png":mask,...filesFor(out)});
  return out.evidence;
}

// Audit of already-produced layers: write to a *new* private directory.
// Even a failed check leaves visual evidence without touching candidates.
export async function auditDirectory(selection,directory,reportDirectory) {
  const mask=readFileSync(join(directory,"mask.png"));
  const layers=Object.fromEntries(stackOrder.map(k=>[k,readFileSync(join(directory,k+".png"))]));
  const out=await inspectForeground(selection,mask,layers);
  saveNew(reportDirectory,filesFor(out));
  return out.evidence;
}

if(import.meta.main) {
  const [command,source,input,out,...extra]=process.argv.slice(2);
  if(!out||extra.length||!["split","audit"].includes(command)) throw Error(
    "用法: node tools/art/atlas/foreground.mjs split 选稿.png 三值蒙版.png 新目录\n"+
    "或: node tools/art/atlas/foreground.mjs audit 选稿.png 三层目录 新报告目录");
  const selection=readFileSync(source);
  const result=command==="split"?await writeForegroundSplit(selection,readFileSync(input),out):await auditDirectory(selection,input,out);
  console.log(JSON.stringify(result,null,2));
  if(result.mismatches||result.visibleMismatch||result.card.mismatches||stackOrder.some(k=>!result.geometry[k].count)) process.exitCode=1;
}
