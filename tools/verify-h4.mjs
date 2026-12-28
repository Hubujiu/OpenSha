import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,encode,restore,submit,trySubmit,perspective,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {h4Heroes,h4Skills} from "../tests/h4-reference.ts";

import {decide} from "../tests/h4.ts";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
mkdirSync(".nsh/verify",{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const hash=x=>createHash("sha256").update(x).digest("hex");
const out=[],negative=[],offsets=[];
// Keep the frames, card zones, cost, actor and all menu sizes intact. Only
// substitute another in-bounds index. The new private cursor must reject
// the stale settlement even though the generic index validator accepts it.
function forgedOffset(trace,path,at,tag){
  const forged=structuredClone(trace),before=forged.moves[at-1].next,choice=forged.moves[at].action;
  assert.equal(choice.kind,0);assert(before.count>1);
  choice.choice=(choice.choice+1)%before.count;
  assert(choice.choice>=0&&choice.choice<before.count);
  const badPath=path.replace(".ndjson","-offset-"+tag+".ndjson");
  writeFileSync(badPath,JSON.stringify(forged)+"\n");
  const bad=spawnSync(runner,["verify",badPath],{encoding:"utf8"});
  assert.equal(bad.status,1,tag+" legal offset was accepted");
  assert.match(bad.stderr,/invalid pilot continuation/);
  offsets.push({tag,at,choice:choice.choice,count:before.count});
}
for(const hero of h4Heroes){
  const key=hero.versionKey,mode=pilotIdentity(5,key),seen=new Set(),evidence=[],traces=[];
  const wanted=hero.skills.flatMap(s=>s===h4Skills[0]?["sk-3570/base"]:s===h4Skills[1]?["sk-3572/draw","sk-3572/gift"]:
   s===h4Skills[2]?["sk-4656/hp","sk-4656/weapon"]:s===h4Skills[3]?["sk-4658/win","sk-4658/not-win"]:["sk-4660/draw","sk-4660/bonus"]);
  const runs=key==="msgs-2153-classic"?[[0,0],[1,1],[1,3]]:hero.skills.length===1?[[0,0]]:[[0,0],[1,1]];
  for(const [seed,policy] of runs){
    const capped=[];
    let m=newMatch(mode,seed),step=0,rejected=0,restoredAt=null,chosen=false;
    const trace={initial:project(m.state),moves:[]},branches=new Set();
    const record=trackPilot(trace,mode,seed,policy);
    while(m.state.prompt&&step<5000){
      let g=m.state,q=g.prompt,act=decide(g,key,policy),seq=g.sequence;
      chosen ||= g.players.some(p=>p.general?.versionKey===key);
      if(q.kind==="pick" && /天妒|遗计|强袭|驱虎|节命/.test(q.title) && q.title.includes("·")){
        // Public view of another seat cannot expose an owner's private prompt.
        const other=(q.actor+1)%g.players.length;
        assert.equal(perspective(g,other).actions.length,0);
      }
      const target=policy===3 && q.kind==="pick" && q.title.startsWith("节命") && act.type==="choose"
        ? q.options[act.index].target : undefined;
      const exact=target!==undefined && g.players[target].hand.length+2===g.players[target].maxHp;
      if(exact){
        const saved=encode(m);
        assert.equal(trySubmit(m,{...act,actor:(q.actor+1)%5}).accepted,false);
        assert.equal(encode(m),saved);
        m=restore(mode,saved);
        assert.deepEqual(m.state,g);
      }
      m=submit(m,act);checkState(m.state);record(m,seq);
      trace.moves.push({action:command(act),next:project(m.state)});step++;
      const events=m.state.events.filter(e=>e.seq>seq && e.type==="skill" && e.origin?.versionKey===key);
      if(exact){
        const t=m.state;
        assert.equal(t.players[target].hand.length,g.players[target].maxHp);
        assert.deepEqual(events.map(e=>[e.origin.skillId,e.origin.branchId]),[["sk-4660","draw"]]);
        assert.equal(t.transfers.filter(x=>x.src===0 && x.dst===3+4*target).length,2);
        if(target!==q.actor)assert.equal(t.players[q.actor].hand.length,g.players[q.actor].hand.length);
        capped.push(g.revision);
      }
      if(events.length){
        const stale=trySubmit(m,act);assert.equal(stale.accepted,false);assert.equal(stale.match,m);rejected++;
        for(const e of events)branches.add(e.origin.skillId+"/"+e.origin.branchId);
        if(restoredAt===null){
          let before=encode(m),restored=restore(mode,before);
          assert.deepEqual(restored.state,m.state);m=restored;restoredAt=step;
        }
      }
    }
    if(policy===3)assert.deepEqual(capped,[141,192,200]);
    assert.ok(chosen && branches.size && m.state.result);

    assert.equal(encode(restore(mode,encode(m))),encode(m));
    traces.push(trace);
    const data=JSON.stringify(trace)+"\n",path=".nsh/verify/h4-"+key+"-"+seed+(policy===3?"-cap":"")+".ndjson";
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
    if(policy===3){
      const forged=structuredClone(trace);
      forged.moves[capped[0]].action.actor=1;
      const badPath=path.replace(".ndjson","-wrong-seat.ndjson");
      writeFileSync(badPath,JSON.stringify(forged)+"\n");
      const bad=spawnSync(runner,["verify",badPath],{encoding:"utf8"});
      assert.equal(bad.status,1);
      assert.match(bad.stderr,/rejected after revision 141\b/);
    }
    const activate=trace.moves.find(m=>m.action.kind===1&&m.action.name.startsWith(key+"/"));
    if(activate&&key==="msgs-1065-classic"){
      const starts=trace.moves.flatMap(({action},i)=>action.name===activate.action.name?[i+1]:[]);
      const paid=starts.find(i=>trace.moves[i].next.transfers.some(t=>t.dst===1));
      const lost=starts.find(i=>trace.moves[i].next.people[activate.action.actor].changes.some(d=>d.kind===1));
      assert(paid&&lost);
      forgedOffset(trace,path,paid,"weapon");
      forgedOffset(trace,path,lost,"hp");
    }
    if(activate&&key==="msgs-2153-classic"&&policy===1){
      const start=trace.moves.indexOf(activate);
      for(const [i,tag] of ["peer","own-card","peer-card","recipient"].entries())
        forgedOffset(trace,path,start+1+i,tag);
    }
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
    evidence.push({seed,policy,capped,steps:step,branches:[...branches].sort(),restoredAt,rejected,result:m.state.result,traceSHA:hash(data),saveSHA:hash(encode(m))});
    console.log(key,seed,step,[...branches],result.stdout.trim());
  }
  const missing=wanted.filter(b=>!seen.has(b));
  assert.equal(missing.length,0,key+" missing "+missing.join(","));
  reportPilot(mode,traces);
  out.push({key,wanted,observed:[...seen].sort(),missing,games:evidence});
}
writeFileSync(".nsh/verify/h4-summary.json",JSON.stringify(out,null,2)+"\n");
assert.equal(negative.length,2);
assert.equal(offsets.length,6);
writeFileSync(".nsh/verify/h4-offset-summary.json",JSON.stringify(offsets,null,2)+"\n");
writeFileSync(".nsh/verify/h4-negative-summary.json",JSON.stringify(negative,null,2)+"\n");
console.log(JSON.stringify(out));
