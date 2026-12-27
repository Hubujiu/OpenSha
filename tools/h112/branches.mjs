import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {authorize,certify} from "../../.nsh/h112/engine/kernel.ts";
const root=".nsh/h112/",file=root+"red-prefix.ndjson";
const read=f=>JSON.parse(readFileSync(f,"utf8"));
for(const name of ["2977","3403","3412","switch-msgs-3412"]){
  const key="alt-"+(name.startsWith("switch")?name:"msgs-"+name)+"-classic";
  const path=root+key,record=read(path+".json"),raw=readFileSync(path+".trace.ndjson");
  assert.equal(record.traceSha256,createHash("sha256").update(raw).digest("hex"));
  const d=read("docs/tasks/hero-bundles/deliveries/"+record.versionKey.replace("-classic","")+".json");
  assert.deepEqual(record,d.alternatives.find(r=>r.traceSha256===record.traceSha256));
  const trace=JSON.parse(raw);
  for(const {label,at} of record.branches){
    const {action,next}=trace.moves[at-1],before=trace.moves[at-2].next;
    assert.ok(record.events.some(e=>e.skillId==="sk-"+label.split(".")[0] && (label==="3413.red"?e.at<at && trace.moves[e.at-1].next.turn===before.turn && trace.moves[e.at-1].next.flags.includes("h112.red"):e.at===at)));
    if(label==="3413.switch"){
      assert.equal(next.transfers.filter(m=>m.src===0 && m.dst===3+4*record.owner).length,4);
    }
    if(label!=="3413.red")continue;
    assert.equal(action.targets.length,2);
    assert.equal(action.costs.length,1);
    authorize(before,action);
    certify(before,next,action);
    for(const mode of ["no grant","spent","lost debit"]){
      const sample=structuredClone(trace);
      sample.moves.length=at;
      const b=sample.moves[at-2].next,t=sample.moves[at-1].next;
      if(mode==="lost debit"){
        t.flags=t.flags.filter(x=>x!=="h112.spent");
        assert.throws(()=>certify(b,t,action),/forgotten red payment/);
      }else{
        if(mode==="no grant"){
          b.flags=b.flags.filter(x=>x!=="h112.red");
          t.flags=t.flags.filter(x=>x!=="h112.red");
        }
        else b.flags.push("h112.spent");
        assert.throws(()=>authorize(b,action),/card or skill/);
      }
      writeFileSync(file,JSON.stringify(sample)+"\n");
      const r=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",file],{encoding:"utf8"});
      unlinkSync(file);
      assert.equal(r.status,1);
      assert.ok((r.stderr+r.stdout).includes(mode==="lost debit"?"forgotten red payment":"rejected after revision "+b.revision),r.stderr);
      console.log(mode,"TS and Lean rejected");
    }
  }
  console.log(key,record.steps,"verified");
}
