// Deterministic offline material checks. Hue is deliberately unconstrained:
// a different general may wear a different robe.
import sharp from "sharp";
import {createHash} from "node:crypto";

export async function measure(source) {
  const image=sharp(source,{limitInputPixels:24_000_000,failOn:"warning"});
  const {width,height,format,pages=1}=await image.metadata();
  if(!["png","webp","jpeg"].includes(format)||pages!==1) throw Error("Use a single PNG, WebP or JPEG");
  const w=224,h=336,bytes=await image.rotate().flatten({background:"#f6ebd7"}).toColourspace("srgb")
    .resize(w,h,{fit:"fill"}).removeAlpha().raw().toBuffer();
  const gray=new Float32Array(w*h);
  let color=0, chroma=0, total=0, squared=0, shadow=0;
  for(let i=0;i<w*h;i++){
    const r=bytes[3*i],g=bytes[3*i+1],b=bytes[3*i+2];
    const l=.299*r+.587*g+.114*b;
    gray[i]=l;total+=l;squared+=l*l;shadow+=l<44;
    const c=Math.max(r,g,b)-Math.min(r,g,b);
    color+=c;chroma+=c>95;
  }
  let hard=0,noise=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const k=y*w+x;
    const change=Math.abs(gray[k-1]-gray[k+1])+Math.abs(gray[k-w]-gray[k+w]);
    hard+=change>108;
    const residual=gray[k]-(gray[k-1]+gray[k+1]+gray[k-w]+gray[k+w])*.25;
    noise+=Math.min(20,Math.abs(residual));
  }
  const n=w*h,inner=(w-2)*(h-2),mean=total/n;
  return {width,height,mean,contrast:Math.sqrt(Math.max(0,squared/n-mean*mean)),
    dark:shadow/n,color:color/n,vivid:chroma/n,hard:hard/inner,noise:noise/inner,
    content:createHash("sha256").update(bytes).digest("hex")};
}
