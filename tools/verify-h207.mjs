import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {ma,huang} from "../engine/abilities/h207-binding.ts";
import {decide07} from "../tests/h207.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";

mkdirSync(".nsh/verify",{recursive:true});
function match(key,seed,plan,defense){
  const mode=pilotIdentity(5,key);
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]},seen=[];
  const record=trackPilot(trace,mode,seed,[plan,defense]);
  while(m.state.prompt && trace.moves.length<5000){
    const g=m.state,a=decide07(g,key,plan,defense);
    if(g.prompt.kind==="pick" && /^(烈弓|铁骑)/.test(g.prompt.title)){
      const v=perspective(g,(g.prompt.actor+1)%5);
      assert.deepEqual(v.prompt.options,[]);
      assert.equal(v.prompt.title,"选择中");
      if(!seen.length)assert.deepEqual(restore(mode,encode(m)).state,g);
    }
    m=submit(m,a);
    record(m,g.sequence);
    checkState(m.state);
    const events=perspective(m.state,2).events.filter(e=>e.seq>g.sequence);
    for(const e of publicVoiceEvents("h207",events)){
      if(!e.address)continue;
      assert.equal(e.address.versionKey,key);
      assert.equal(e.address.skillId,key===ma?"sk-3523":"sk-3527");
      seen.push([g.revision,e.address.branchId]);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.equal(m.state.players[0].general.versionKey,key);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  console.log(key,seed,m.state.result,trace.moves.length,JSON.stringify(seen));
  assert.ok(seen.some(([,b])=>b===(key===huang?"reveal":plan===defense?"blocked":plan?"draw":"raid")));
  return trace;
}
function verify(key,traces,negative=false){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/rejected after revision|invalid pilot continuation/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
for(const key of [ma,huang]){
  const traces=(key===ma?[[1,0],[0,1],[0,0]]:[[0,0]]).map(([a,b])=>match(key,1,a,b));
  const bad=structuredClone(traces[0]);
  const move=bad.moves.find((m,i)=>i>=5 && m.action.kind===0 && bad.moves[i-1].next.actor===0);
  move.action.choice=999;
  verify(key,[bad],true);
  const wrong=structuredClone(traces[0]);
  wrong.moves.find(m=>m.next.pilot.tag===(key===ma?"tiePlan":"bowOffer")).next.pilot.tag=key===ma?"tieDefend":"tieOffer";
  verify(key,[wrong],true);
  if(key===ma){
    for(const field of ["silenced","silenceTarget"]){
      const forged=structuredClone(traces[0]);
      const index=forged.moves.findIndex(m=>m.next.pilot.tag==="tiePlan");
      const {next,action}=forged.moves[index];
      const previous=forged.moves[index-1].next;
      certify(previous,next,action);
      delete next.pilot[field];
      assert.throws(()=>certify(previous,next,action),/suppression lifetime/);
      verify(key,[forged],true);
    }
  }
  verify(key,traces);
  reportPilot(pilotIdentity(5,key),traces);
}
