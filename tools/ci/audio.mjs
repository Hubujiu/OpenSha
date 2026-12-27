// Check the packaged assets directly, without requiring private masters,
// a network connection or an operating-system sound device.
import assert from "node:assert/strict";
import { readFileSync,readdirSync } from "node:fs";

const read=path=>readFileSync("art/"+path);
const at=(b,i,n)=>b.toString("ascii",i,i+n);
const samples=[];
function checkPcm(path){
  const b=read(path);
  assert.equal(at(b,0,4),"RIFF",path);
  assert.equal(at(b,8,8),"WAVEfmt ",path);
  assert.equal(at(b,36,4),"data",path);
  assert.equal(b.readUInt32LE(4),b.length-8,path);
  assert.equal(b.readUInt32LE(40),b.length-44,path);
  assert.equal(b.readUInt32LE(16),16,path);
  assert.equal(b.readUInt16LE(20),1,path);
  assert.equal(b.readUInt16LE(22),1,path);
  assert.equal(b.readUInt32LE(24),24000,path);
  assert.equal(b.readUInt32LE(28),48000,path);
  assert.equal(b.readUInt16LE(32),2,path);
  assert.equal(b.readUInt16LE(34),16,path);
  const n=(b.length-44)/2;
  assert.ok(Number.isInteger(n) && n>2400 && n<=48000,path);
  let peak=0,power=0;
  for(let i=44;i<b.length;i+=2) {
    const v=b.readInt16LE(i);
    peak=Math.max(peak,Math.abs(v));power+=v*v;
  }
  assert.ok(peak<32767 && Math.sqrt(power/n)>300,"Clipped or quiet "+path);
  assert.equal(b.readInt16LE(44),0,path);
  assert.equal(b.readInt16LE(b.length-2),0,path);
  assert.ok(samples.every(sample=>!sample.equals(b)),"Duplicate "+path);
  samples.push(b);
  return b.length;
}

// Runtime cues are MPEG-2 Layer III. Header/frame validation also
// detects truncated or mismatched stereo files on non-audio CI runners.
function checkCompressed(path){
  const b=read(path);
  let i=0,frames=0;
  if(at(b,0,3)==="ID3")i=10+b.subarray(6,10).reduce((x,v)=>x*128+v,0);
  const voice=path.startsWith("voice/"),size=voice?192:240;
  const head=i;
  while(i<b.length){
    assert.equal(b.readUInt16BE(i),0xfff3,path);
    assert.equal(b[i+2]&0xfc,voice?0x84:0x94,path);
    assert.equal(b[i+3]>>>6,3,path);
    i+=size+((b[i+2]>>>1)&1);frames++;
  }
  assert.equal(i,b.length,path+" frame");
  assert.equal(at(b,head+13,4),"Info",path);
  assert.equal(b.readUInt32BE(head+21),frames-1,path+" count");
  assert.equal(b.readUInt32BE(head+25),b.length-head,path+" bytes");
  assert.ok(frames>=6 && frames<90,path+" duration");
  assert.ok(samples.every(s=>!s.equals(b)),path+" duplicate");
  samples.push(b);
  return b.length;
}
function checkScore(id,duration){
  const b=read("music/"+id+".mp3");
  let i=0;
  if(at(b,0,3)==="ID3")i=10+b.subarray(6,10).reduce((x,v)=>x*128+v,0);
  let frames=0;
  while(i<b.length) {
    // MPEG-1 Layer III, 96 kbps, 32 kHz. Allow stereo and joint stereo.
    assert.equal(b.readUInt16BE(i),0xfffb,id);
    assert.equal(b[i+2]&0xfc,0x78,id);
    assert.ok((b[i+3]>>>6)<=1,id);
    i+=432+((b[i+2]>>>1)&1);
    frames++;
  }
  assert.equal(i,b.length,id+" truncated frame");
  assert.ok(Math.abs(frames*1152/32000-duration)<.13,id+" duration");
  return b.length;
}
const files=["sfx","voice"].flatMap(dir=>readdirSync("art/"+dir).filter(n=>/\.(wav|mp3)$/.test(n)).map(n=>dir+"/"+n));
const imports=["clips.ts","score.ts"].flatMap(n=>
  [...read(n).toString("utf8").matchAll(/from "\.\/([\w/]+\.(?:wav|mp3))"/g)].map(m=>m[1]));
assert.deepEqual(files.sort(),imports.sort(),"Orphan or missing cues");
assert.equal(files.length,50);
const effects=files.map(f=>f.endsWith(".wav")?checkPcm(f):checkCompressed(f)).reduce((a,b)=>a+b,0);
const music=checkScore("river",68)+checkScore("march",84);
const total=music+effects;
assert.ok(total<=2.7*1024**2,"Review runtime audio budget");
console.log(samples.length+" distinct mono cues, two stereo scores, "+total+" bytes");
