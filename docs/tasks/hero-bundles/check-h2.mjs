// From the repository root. No private masters or network required.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const seen=new Set();
for(const [page,rev,skills,count] of [
  [12409,35968,["sk-12410"],0],
  [2973,27963,["sk-4835"],7],
  [13237,38562,["sk-13244","sk-13241"],9]
]){
  const unit="msgs-"+page,key=unit+"-classic";
  const data=JSON.parse(readFileSync(new URL("./deliveries/"+unit+".json",import.meta.url),"utf8"));
  assert.equal(data.version_key,key);
  assert.equal(data.revision,rev);
  assert.deepEqual(data.skills.map(s=>s.skillId),skills);
  const tasks=new Set([...skills,"intro","death","win"].map(k=>key+"-"+k));
  assert.deepEqual(new Set(data.lines.map(l=>l.work_item)),tasks);
  const addresses=new Set();
  let recorded=0;
  for(const {address:a,delivery,approved,subtitle,work_item} of data.lines){
    assert.equal(a.versionKey,key);
    assert.equal(work_item,key+"-"+(a.skillId??a.kind));
    assert.equal(approved,false);
    assert.ok(subtitle.trim());
    const id=JSON.stringify(a);
    assert.ok(!addresses.has(id));
    addresses.add(id);
    if(!delivery)continue;
    recorded++;
    const suffix=a.branchId==="base"?"":"-"+a.branchId;
    assert.equal(delivery.audio,"art/voice/hero/"+unit+"/classic/"+a.kind+"__"+(a.skillId??"base")+suffix+"__01.wav");
    const b=readFileSync(delivery.audio);
    const digest=createHash("sha256").update(b).digest("hex");
    assert.equal(delivery.sha256,digest);
    assert.ok(!seen.has(digest));
    seen.add(digest);
    assert.equal(b.toString("ascii",0,4),"RIFF");
    assert.equal(b.readUInt32LE(4)+8,b.length);
    assert.equal(b.toString("ascii",8,16),"WAVEfmt ");
    assert.equal(b.readUInt16LE(20),1);
    assert.equal(b.readUInt16LE(22),1);
    assert.equal(b.readUInt32LE(24),24000);
    assert.equal(b.readUInt16LE(34),16);
    assert.equal(b.toString("ascii",36,40),"data");
    assert.equal(b.readUInt32LE(40),144000);
    assert.equal(b.length,144044);
    let peak=0;
    for(let i=44;i<b.length;i+=2){
      const sample=Math.abs(b.readInt16LE(i));
      if(i<1004||i>=b.length-960)assert.ok(sample<500);
      peak=Math.max(peak,sample);
    }
    assert.ok(peak>10000&&peak<30000);
  }
  assert.equal(recorded,count);
  console.log(key,tasks.size,"tasks",addresses.size,"lines",recorded,"recordings");
}
