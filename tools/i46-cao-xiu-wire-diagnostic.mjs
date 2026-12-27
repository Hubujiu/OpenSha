// Read-only wire compatibility diagnostic. Do not replace the real host or Lean gate.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const pin="0181c96fb4f4b11a1cd6178640eee6fcfc5020d0",historical={"accept":{"traceSHA":"817ece34f7f90dfc374d3764613afae1e7e80307b0bbbcaba2d6d5ca2ee59de0","saveSHA":"9706063891b49f44c5920a236807172a26449d6f42880ac1ea70a30c056747f4","steps":210},"decline":{"traceSHA":"6eab777a7540deaa354c04208828853564644bd7dd1dcbe92d6f521952a24d35","saveSHA":"249b94738122f3221d41f798161f79ef2a97c8a30686e9e3a290891ee0c0239e","steps":278}};
const sha=x=>createHash("sha256").update(x).digest("hex");
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const dir=".nsh/verify/h4b-cao-xiu";
for(const name of ["accept","decline"]){
  const base=historical[name],raw=readFileSync(dir+"/"+name+".ndjson","utf8"),report=JSON.parse(readFileSync(dir+"/"+name+".json","utf8"));
  const trace=JSON.parse(raw);
  assert.equal(raw,JSON.stringify(trace)+"\n","driver serialization");
  assert.equal(sha(raw),report.traceSHA,"raw trace hash");
  assert.equal(report.saveSHA,base.saveSHA,"game save changed");
  assert.equal(trace.moves.length,base.steps);assert.equal(report.steps,base.steps);
  let frames=0;
  for(const frame of [trace.initial,...trace.moves.map(m=>m.next)]){
    const pilot=frame.pilot;
    for(const [key,value] of [["louSpent",false],["louPending",[]],["louMenu",[]],["louResponse",false]]){
      assert.ok(Object.hasOwn(pilot,key),name+" frame "+frames+" missing "+key);
      assert.deepEqual(pilot[key],value,name+" frame "+frames+" nondefault "+key);
      delete pilot[key];
    }
    frames++;
  }
  const normalizedSHA=sha(JSON.stringify(trace)+"\n");
  assert.equal(normalizedSHA,base.traceSHA,"changes beyond the four explicit Lou defaults");
  assert.notEqual(report.traceSHA,normalizedSHA,"expected changed raw wire hash");
  console.log(JSON.stringify({name,candidate:pin,frames,steps:base.steps,rawSHA:report.traceSHA,saveSHA:report.saveSHA,normalizedSHA,historicalTraceSHA:base.traceSHA,allLouFieldsDefault:true,normalizedIdentical:true}));
}
