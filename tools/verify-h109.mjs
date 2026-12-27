import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {wuBan} from "../engine/abilities/h109-binding.ts";
import {decide07} from "../tests/h207.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";

mkdirSync(".nsh/verify",{recursive:true});
function match(key,seed){
  const mode=pilotIdentity(5,key);
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]},seen=[];
  const record=trackPilot(trace,mode,seed);
  while(m.state.prompt && trace.moves.length<5000){
    const g=m.state,a=decide07(g,key);
    m=submit(m,a);
    record(m,g.sequence);
    checkState(m.state);
    const events=perspective(m.state,2).events.filter(e=>e.seq>g.sequence);
    for(const e of publicVoiceEvents("h109",events)){
      if(!e.address)continue;
      assert.equal(e.address.versionKey,key);
      assert.equal(e.address.skillId,"sk-13408");
      seen.push([g.revision,e.address.branchId]);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.equal(m.state.players[0].general.versionKey,key);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  console.log(key,seed,m.state.result,trace.moves.length,JSON.stringify(seen));
  assert.deepEqual(seen,[[6,"base"],[131,"base"],[132,"base"],[154,"base"]]);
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
const trace=match(wuBan,1);
const wrong=structuredClone(trace);
assert.equal(wrong.moves[6].action.kind,2);
assert.deepEqual(wrong.moves[6].action.targets,[1]);
wrong.moves[6].action.targets=[0];
verify(wuBan,[wrong],true);
verify(wuBan,[trace]);
reportPilot(pilotIdentity(5,wuBan),[trace]);
