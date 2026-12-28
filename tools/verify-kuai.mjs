import {checkReserveChoices,checkReserveRecord} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,trySubmit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

mkdirSync(".nsh/verify",{recursive:true});
function verify(key,traces,negative=false){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/rejected after revision|invalid pilot continuation/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
import {kuaiDecision} from "../tests/kuai.ts";
import {kuai} from "../tests/kuai-reference.ts";

const mode=pilotIdentity(5,kuai),traces=[],seen=new Set();
for(const seed of [0,1,13]){
  let m=newMatch(mode,seed),checks=0,inspection=false;
  const trace={initial:project(m.state),moves:[]},record=trackPilot(trace,mode,seed,seed);
  while(m.state.prompt && m.state.revision<1200){
    const g=m.state,q=g.prompt,a=kuaiDecision(g,seed);
    if(q.kind==="pick" && /^(荐降|审时)/.test(q.title)){
      const other=(q.actor+1)%5,v=perspective(g,other);
      assert.equal(v.prompt.title,"选择中");
      assert.deepEqual(v.prompt.options,[]);
      assert.deepEqual(v.actions,[]);
      const saved=encode(m),bad=trySubmit(m,{...a,actor:other});
      assert.ok(!bad.accepted && bad.match===m && encode(m)===saved);
      if(q.title==="审时 · 阴"){
        const no=submit(m,{...a,index:q.options.length-1});
        assert.ok(no.state.players[q.actor].yin);
        assert.ok(!no.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.branchId==="yin"));
      }
      if(q.title.startsWith("审时 · 阴 ·")){
        assert.ok(q.options.every(o=>o.card!==undefined));
        if(!inspection){
          m=restore(mode,saved);assert.deepEqual(m.state,g);inspection=true;
        }
      }
    }
    m=submit(m,a);
    const t=m.state;
    record(m,g.sequence);checkState(t);
    for(const e of t.events)if(e.seq>g.sequence&&e.type==="skill"&&e.origin){
      const stale=trySubmit(m,a);
      assert.ok(!stale.accepted && stale.match===m);checks++;
      seen.add(e.origin.skillId+"/"+e.origin.branchId);
      if(e.origin.branchId==="yin"){
        assert.ok(q.title.startsWith("审时 · 阴 ·"));
        for(let i=0;i<5;i++)assert.ok(!("h4gift" in perspective(t,i).players[e.actor]));
        for(let i=0;i<5;i++)assert.ok(!("pledges" in perspective(t,i).players[e.actor]));
      }
    }
    trace.moves.push({action:command(a),next:project(t)});
  }
  assert.ok(m.state.result && checks);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  const bad=structuredClone(trace),activation=bad.moves.find(x=>x.action.name==="msgs-3101-classic/sk-3103");
  assert.ok(activation);activation.action.name="msgs-2153-classic/sk-4658";
  verify(kuai+"-"+seed,[bad],true);
  verify(kuai+"-"+seed,[trace]);traces.push(trace);
  if(seed===0)checkReserveChoices(trace,kuai,[[44,"send"],[49,"rank"],[77,"show"]]);
  if(seed===1){
    checkReserveChoices(trace,kuai,[[9,"send"],[34,"rank"],[65,"show"],[66,"return"]]);
    checkReserveRecord(trace,kuai,9,p=>delete p.polarity);
    checkReserveRecord(trace,kuai,66,p=>p.pledges[0].lost=!p.pledges[0].lost);
  }
  if(seed===13)checkReserveChoices(trace,kuai,[[90,"send"],[91,"fill"]]);
  console.log(seed,m.state.result,checks,"stale refusals",inspection);
}
assert.deepEqual([...seen].sort(),["sk-3102/base","sk-3103/retain","sk-3103/reward","sk-3103/yang","sk-3103/yin"]);
reportPilot(mode,traces);
