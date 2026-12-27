import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,encode,restore,submit,trySubmit,perspective,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {h4Heroes,h4Skills} from "../engine/abilities/h4-c26.ts";

import {decide} from "../tests/h4.ts";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
mkdirSync(".nsh/verify",{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const hash=x=>createHash("sha256").update(x).digest("hex");
const out=[],negative=[];
for(const hero of h4Heroes){
  const key=hero.versionKey,mode=pilotIdentity(5,key),seen=new Set(),evidence=[],traces=[];
  const wanted=hero.skills.flatMap(s=>s===h4Skills[0]?["sk-3570/base"]:s===h4Skills[1]?["sk-3572/draw","sk-3572/gift"]:
   s===h4Skills[2]?["sk-4656/hp","sk-4656/weapon"]:s===h4Skills[3]?["sk-4658/win","sk-4658/not-win"]:["sk-4660/draw","sk-4660/bonus"]);
  for(let seed=0;seed<(hero.skills.length===1?1:2);seed++){
    let m=newMatch(mode,seed),step=0,rejected=0,restoredAt=null,chosen=false;
    const trace={initial:project(m.state),moves:[]},branches=new Set();
    const record=trackPilot(trace,mode,seed,seed%2);
    while(m.state.prompt&&step<5000){
      let g=m.state,q=g.prompt,act=decide(g,key,seed%2),seq=g.sequence;
      chosen ||= g.players.some(p=>p.general?.versionKey===key);
      if(q.kind==="pick" && /天妒|遗计|强袭|驱虎|节命/.test(q.title) && q.title.includes("·")){
        // Public view of another seat cannot expose an owner's private prompt.
        const other=(q.actor+1)%g.players.length;
        assert.equal(perspective(g,other).actions.length,0);
      }
      m=submit(m,act);checkState(m.state);record(m,seq);
      trace.moves.push({action:command(act),next:project(m.state)});step++;
      const events=m.state.events.filter(e=>e.seq>seq && e.type==="skill" && e.origin?.versionKey===key);
      if(events.length){
        const stale=trySubmit(m,act);assert.equal(stale.accepted,false);assert.equal(stale.match,m);rejected++;
        for(const e of events)branches.add(e.origin.skillId+"/"+e.origin.branchId);
        if(restoredAt===null){
          let before=encode(m),restored=restore(mode,before);
          assert.deepEqual(restored.state,m.state);m=restored;restoredAt=step;
        }
      }
    }
    assert.ok(chosen && branches.size && m.state.result);

    assert.equal(encode(restore(mode,encode(m))),encode(m));
    traces.push(trace);
    const data=JSON.stringify(trace)+"\n",path=".nsh/verify/h4-"+key+"-"+seed+".ndjson";
    writeFileSync(path,data);
    const result=spawnSync(runner,["verify",path],{encoding:"utf8"});
    if(result.status!==0)throw Error("Lean "+key+" seed "+seed+": "+result.stderr);
    if(key==="msgs-2048-classic"){
      const forged=structuredClone(trace);
      const i=restoredAt-1;
      forged.moves[i].action.choice=forged.moves[i-1].next.count;
      const badPath=path.replace(".ndjson","-bad-choice.ndjson");
      writeFileSync(badPath,JSON.stringify(forged)+"\n");
      const bad=spawnSync(runner,["verify",badPath],{encoding:"utf8"});
      assert.equal(bad.status,1);
      assert.match(bad.stderr,/rejected after revision/);
    }
    const activate=trace.moves.find(m=>m.action.kind===1&&m.action.name.startsWith(key+"/"));
    if(activate && !negative.some(n=>n.key===key)){
      const wrongKey=key==="msgs-1065-classic"?"msgs-2153-classic/sk-4658":"msgs-1065-classic/sk-4656";
      const name=activate.action.name;
      activate.action.name=wrongKey;
      const negativePath=path.replace(".ndjson","-wrong-hero.ndjson");
      writeFileSync(negativePath,JSON.stringify(trace)+"\n");activate.action.name=name;
      const bad=spawnSync(runner,["verify",negativePath],{encoding:"utf8"});
      assert.equal(bad.status,1,"Cross-version activation must be rejected");
      assert.match(bad.stderr,/rejected after revision/);
      negative.push({key,wrongKey,at:activate.action.stamp});
    }
    for(const b of branches)seen.add(b);
    evidence.push({seed,steps:step,branches:[...branches].sort(),restoredAt,rejected,result:m.state.result,traceSHA:hash(data),saveSHA:hash(encode(m))});
    console.log(key,seed,step,[...branches],result.stdout.trim());
  }
  const missing=wanted.filter(b=>!seen.has(b));
  assert.equal(missing.length,0,key+" missing "+missing.join(","));
  reportPilot(mode,traces);
  out.push({key,wanted,observed:[...seen].sort(),missing,games:evidence});
}
writeFileSync(".nsh/verify/h4-summary.json",JSON.stringify(out,null,2)+"\n");
assert.equal(negative.length,2);
writeFileSync(".nsh/verify/h4-negative-summary.json",JSON.stringify(negative,null,2)+"\n");
console.log(JSON.stringify(out));
