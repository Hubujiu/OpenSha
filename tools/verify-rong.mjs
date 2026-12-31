import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// Both ballots are private until the answer. Replay their actor switches,
// branch and blind exchange through the independent transcript checker.
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {certify,command,project} from "../engine/kernel.ts";
import {zhangNi,rongMode,rongDecision} from "../tests/rong-pilot.ts";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));

const seen=new Set();
function match(seed,order){
  let m=newMatch(rongMode,seed);
  const trace={initial:project(m.state),moves:[]};
  const record=trackPilot(trace,rongMode,seed,order);
  while(m.state.prompt && trace.moves.length<5000){
    const a=rongDecision(m.state,order),seq=m.state.sequence;
    m=submit(m,a);
    record(m,seq);
    checkState(m.state);
    for(const e of m.state.events){
      if(e.seq<=seq || e.type!=="skill" || !e.origin)continue;
      assert.equal(e.origin.versionKey,zhangNi);
      seen.add(e.origin.skillId==="sk-13241"?a.type:e.origin.branchId);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(rongMode,encode(m)).state,m.state);
  return trace;
}
function alternatives(traces){
  const counts={};
  for(const t of traces){
    let s=t.initial;
    for(const {action,next} of t.moves){
      const menu=s.pilot.decision;
      if(menu){
        assert.equal(action.kind,0);
        assert(action.choice>=0&&action.choice<s.count);
        certify(s,next,action);
        for(let choice=0;choice<s.count;choice++)if(choice!==action.choice){
          assert.throws(()=>certify(s,next,{...action,choice}),/sealed decision or physical payment/,
            menu.stage+" at "+s.revision+" choice "+choice);
          counts[menu.stage]=(counts[menu.stage]??0)+1;
        }
      }
      s=next;
    }
  }
  assert.deepEqual(counts,{target:100,order:70,reply:35,take:39,pay:79});
  return Object.values(counts).reduce((a,b)=>a+b,0);
}
function run(traces,negative=false,audit=0){
  const path=".nsh/verify/rong.trace.ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const r=spawnSync(runner,[audit?"decisions":"verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/invalid sealed order or reply|rejected after revision/);
  if(audit)assert(r.stdout.includes("Lean rejected "+audit+" other decision choices."),r.stdout);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
const traces=[[1,0],[1,2],[1,3],[0,3],[2,1],[40,0]].map(pair=>match(...pair));
assert.deepEqual(seen,new Set(["strike","exchange","tribute","skip","wound","play","respond"]));
for(const [index,alter] of [
  [0,t=>t.moves[7].action.choice=1],
  [0,t=>t.moves[8].action.choice=1],
  [1,t=>t.moves[9].next.decisionTarget=0],
  [4,t=>t.moves[99].action.name=""],
  [5,t=>t.moves[137].action.name=""],
]){
  const copy=structuredClone(traces[index]);
  alter(copy);
  run([copy],true);
}
for(const [find,corrupt] of [
  [w=>w.decision?.stage==="reply",w=>w.decision.row=3-w.decision.row],
  [w=>w.decision?.stage==="target",w=>w.decision.choices.reverse()],
  [w=>w.decision?.stage==="take"&&w.decision.choices.length>1,w=>w.decision.choices.reverse()],
  [w=>w.decision?.stage==="pay"&&w.decision.cards.length,w=>w.decision.cards=[]],
  [w=>w.decision?.stage==="pay",w=>w.decision.count++],
  ...[0,1,2,3,4].map(i=>[w=>w.issued,w=>w.issued[i]++]),
  [w=>w.issued,w=>delete w.issued],
  [w=>w.claims?.length,w=>w.claims=[]],
  [w=>w.consumed?.length,w=>{w.claims=[...w.consumed];w.consumed=[];}],
  [w=>w.consumed?.length,w=>w.consumed=[]],
]){
  const t=structuredClone(traces.find(t=>t.moves.some(e=>find(e.next.pilot))));
  assert(t,"missing "+find);
  const i=t.moves.findIndex(e=>find(e.next.pilot));
  const {next,action}=t.moves[i],s=t.moves[i-1].next;
  certify(s,next,action);corrupt(next.pilot);
  assert.throws(()=>certify(s,next,action),/sealed decision or physical payment/);
  run([t],true);
}
run(traces,false,alternatives(traces));
reportPilot(rongMode,traces);
