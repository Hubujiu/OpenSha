// Standalone Lean checks for the stage registry and training turns.
// Use the game API throughout, with no edits to the game, phase or stack.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {checkState,chooseBotAction,encode,legalActions,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {allowedStage} from "../engine/pve.ts";
import {maTraining} from "../standard/pve.ts";

const formal=fileURLToPath(new URL("../formal/",import.meta.url));
const version=readFileSync(resolve(formal,"lean-toolchain"),"utf8").trim().split(":v").at(-1);
const portable=resolve(formal,"../.nsh/lean-"+version+"-windows/bin/lake.exe");
const lake=process.platform==="win32"?(existsSync(portable)?portable:"lake.exe"):"lake";
const lean=(...args)=>execFileSync(lake,["env","lean","-DwarningAsError=true",...args],
  {cwd:formal,encoding:"utf8"});
for(const name of ["Bai","Luo","Ma","Niu","Ye"])lean("H1"+name+".lean");
const {bindings,branches,orders}=JSON.parse(lean("--run","PveStage.lean"));

assert.equal(bindings.filter(b=>b.allowed).length,5);
for(const {entry,allowed} of bindings){
  const {versionKey,revision,stage}=entry;
  assert.equal(allowedStage(versionKey,revision,stage),allowed,JSON.stringify(entry));
}

const mode=maTraining();
assert.ok(mode.training && !mode.identity && !mode.contest);
const start=newMatch(mode,1);
const end=legalActions(start.state).find(a=>a.actor===0 && a.type==="end");
assert.ok(end);
const m=submit(start,end);
checkState(m.state);
assert.equal(m.state.prompt?.title,"炼狱");
assert.equal(m.state.prompt.actor,0);
assert.deepEqual(perspective(m.state,1).prompt.options,[]);
const saved=encode(m);
const resumed=restore(mode,saved);
assert.deepEqual(resumed.state,m.state);
assert.deepEqual(branches.filter(b=>b.accept!==null).map(b=>b.accept),[true,false]);
for(const {actor,at,index,accept,hits} of branches){
  const action={type:"choose",actor,at,index};
  const result=trySubmit(m,action);
  assert.equal(result.accepted,accept!==null,JSON.stringify(action));
  if(accept===null){
    assert.equal(result.match,m);
    assert.equal(encode(m),saved);
    assert.deepEqual(m.state,resumed.state);
    continue;
  }
  const next=result.match;
  checkState(next.state);
  assert.deepEqual(next.state,submit(resumed,action).state);
  assert.equal(trySubmit(next,action).accepted,false);
  const events=perspective(next.state,2).events.filter(e=>e.seq>m.state.sequence);
  const damage=events.filter(e=>e.type==="damage").map(({seq,turn,...hit})=>hit);
  assert.deepEqual(damage,hits);
  assert.deepEqual(next.state.players.map((p,i)=>m.state.players[i].hp-p.hp),
    m.state.players.map(p=>hits.filter(h=>h.actor===p.seat).reduce((n,h)=>n+h.amount,0)));
  const origins=events.filter(e=>e.type==="skill" && e.actor===0).map(e=>e.origin);
  assert.deepEqual(origins,accept?[{versionKey:"msgs-16322-classic",skillId:"sk-16327",
    sourceId:"printed",branchId:"base"}]:[]);
  assert.deepEqual(restore(mode,encode(next)).state,next.state);
}
console.log("Matched",bindings.length,"Lean stage checks and",branches.length,"training inferno submissions.");

// This seed has no fire mitigation or chains. Observe the scheduler through
// a death between two hits, then a final hit with only one opponent alive.
let game=newMatch(mode,0),interrupted=false;
const seen=new Set(),sizes=new Set();
while(game.state.prompt && game.state.revision<500){
  const before=game.state;
  game=submit(game,chooseBotAction(perspective(before,before.prompt.actor)));
  checkState(game.state);
  const delta=perspective(game.state,2).events.filter(e=>e.seq>before.sequence);
  for(const [i,e] of delta.entries()){
    if(e.type!=="skill" || !e.origin)continue;
    assert.equal(e.actor,0);
    assert.equal(e.origin.versionKey,"msgs-16322-classic");
    seen.add(e.origin.skillId);
    if(e.origin.skillId==="sk-16324"){
      assert.equal(delta[i-1].phase,"prepare");
      assert.equal(delta[i+1].type,"discard");
      assert.ok(before.players[0].delays.some(d=>d.card===delta[i+1].card));
    }else if(e.origin.skillId==="sk-16325"){
      assert.equal(delta[i+1].type,"take");
      assert.equal(delta[i+1].card,null);
    }else if(e.origin.skillId==="sk-16327"){
      const living=before.players.filter(p=>p.life==="alive").map(p=>p.seat);
      const {targets}=orders.find(o=>o.living.join()===living.join());
      sizes.add(targets.length);
      const hits=delta.filter(d=>d.type==="damage" && d.source===0 && d.nature==="fire");
      assert.deepEqual(hits.map(d=>d.actor),targets);
      if(hits.length===2 && delta.some(d=>d.type==="death" && d.seq>hits[0].seq && d.seq<hits[1].seq))
        interrupted=true;
    }
  }
}
assert.equal(interrupted,true);
assert.deepEqual(sizes,new Set([1,2]));
assert.deepEqual(seen,new Set(["sk-16324","sk-16325","sk-16327"]));
assert.equal(game.state.result,0);
assert.deepEqual(restore(mode,encode(game)).state,game.state);
console.log("Checked Ma Mian training order through victory in",game.state.revision,"moves.");
