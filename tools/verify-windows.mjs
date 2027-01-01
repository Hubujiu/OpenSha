import {checkOfferBallots} from "./choice-controls.mjs";
import {offerMatches} from "../engine/atomic/offer-check.ts";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {windowDecision,commandMode,loyaltyMode,raidMode} from "../tests/window-pilot.ts";

import {pangMode,pangDecision} from "../tests/pang-pilot.ts";
import {pilotRoster} from "../engine/generated.ts";
const start=performance.now(),coverage=new Map();
process.chdir(fileURLToPath(new URL("../",import.meta.url)));
function match(mode,seed,policy){
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]};
  const record=trackPilot(trace,mode,seed,policy);
  while(m.state.prompt && trace.moves.length<5000){
    const seq=m.state.sequence;
    const a=mode===pangMode?pangDecision(m.state,policy):windowDecision(m.state,policy);
    m=submit(m,a);
    record(m,seq);
    checkState(m.state);
    for(const e of m.state.events)if(e.seq>seq && e.type==="skill" && e.origin){
      const {skillId,versionKey,branchId}=e.origin;
      assert.equal(versionKey,mode.identity.generals.at(-1).versionKey);
      const key=versionKey+"/"+skillId;
      assert.ok(mode.identity.generals.at(-1).skills.includes(key),key);
      if(!coverage.has(key))coverage.set(key,new Set());
      coverage.get(key).add(branchId);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  return trace;
}
// The positive transcript authenticates each common prefix once. Change
// the ballot alone and require the responsible transition to reject it.
function alternatives(traces){
  let count=0;
  for(const trace of traces){
    let s=trace.initial;
    for(const {next,action} of trace.moves){
      const stage=s.pilot.tag,reason=stage==="muster"?/equipment grant lifetime/:
        ["show","duel","answer"].includes(stage)?/deferred comparison and turn restriction/:
        ["raidPay","raidAim"].includes(stage)?/paid distance, target and damage reward/:undefined;
      if(reason){
        assert.equal(action.kind,0);
        assert(action.choice>=0&&action.choice<s.count);
        certify(s,next,action);
        for(let choice=0;choice<s.count;choice++)if(choice!==action.choice){
          assert.throws(()=>certify(s,next,{...action,choice}),reason,stage+" at "+s.revision+" choice "+choice);
          count++;
        }
      }
      s=next;
    }
  }
  return count;
}
function run(traces,negative=false,audit=0,revision){
  const path=".nsh/verify/windows.trace.ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const r=spawnSync(runner,[audit?"staged":"verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/invalid pilot continuation|rejected after revision|invalid sealed order or reply/);
  if(revision!==undefined)assert(r.stderr.includes("rejected after revision "+revision+","),r.stderr);
  if(audit)assert(r.stdout.includes("Lean rejected "+audit+" other staged choices."),r.stdout);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
function verify(mode,seeds,changes){
  const traces=seeds.map(([seed,p])=>match(mode,seed,p));
  for(const [i,alter,revision] of changes){
    const copy=structuredClone(traces[i]);
    alter(copy.moves);
    if(revision!==undefined){
      const s=traces[i].moves[revision-1].next,{action,next}=copy.moves[revision];
      assert.equal(offerMatches(s,next,action),false);
      assert.throws(()=>certify(s,next,action));
    }
    run([copy],true,0,revision);
  }
  if(mode===pangMode){
    const dir=".nsh/verify/compulsory";
    mkdirSync(dir,{recursive:true});
    checkOfferBallots(traces,dir,["price","target","reply"]);
    const changed=structuredClone(traces[1]);
    assert.deepEqual(changed.moves.slice(5,8).map(e=>e.next.pilot.tag),["attackPrice","attackTarget","compulsoryReply"]);
    assert.equal(changed.moves[6].next.pilot.lockedAttack,29);
    changed.moves[6].next.pilot.lockedAttack=1;
    run([changed],true,0,6);
  }
  const count=alternatives(traces);
  if(mode===commandMode)assert.equal(count,230);
  if(mode===raidMode){
    assert.equal(count,793);
    // The fourth game reaches a no-debt skip with three cards and four HP.
    const frame=traces[3].moves[71].next;
    assert.deepEqual(frame.phaseWindow.request,[100016,4]);
    assert.deepEqual([frame.people[frame.owner].hand.length,frame.people[frame.owner].hp],[3,4]);
  }
  run(traces,false,count);
  reportPilot(mode,traces);
}
verify(commandMode,[[1,0],[1,1],[0,0],[6,1]],[
  [0,m=>m[6].action.choice=1],
  [0,m=>m[20].action.choice=0],
  [0,m=>m[49].action.choice=1],
  [1,m=>m[50].next.pilot.blocked=false],
  [0,m=>m[6].next.pilot.spent=false],
]);
verify(loyaltyMode,[[1,0],[1,2],[6,1],[2,0]],[
  [0,m=>m[8].action.choice=1],
  [0,m=>m[7].next.pilot.dodges=[62]],
  [1,m=>m[8].action.choice=3],
  [2,m=>m[18].next.pilot.extra=4],
  [2,m=>m[19].next.pilot.boost=true],
  [3,m=>m[8].next.pilot.banned=[]],
]);
verify(raidMode,[[1,0],[1,1],[0,2],[10,3]],[
  [0,m=>m[5].action.choice=1],
  [0,m=>m[6].next.pilot.range=3],
  [0,m=>m[8].next.pilot.candidates=[0]],
  [1,m=>m[9].action.choice=1],
  [1,m=>m[11].next.pilot.hit=3],
  [1,m=>m[12].next.pilot.settled=false],
  [2,m=>m[46].next.pilot.hit=1],
  [3,m=>m[57].next.pilot.candidates=[67]],
]);
verify(pangMode,[[0,0],[1,0],[8,1]],[
  [1,m=>m[5].action.name="决死",5],
  [1,m=>m[6].next.pilot.lockedAttack=1,6],
  [1,m=>m[7].action.choice=1,7],
  [1,m=>m[8].action.choice=1,8],
  [1,m=>m[4].next.pilot.lockedAttack=1,4],
  [1,m=>m[5].next.pilot.tag="",5],
  [1,m=>m[6].next.pilot.offer.paid=[0],6],
  [1,m=>m[7].next.pilot.offer.menu.reverse(),7],
  [1,m=>delete m[7].next.pilot.offer,7],
]);
for(const mode of [commandMode,loyaltyMode,raidMode,pangMode]){
  const key=mode.identity.generals.at(-1).versionKey;
  const skills=pilotRoster.find(h=>h.name===key).skills;
  for(const qualified of skills){
    const id=qualified.split("/")[1];
    if(id==="sk-2201")continue; // silent stat query covered by bidirectional distance test
    assert.ok(coverage.get(qualified)?.size,qualified);
    console.log(qualified,[...coverage.get(qualified)].sort().join(","));
  }
}
assert.deepEqual(coverage.get("msgs-2200-classic/sk-2202"),new Set(["slash","higher","duel","blocked"]));
console.log("Identity continuation batch (including negative checks and Lean):",Math.round(performance.now()-start),"ms");
