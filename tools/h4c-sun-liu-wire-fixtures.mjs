// Actual Frame fixtures from Sun Zi Liu Fang mandatory host matches plus real non-Sun draft.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {newMatch,perspective,submit,checkState} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {sunLiuMatches,sunLiuFlip} from "../engine/abilities/h4c-sun-liu-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {catalog} from "../engine/generated.ts";
const pin="f16686462b50340b8c6b106bded2d02b8ab82970",dir=".nsh/verify/h4c-sun-liu";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),pin);
const samples=[];
const keys=["sunLiuScraps","sunLiuTargets","sunLiuCards","supplyCard","supplyTargets","hanSupplies","louSpent","louPending","louMenu","louResponse"];
function add(name,frame){
  const p=frame.pilot;
  for(const key of keys)assert.ok(Object.hasOwn(p,key),name+" missing "+key);
  for(const [key,value] of [["supplyCard",0],["supplyTargets",[]],["hanSupplies",[]],["louSpent",false],["louPending",[]],["louMenu",[]],["louResponse",false]])assert.deepEqual(p[key],value);
  const flips=frame.people.flatMap((p,i)=>p.edits.filter(x=>x.kind===9).map(x=>({seat:i,value:x.value})));
  assert.equal(frame.people.flatMap(p=>p.edits).filter(x=>x.kind===8).length,0);
  samples.push({name,expected:true,frame,scraps:p.sunLiuScraps,targets:p.sunLiuTargets,cards:p.sunLiuCards,flips});
}
let m=newMatch(pilotIdentity(5,"msgs-2731-classic"),0);
while(m.state.draft){
  const v=perspective(m.state,m.state.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey==="msgs-2731-classic");
  m=submit(m,v.actions[i>=0?i:0]);checkState(m.state);
}
assert.ok(m.state.players.some(p=>p.general?.versionKey==="msgs-2731-classic"));
const ordinary=project(m.state);assert.deepEqual(ordinary.pilot.sunLiuScraps,[]);assert.deepEqual(ordinary.pilot.sunLiuTargets,[]);assert.deepEqual(ordinary.pilot.sunLiuCards,[]);add("actual-non-sun-draft-defaults",ordinary);
const accept=JSON.parse(readFileSync(dir+"/seed-2-2-0.ndjson","utf8")),other=JSON.parse(readFileSync(dir+"/seed-2-3-0.ndjson","utf8"));
const traces=[accept,other],frames=traces.flatMap(t=>[t.initial,...t.moves.map(m=>m.next)]);
const target=frames.find(f=>f.pilot.tag==="sunLiuTarget"&&f.pilot.sunLiuTargets.length);
const pay=frames.find(f=>f.pilot.tag==="sunLiuPay"&&f.pilot.sunLiuCards.length);
const gui=frames.find(f=>f.pilot.tag==="sunLiuGui"&&f.pilot.sunLiuScraps.length>=2);
assert.ok(target);assert.ok(pay);assert.ok(gui);
assert.ok(pay.pilot.sunLiuCards.every(id=>pay.people[pay.actor].hand.includes(id)));
assert.equal(new Set(gui.pilot.sunLiuScraps.map(id=>catalog[id][2])).size,gui.pilot.sunLiuScraps.length);
add("actual-jiyu-target-menu",target);add("actual-jiyu-private-card-menu",pay);add("actual-guizao-eligible-discard-suits",gui);
let witnessed=false;
for(const trace of traces){
  let before=trace.initial;
  for(const m of trace.moves){
    const next=m.next,owner=before.owner,flip=sunLiuFlip(before,m.action,owner);
    if(flip!==undefined){
      assert.ok(sunLiuMatches(before,next,m.action));
      assert.deepEqual(next.people[owner].edits.filter(x=>x.kind===9),[{kind:9,value:flip}]);
      assert.deepEqual(next.people[before.actor].changes.filter(x=>x.kind===1).map(x=>x.amount),[1]);
      add("actual-spade-status-nine-and-loss",next);witnessed=true;break;
    }
    before=next;
  }
  if(witnessed)break;
}
assert.ok(witnessed,"actual black-spade status-nine must be observed");
for(const positive of samples.slice())for(const key of keys){
  const bad=structuredClone(positive);delete bad.frame.pilot[key];
  samples.push({...bad,name:positive.name+"-missing-"+key,expected:false});
}
writeFileSync(dir+"/wire-samples.json",JSON.stringify(samples)+"\n");
console.log(JSON.stringify({candidate:pin,actualPositive:samples.filter(x=>x.expected).map(x=>({name:x.name,scraps:x.scraps,targets:x.targets,cards:x.cards,flips:x.flips})),missingFieldNegatives:samples.filter(x=>!x.expected).length,lean:"not-run-by-generator"}));
