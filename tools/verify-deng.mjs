import {legacyTranscript} from "./legacy-replay.mjs";
import {checkGiftBallots,checkGiftChoices,checkGiftRecord} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {deng} from "../tests/gift-fixtures.ts";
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
    const g=m.state,v=perspective(g,g.prompt.actor);
    const a=g.revision===5?v.actions.at(-1):g.revision===6?v.actions.find(x=>x.type==="end"):
      v.prompt.kind==="pick" && /^(急盟|率言)/.test(v.prompt.title)?v.actions[0]:decide07(g,key);
    m=submit(m,a);
    record(m,g.sequence);
    checkState(m.state);
    const events=perspective(m.state,2).events.filter(e=>e.seq>g.sequence);
    for(const e of publicVoiceEvents("deng",events)){
      if(!e.address)continue;
      assert.equal(e.address.versionKey,key);
      assert.equal(e.address.branchId,"base");
      seen.push([g.revision,e.address.skillId]);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.equal(m.state.players[0].general.versionKey,key);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  console.log(key,seed,m.state.result,trace.moves.length,JSON.stringify(seen));
  assert.deepEqual(seen,[[7,"sk-2834"],[38,"sk-2833"],[79,"sk-2833"],[118,"sk-2833"]]);
  return trace;
}
function verify(key,traces,negative=false,revision){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/rejected after revision|invalid pilot continuation/);
  if(revision!==undefined)assert(r.stderr.includes("rejected after revision "+revision+","),r.stderr);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
const trace=match(deng,1);
checkGiftChoices(trace,"exchange",[[38,"obtain"],[39,"exact"],[40,"exact"],[41,"exact"],[42,"exact"],
  [79,"obtain"],[80,"exact"],[81,"exact"],[118,"obtain"],[119,"exact"]]);
for(const [label,revision,mutate] of [
  ["erased",4,p=>delete p.giftChoice],
  ["blind",4,p=>p.giftChoice.menu[0][1]=42],
  ["shown",7,p=>p.giftChoice.shown.pop()],
  ["other",38,p=>p.giftChoice.other=(p.giftChoice.other+1)%5],
  ["paid",39,p=>p.giftChoice.paid=[]],
]){
  checkGiftRecord(trace,label,revision,mutate,/Gift request or exact payment/);
}
const wrong=structuredClone(trace);
assert.deepEqual(trace.moves.slice(8,11).map(m=>m.next.count),[3,2,1]);
assert.equal(wrong.moves[6].next.pilot.tag,"discardRequest");
wrong.moves[6].next.pilot.tag="";
verify(deng,[wrong],true,6);
const fake=structuredClone(trace);
assert.equal(fake.moves[7].next.pilot.tag,"discardPayment");
fake.moves[7].action.choice=1;
verify(deng,[fake],true,7);
checkGiftBallots([trace],".nsh/verify",["obtain","reveal","exact"]);
const old=legacyTranscript(trace);
assert.deepEqual(old.moves.slice(6,8).map(e=>e.next.pilot.tag),["dengOffer","dengGive"]);
verify(deng+".legacy",[old]);
old.moves[7].next.pilot.tag="";
verify(deng+".legacy",[old],true,7);
verify(deng,[trace]);
reportPilot(pilotIdentity(5,deng),[trace]);
