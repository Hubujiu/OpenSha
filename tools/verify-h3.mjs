import {checkOfferChoices} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// #37 identity-only cases, using #24's original engine and Lean runner.
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {simaMode,simaDecision} from "../tests/sima-pilot.ts";
import {caoMode,caoDecision} from "../tests/cao-pilot.ts";
import {caiDecision,caiMode} from "../tests/cai-pilot.ts";
import {load} from "../ui/session.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";

mkdirSync(".nsh/verify",{recursive:true});
for(const [version,mode,decide,seeds,branches] of [
  ["msgs-3602-classic",simaMode,simaDecision,[1],["self","exchange","red","black"]],
  ["msgs-3833-classic",caoMode,caoDecision,[1,2],["slash","discard","base"]],
  ["msgs-3807-classic",caiMode,caiDecision,[0,1,13],["first","second","draw","discard","peach"]],
]){
  const seen=new Set();
  const traces=[];
  for(const seed of seeds){
    let m=newMatch(mode,seed);
    const q=pilotSpeech();
    q.reset(mode.id,0);
    const trace={initial:project(m.state),moves:[]};
    const observe=trackPilot(trace,mode,seed);
    traces.push(trace);
    let count=0,caiChoice;
    while(m.state.prompt && m.state.revision<5000){
      const a=decide(m.state),seq=m.state.sequence;
      const prompt=m.state.prompt;
      if(mode===caiMode && prompt.kind==="pick" && prompt.options.some(o=>o.steps.some(e=>e.kind==="cai")))
        caiChoice??=trace.moves.length;
      m=submit(m,a);
      checkState(m.state);
      observe(m,seq);
      for(const e of q.observe(perspective(m.state,0),seq)){
        if(e.address.kind!=="skill")continue;
        assert.equal(e.address.versionKey,version);
        seen.add(e.address.branchId);
        count++;
      }
      trace.moves.push({action:command(a),next:project(m.state)});
    }
    assert.ok(count && m.state.result);
    assert.deepEqual(restore(mode,encode(m)).state,m.state);
    assert.equal(encode(load(encode(m))),encode(m));
    console.log(version,seed,m.state.revision,[...seen],count);
    if(mode===simaMode)checkOrderedChoices(trace);
    if(mode===caoMode&&seed===2)checkOfferChoices(trace,"inspection",[[6,"target"],[7,"inspect"],[12,"seats"],[13,"seats"],[14,"seats"]]);
    const bad=structuredClone(trace);
    if(mode===caiMode){
      assert.equal(bad.moves[caiChoice].action.kind,0);
      bad.moves[caiChoice].action.choice=9999;
    }
    else bad.moves.find(e=>e.action.name.startsWith(version+"/")).action.name="假冒技能";
    for(const t of [bad,trace]){
      const path=".nsh/verify/h3."+version+"."+seed+".trace.ndjson";
      writeFileSync(path,JSON.stringify(t)+"\n");
      const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
      if(r.error)throw r.error;
      assert.equal(r.status,t===bad?1:0,r.stderr);
      if(t===bad)assert.match(r.stderr,/rejected after revision/);
      console.log((r.stderr+r.stdout).trim());
    }
  }
  assert.deepEqual(seen,new Set(branches));
  reportPilot(mode,traces);
}


// Alter a legal command and keep the original ledger and menus. Test both
// incoming and outgoing sides of the exchange and every selection stage.
function checkOrderedChoices(trace){
  for(const [revision,stage] of [[36,"offer"],[37,"return"],[38,"return"],[58,"select"],[59,"select"],[60,"select"]]){
    const s=trace.moves[revision-1].next;
    assert.equal(s.pilot.group.stage,stage);
    assert(s.count>1);
    const altered=structuredClone({initial:trace.initial,moves:trace.moves.slice(0,revision+1)});
    const cmd=altered.moves[revision].action;
    assert.equal(cmd.kind,0);
    cmd.choice=(cmd.choice+1)%s.count;
    const path=".nsh/verify/ordered-choice-"+revision+".ndjson";
    writeFileSync(path,JSON.stringify(altered)+"\n");
    const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["prefix",path],{encoding:"utf8"});
    if(r.error)throw r.error;
    assert.equal(r.status,1,r.stderr);
    assert.match(r.stderr,/invalid ordered selection, rank history or repayment/);
  }
  console.log("Rejected six in-range exchanges, card payments and seat changes.");
}
