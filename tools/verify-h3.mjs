// Run from repository root after lake build. Only private traces go under .nsh.
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {contestFrame} from "../engine/contest/check.ts";
import {season} from "../engine/contest/s12.ts";
import {pangMode,pangDecision} from "../tests/pang-pilot.ts";
import {simaMode,simaDecision} from "../tests/sima-pilot.ts";
import {ranked,caiDecision} from "../tests/cai-pilot.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";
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
  ["msgs-3807-classic",ranked,caiDecision,[17],["draw","peach","discard","first","second"]],
]){
  const seen=new Set(),pairs=mode===ranked;
  for(const seed of seeds){
    let m=newMatch(mode,seed);
    const trace=pairs?{mode:season,initial:contestFrame(m.state),steps:[]}:{initial:project(m.state),moves:[]};
    while(m.state.prompt && m.state.revision<5000){
      const a=decide(m.state),seq=m.state.sequence;
      m=submit(m,a);
      checkState(m.state);
      const events=perspective(m.state,0).events.filter(e=>e.seq>seq);
      for(const e of publicVoiceEvents(version,events)){
        if(!e.address)continue;
        assert.equal(e.address.versionKey,version);
        seen.add(e.address.branchId);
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
    }else bad.moves.find(e=>e.action.name.startsWith(version+"/")).action.name="假冒技能";
    run(bad,pairs?"contest":"verify",true);
    run(trace,pairs?"contest":"verify");
  }
  assert.deepEqual(seen,new Set(branches));
}
