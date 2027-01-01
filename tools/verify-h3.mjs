import {checkOfferChoices,checkOfferBallots} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// #37 identity-only cases, using #24's original engine and Lean runner.
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {simaMode,simaDecision} from "../tests/sima-pilot.ts";
import {caoMode,caoDecision} from "../tests/cao-pilot.ts";
import {caiDecision,caiMode} from "../tests/cai-pilot.ts";
import {load} from "../tests/fixture-session.ts";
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
      if(mode===caiMode && prompt.kind==="pick" && prompt.options.some(o=>o.steps.some(e=>e.kind==="sequence")))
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
  if(mode===caiMode)checkSequences(traces);
  if(mode===caoMode){
    const dir=".nsh/verify/inspection";
    mkdirSync(dir,{recursive:true});
    checkOfferBallots(traces,dir,["target","inspect","seats"]);
  }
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

// Hold every receipt fixed while replacing one valid, in-range choice.
// This includes all distinct targets that share the same hand material.
function checkSequences(traces){
  const rules="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const path=".nsh/verify/h3.sequences.ndjson";
  const windows={commit:0,choose:0,pay:0};
  let count=0;
  for(const trace of traces){
    let s=trace.initial;
    for(const {action,next} of trace.moves){
      const w=s.series?.menu;
      if(w){
        windows[w.stage]++;
        assert.equal(action.kind,0);
        certify(s,next,action);
        for(let i=0;i<s.count;i++)if(i!==action.choice){
          assert.throws(()=>certify(s,next,{...action,choice:i}),/sequence history or private declaration/);
          count++;
        }
      }
      s=next;
    }
  }
  assert.deepEqual(windows,{commit:4,choose:6,pay:24});
  assert.equal(count,133);
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const result=spawnSync(rules,["sequences",path],{encoding:"utf8"});
  if(result.error)throw result.error;
  assert.equal(result.status,0,result.stderr);
  assert(result.stdout.includes("Lean rejected "+count+" other sequence choices."),result.stdout);
  const recovery=traces[2].moves.findIndex(m=>m.next.series?.notice?.branch==="peach");
  assert.equal(recovery,92);
  assert.deepEqual(traces[2].moves[recovery].next.series.notice.targets,[0]);
  const cases=[
    [1,6,t=>t.series.played[0].name="酒"],
    [1,6,t=>delete t.series],
    [1,8,t=>t.series.ledger[0].names.reverse()],
    [1,17,t=>t.series.notice.targets[0]=4],
    [1,17,t=>t.series.notice.cards[0]=46],
    [1,17,t=>t.series.notice.branch="second"],
    [1,17,t=>t.series.ledger[0].position=0],
    [1,18,t=>t.series.menu.choices[0]=t.series.menu.patient+1],
    [1,19,t=>t.series.notice.helper=4],
    [1,19,t=>t.series.ledger.find(x=>x.round).round++],
    [1,19,t=>delete t.series.due],
    [1,19,t=>t.series.due.depth++],
    [1,20,t=>t.series.due.helper++],
    [1,20,t=>t.series.menu.selected[0]=t.series.menu.choices[0]],
    [1,22,t=>t.series.menu.choices.reverse()],
    [1,23,t=>t.series.notice.cards.reverse()],
    [1,23,t=>t.series.notice.face="桃"],
    [2,recovery,t=>t.series.notice.face=""],
    [2,recovery,t=>t.series.notice.targets=[]]
  ];
  for(const [i,n,change] of cases){
    const trace=traces[i],s=trace.moves[n-1].next,{action,next}=trace.moves[n];
    const corrupted=structuredClone(next);
    change(corrupted);
    assert.throws(()=>certify(s,corrupted,action),/sequence history or private declaration/);
    writeFileSync(path,JSON.stringify({initial:trace.initial,
      moves:[...trace.moves.slice(0,n),{action,next:corrupted}]})+"\n");
    const r=spawnSync(rules,["prefix",path],{encoding:"utf8"});
    if(r.error)throw r.error;
    assert.equal(r.status,1,r.stderr);
    assert.match(r.stderr,/invalid sequence ledger or declaration/);
  }
  console.log("Rejected",count,"in-range sequence substitutions and",cases.length,"corrupt receipts in TS and Lean.");
}
