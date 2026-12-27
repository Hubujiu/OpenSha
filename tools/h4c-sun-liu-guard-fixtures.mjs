// Real first and repeated Jiyu activation samples from exact candidate traces.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const pin="5086acffe98bb6edad2fccadf118ae2891bb31e0",key="msgs-1532-classic/sk-1550",dir=".nsh/verify/h4c-sun-liu";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const record=[];
for(const file of ["seed-2-2-0","seed-2-3-0"]){
  const trace=JSON.parse(readFileSync(dir+"/"+file+".ndjson","utf8"));
  let frame=trace.initial;
  for(const m of trace.moves){
    if(m.action.kind===1&&m.action.name===key){
      const name=frame.flags.includes(key)?"actual-repeat":"actual-first";
      if(!record.some(x=>x.name===name))record.push({name,frame,action:m.action});
    }
    frame=m.next;
  }
}
assert.ok(record.some(x=>x.name==="actual-first"));assert.ok(record.some(x=>x.name==="actual-repeat"),"real repeated Jiyu activation absent");
writeFileSync(dir+"/guard-samples.json",JSON.stringify(record)+"\n");
console.log(JSON.stringify({candidate:pin,actualGuardSamples:record.map(({name,frame})=>({name,revision:frame.revision,owner:frame.owner,actor:frame.actor,alreadyUsed:frame.flags.includes(key)}))}));
