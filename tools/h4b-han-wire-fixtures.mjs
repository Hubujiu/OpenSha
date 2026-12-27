// Produce actual wire-decode fixtures from one genuine non-Han draft and the mandatory Han host replay.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {newMatch,perspective,submit,checkState} from "../engine/index.ts";
import {project,supplyUse,supplyTargetsMatch} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
const pin="fd7d2d8ff81d701c755bd58e03bc3ab259c75bdc",dir=".nsh/verify/h4b-han";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const samples=[];
function add(name,frame){
  const p=frame.pilot;
  for(const [key,value] of [["louSpent",false],["louPending",[]],["louMenu",[]],["louResponse",false]]){assert.ok(Object.hasOwn(p,key));assert.deepEqual(p[key],value);}
  for(const key of ["supplyCard","supplyTargets","hanSupplies"])assert.ok(Object.hasOwn(p,key));
  samples.push({name,expected:true,frame,card:p.supplyCard,targets:p.supplyTargets,pending:p.hanSupplies});
}
let m=newMatch(pilotIdentity(5,"msgs-3170-classic"),0);
while(m.state.draft){
  const view=perspective(m.state,m.state.prompt.actor),i=view.candidates.findIndex(h=>h.versionKey==="msgs-3170-classic");
  m=submit(m,view.actions[i>=0?i:0]);checkState(m.state);
}
assert.ok(m.state.players.some(p=>p.general?.versionKey==="msgs-3170-classic"));
const nonHan=project(m.state);
assert.equal(nonHan.pilot.supplyCard,0);assert.deepEqual(nonHan.pilot.supplyTargets,[]);assert.deepEqual(nonHan.pilot.hanSupplies,[]);
add("actual-non-han-draft-defaults",nonHan);
const trace=JSON.parse(readFileSync(dir+"/accept.ndjson","utf8"));
const frames=[trace.initial,...trace.moves.map(m=>m.next)],idx=frames.findIndex(f=>f.pilot.supplyCard>0);
assert.ok(idx>=0&&idx<trace.moves.length,"mandatory trace must contain a real supply menu");
const window=frames[idx],move=trace.moves[idx],card=window.pilot.supplyCard-1,target=window.pilot.supplyTargets[move.action.choice];
assert.equal(window.pilot.tag,"shenduan");assert.ok(window.pilot.supplyTargets.length>0);assert.ok(window.discard.includes(card));
assert.ok(supplyUse(window,move.action,move.next.transfers));assert.ok(supplyTargetsMatch(window,move.next,move.action));
add("real-supply-material-and-target-menu",window);
const pending=frames.slice(idx+1).find(f=>f.pilot.hanSupplies.some(x=>x.card===card));
if(pending){assert.deepEqual(pending.pilot.hanSupplies.find(x=>x.card===card),{card,target});add("real-suspended-supply-target",pending);}
const completed=frames.slice(idx+1).find(f=>!f.resolving.includes(card)&&!f.pilot.hanSupplies.some(x=>x.card===card)&&f.pilot.supplyCard===0);
assert.ok(completed,"real conversion must clear its pending target");
assert.ok(completed.people[target].delays.includes(card)||completed.discard.includes(card));
assert.deepEqual(completed.pilot.supplyTargets,[]);assert.deepEqual(completed.pilot.hanSupplies,[]);
add("actual-conversion-completed-and-cleared",completed);
const keys=["supplyCard","supplyTargets","hanSupplies","louSpent","louPending","louMenu","louResponse"];
for(const positive of samples.slice())for(const key of keys){
  const bad=structuredClone(positive);assert.ok(Object.hasOwn(bad.frame.pilot,key));delete bad.frame.pilot[key];
  samples.push({...bad,name:positive.name+"-missing-"+key,expected:false});
}
writeFileSync(dir+"/wire-samples.json",JSON.stringify(samples)+"\n");
console.log(JSON.stringify({candidate:pin,actualPositive:samples.filter(x=>x.expected).map(x=>({name:x.name,card:x.card,targets:x.targets,pending:x.pending})),missingFieldNegatives:samples.filter(x=>!x.expected).length,lean:"not-run-by-generator"}));
