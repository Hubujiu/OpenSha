// Only the three coordinator-approved pilot rows. Do not import private masters.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
const seen=new Set(),addresses=new Set();
for(const [id,revision,skills,count] of [
  [4743,35663,["sk-4744","sk-4745"],7],
  [4367,33910,["sk-4369","sk-4368"],0],
  [3670,38095,["sk-3674","sk-3676"],11],
]){
  const unit="msgs-"+id,versionKey=unit+"-classic",dir="art/voice/hero/"+unit+"/classic/";
  const d=JSON.parse(readFileSync("docs/tasks/hero-bundles/deliveries/"+unit+".json"));
  assert.equal(d.versionKey,versionKey);
  assert.equal(d.revision,revision);
  assert.deepEqual(d.skills.map(s=>s.skillId),skills);
  const kinds=new Set(),files=[];
  for(const row of d.voice){
    const {address:a,take,subtitle,audio}=row;
    assert.equal(a.versionKey,versionKey);
    assert.equal(a.sourceId,a.kind==="skill"?"printed":"hero");
    assert.ok(subtitle.trim() && take===1 && !row.approved);
    assert.ok(a.kind==="skill"?skills.includes(a.skillId):!a.skillId);
    kinds.add(a.skillId??a.kind);
    const key=JSON.stringify([a.versionKey,a.kind,a.skillId,a.sourceId,a.branchId,take]);
    assert.ok(!addresses.has(key));addresses.add(key);
    if(!audio){assert.equal(count,0);continue}
    const suffix=a.branchId==="base"?"":"-"+a.branchId;
    const name=a.kind+"__"+(a.skillId??"base")+suffix+"__01.wav";
    assert.equal(audio,dir+name);files.push(name);
    const b=readFileSync(audio);
    const hash=createHash("sha256").update(b).digest("hex");
    assert.equal(hash,row.sha256);
    assert.ok(!seen.has(hash));seen.add(hash);
    assert.equal(b.toString("ascii",8,16),"WAVEfmt ");
    assert.equal(b.toString("ascii",36,40),"data");
    assert.equal(b.readUInt32LE(40),b.length-44);
    assert.equal(b.readUInt16LE(20),1);
    assert.equal(b.readUInt16LE(22),1);
    assert.equal(b.readUInt32LE(24),24000);
    assert.equal(b.readUInt16LE(34),16);
    let peak=0,power=0;
    const n=(b.length-44)/2;
    assert.equal(n,91200);
    for(let j=0;j<n;j++){
      const v=Math.abs(b.readInt16LE(44+2*j));
      if(j<1200 || j>=n-1200)assert.ok(v<500);
      peak=Math.max(peak,v);power+=v*v;
    }
    assert.equal(peak,row.peak);
    assert.ok(peak<32767 && Math.sqrt(power/n)>300);
    assert.equal(Number((10*Math.log10(power/n/32768**2)).toFixed(2)),row.rmsDbfs);
  }
  assert.deepEqual([...kinds],["intro",...skills,"death","win","loss","draw"]);
  assert.equal(files.length,count);
  if(count)assert.deepEqual(readdirSync(dir).sort(),files.sort());
}
console.log(addresses.size+" unique addresses, "+seen.size+" checked mono takes");
