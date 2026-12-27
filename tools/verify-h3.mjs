// Run after lake build. Pass the #37 deliveries directory as argv[2]. Traces remain private.
import {spawnSync} from "node:child_process";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {contestFrame} from "../engine/contest/check.ts";
import {season} from "../engine/contest/s12.ts";
import {pangMode,pangDecision} from "../tests/pang-pilot.ts";
import {simaMode,simaDecision} from "../tests/sima-pilot.ts";
import {caoMode,caoDecision} from "../tests/cao-pilot.ts";
import {ranked,caiDecision,caiMode} from "../tests/cai-pilot.ts";
import {skillTitle} from "../ui/labels.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {load} from "../ui/session.ts";

mkdirSync(".nsh/verify",{recursive:true});
function run(trace,kind,reject=false){
  const path=".nsh/verify/h3."+kind+".trace.ndjson";
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[kind,path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  console.log((r.stderr+r.stdout).trim());
}
for(const [version,mode,decide,seeds,branches] of [
  ["msgs-2200-classic",pangMode,pangDecision,[1],["slash","higher","duel"]],
  ["msgs-3602-classic",simaMode,simaDecision,[1],["self","exchange","red","black"]],
  ["msgs-3833-classic",caoMode,caoDecision,[1,2],["slash","discard","base"]],
  ["msgs-3807-classic",caiMode,caiDecision,[0,1,13],["first","second","draw","discard","peach"]],
  ["msgs-3807-classic",ranked,caiDecision,[17],["draw","peach","discard","first","second"]],
]){
  const seen=new Set(),pairs=mode===ranked;
  const unit=version.replace("-classic","");
  const doc=unit==="msgs-2200"?null:JSON.parse(readFileSync((process.argv[2]??"docs/tasks/hero-bundles/deliveries")+"/"+unit+".json","utf8"));
  const matches=[];
  if(doc)assert.equal(doc.versionKey,version);
  for(const seed of seeds){
    let m=newMatch(mode,seed);
    const evidence=[],queue=heroVoiceQueue([]);
    queue.reset(version);
    const trace=pairs?{mode:season,initial:contestFrame(m.state),steps:[]}:{initial:project(m.state),moves:[]};
    while(m.state.prompt && m.state.revision<5000){
      const a=decide(m.state),seq=m.state.sequence;
      m=submit(m,a);
      checkState(m.state);
      const events=perspective(m.state,0).events.filter(e=>e.seq>seq);
      const feed=publicVoiceEvents(version,events);
      queue.observe(feed);
      assert.equal(queue.take(),undefined); // No approved audio. Never claim playback.
      for(const e of feed){
        if(!e.address)continue;
        assert.equal(e.address.versionKey,version);
        seen.add(e.address.branchId);
        const event=events.find(x=>x.seq===e.seq);
        assert.equal(event.type,"skill");
        const general=m.state.players[event.actor].general;
        assert.equal(general.versionKey,version);
        assert.equal(e.address.kind,"skill");
        assert.equal(e.address.sourceId,"printed");
        assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
        assert.ok(general.skills.includes(version+"/"+e.address.skillId));
        if(doc){
          assert.equal(general.name,doc.name);
          assert.equal(general.hp,doc.hp);
          assert.equal(general.faction,doc.faction);
          assert.equal(general.gender,doc.sex);
          assert.equal(doc.skills.find(x=>x.skillId===e.address.skillId)?.title,event.name);
          const candidates=doc.voice.filter(x=>x.address.kind==="skill" && x.address.skillId===e.address.skillId &&
            x.address.branchId===e.address.branchId && x.address.sourceId==="printed" && x.address.versionKey===version);
          assert.equal(candidates.length,1);
          assert.ok(candidates[0].subtitle.length>0 && candidates[0].approved===false);
        }
        evidence.push({revision:m.state.revision,seq:e.seq,actor:event.actor,skillId:e.address.skillId,branch:e.address.branchId});
      }
      if(pairs)trace.steps.push({actor:a.actor,stamp:a.at,moves:m.state.transfers,next:contestFrame(m.state)});
      else trace.moves.push({action:command(a),next:project(m.state)});
    }
    assert.ok(m.state.result!==null);
    assert.deepEqual(restore(mode,encode(m)).state,m.state);
    assert.equal(encode(load(encode(m))),encode(m));
    console.log(version,seed,m.state.revision,[...seen]);
    const bad=structuredClone(trace);
    if(pairs){
      const wrong=structuredClone(trace);
      wrong.mode="pairs";
      run(wrong,"contest",true);
      const seat=bad.steps.find(e=>!e.next.draft).next.seats.find(p=>p.general===version);
      seat.general="msgs-3833-classic";
    }else if(mode===caiMode)bad.moves.find(e=>e.action.kind===0 && e.action.stamp>6).action.choice=9999;
    else bad.moves.find(e=>e.action.name.startsWith(version+"/")).action.name="假冒技能";
    run(bad,pairs?"contest":"verify",true);
    run(trace,pairs?"contest":"verify");
    assert.ok(evidence.length);
    matches.push({seed,moves:m.state.revision,result:m.state.result,winners:m.state.winners,events:evidence});
  }
  assert.deepEqual(seen,new Set(branches));
  if(doc){
    assert.deepEqual(new Set(doc.voice.filter(v=>v.address.kind==="skill").map(v=>v.address.branchId)),seen);
    const report={version,scenario:mode.id,matches};
    writeFileSync(".nsh/verify/"+unit+"-"+(pairs?"pairs":"identity")+".json",JSON.stringify(report,null,2)+"\n");
  }
}
