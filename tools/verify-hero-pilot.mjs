import {trackPilot,reportPilot} from "./hero-evidence.mjs";
// Run after tools/verify.mjs. Real shuffled draft, full deck, no state edits.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {encode,newMatch,restore,submit,legalActions,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotDecision} from "../tests/hero-pilot.ts";
import {fleetSkills,wangJun} from "../tests/set-trials.ts";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const mode=pilotIdentity(5,wangJun.versionKey);
let m=newMatch(mode,0);
let cancelled;
const trace={initial:project(m.state),moves:[]},seen=new Set();
const record=trackPilot(trace,mode,0);
while(m.state.prompt && trace.moves.length<5000){
  const before=m.state,a=pilotDecision(before);
  if(!cancelled && a.type==="activate" && a.name===fleetSkills[0].key){
    const open=submit(m,a);
    const cancel=legalActions(open.state).at(-1);
    const back=submit(open,cancel);
    assert.deepEqual(before.events,back.state.events);
    cancelled={initial:trace.initial,moves:[...trace.moves,
      {action:command(a),next:project(open.state)},{action:command(cancel),next:project(back.state)}]};
  }
  m=submit(m,a);
  record(m,before.sequence);
  checkState(m.state);
  for(const e of m.state.events){
    if(e.seq<=before.sequence || e.type!=="skill" || !e.origin)continue;
    assert.equal(e.origin.versionKey,wangJun.versionKey);
    assert.equal(m.state.players[e.actor].general.versionKey,e.origin.versionKey);
    seen.add(e.origin.skillId);
    assert.deepEqual(restore(mode,encode(m)).state,m.state);
  }
  trace.moves.push({action:command(a),next:project(m.state)});
}
assert.ok(m.state.result);
assert.deepEqual(seen,new Set(wangJun.skillIds));
assert.deepEqual(restore(mode,encode(m)).state,m.state);
const path=".nsh/verify/pilot.trace.ndjson";
function verify(record=trace,verb="verify"){
  writeFileSync(path,JSON.stringify(record)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[verb,path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.signal,null);
  return r;
}
for(const skill of fleetSkills){
  const action=trace.moves.find(m=>m.action.name===skill.key).action;
  action.name=skill.key+"-wrong";
  const rejected=verify();
  assert.equal(rejected.status,1,rejected.stderr);
  console.log("Rejected",action.name,rejected.stderr.trim());
  action.name=skill.key;
}
const prefix=verify(cancelled,"prefix");
assert.equal(prefix.status,0,prefix.stderr);
console.log(prefix.stdout.trim());
const cut=trace.moves.findIndex(m=>m.action.name===fleetSkills[1].key);
const pick=trace.moves[cut+1].action;
assert.equal(pick.choice,0);
pick.choice=1; // A different linked target, leaving the original release in the ledger.
const wrongTarget=verify();
assert.equal(wrongTarget.status,1);
assert.match(wrongTarget.stderr,/invalid ordered selection, rank history or repayment/);
console.log("Rejected substituted target:",wrongTarget.stderr.trim());
pick.choice=0;
const valid=verify();
assert.equal(valid.status,0,valid.stderr);
console.log(valid.stdout.trim(),[...seen]);
reportPilot(mode,[trace]);

// Seven seats, seed 4: the owner cuts his own link, dies, and the
// engine advances before asking for another command. Phase flags expire.
const seven=pilotIdentity(7,wangJun.versionKey);
let game=newMatch(seven,4),fatal=false;
const deathTrace={initial:project(game.state),moves:[]};
while(game.state.prompt && deathTrace.moves.length<5000){
  const s=game.state,a=pilotDecision(s);
  game=submit(game,a);
  checkState(game.state);
  const t=game.state;
  if(s.revision===101){
    assert.ok(t.turn.number>s.turn.number);
    assert.equal(t.players[s.turn.seat].life,"dead");
    assert.ok(t.events.some(e=>e.seq>s.sequence && e.type==="skill" &&
      e.actor===s.turn.seat && e.origin?.skillId===fleetSkills[1].id));
    fatal=true;
  }
  deathTrace.moves.push({action:command(a),next:project(t)});
}
assert.ok(fatal && game.state.result);
assert.deepEqual(restore(seven,encode(game)).state,game.state);
const checkedDeath=verify(deathTrace);
assert.equal(checkedDeath.status,0,checkedDeath.stderr);
console.log("Fatal self-release:",checkedDeath.stdout.trim());
