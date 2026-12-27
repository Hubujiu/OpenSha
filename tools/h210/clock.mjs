// Additional regressions only. The four acceptance games in run.mjs keep
// all their branch assertions and their original save/trace fingerprints.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {trialGeneral} from "../../engine/abilities/h210.ts";
import {identity} from "../../.nsh/h210/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h210/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h210/engine/index.ts";
import {project,command} from "../../.nsh/h210/engine/kernel.ts";
import {scheduled} from "../../.nsh/h210/engine/schedule.ts";
import {sealScenario} from "../../.nsh/h210/engine/ruleset/pack.ts";

const root=".nsh/h210/",key="msgs-2759-classic",marker=key+"/sk-4775:before-prepare";
const base=identity(4),hero=trialGeneral(key);
const scenario=sealScenario({...base,id:"h210-"+key+"-"+hero.revision,identity:{
  roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
const hash=s=>createHash("sha256").update(s).digest("hex");
const phases=f=>f.ticks.filter(t=>t.kind===2).map(t=>t.value);
function verify(path,trace,expected){
  const data=JSON.stringify(trace)+"\n";
  writeFileSync(path,data);
  const r=spawnSync(root+"formal/.lake/build/bin/rules",["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  if(expected===undefined){
    assert.equal(r.status,0,r.stderr);
    assert.match(r.stdout,/accepted 1 complete match/);
  }else{
    assert.notEqual(r.status,0);
    assert.ok((r.stderr+r.stdout).includes("rejected after revision "+expected+","));
  }
  return hash(data);
}
function play(seed,at,owner,reply,ordinary){
  const stem=root+key+"-clock-"+seed;
  let m=newMatch(scenario,seed),open=0,closed=0;
  const trace={initial:project(m.state),moves:[]};
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    assert.ok(s.revision<900);
    const index=view.candidates.findIndex(h=>h.versionKey===key);
    const a=index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
    const before=project(s);
    if(s.revision===at+1){
      assert.equal(q.kind,"counter");
      assert.equal(a.type,reply);
      const saved=encode(m);
      assert.equal(trySubmit(m,{...a,at:-1}).accepted,false);
      assert.equal(encode(m),saved);
      m=restore(scenario,saved);
      assert.deepEqual(m.state,s);
    }
    m=submit(m,a);
    const g=m.state,next=project(g);
    checkState(g);
    assert.ok(scheduled(before,next));
    trace.moves.push({action:command(m.moves.at(-1)),next});
    if(next.flags.includes(marker)){
      open++;
      assert.equal(s.revision,at);
      assert.equal(g.turn.phase,"play");
      assert.equal(g.turn.seat,owner);
      assert.equal(g.players[owner].general.versionKey,key);
      assert.equal(g.h210.s.extraActive,true);
      assert.equal(g.h210.s.extraCard,true);
      assert.equal(g.prompt.kind,"counter");
      assert.equal(g.scenario.cards[g.prompt.use.card].name,"无中生有");
      assert.deepEqual(next.ticks.at(-1),{kind:0,value:owner});
      assert.equal(next.phase,0);
      assert.ok(!perspective(g,(owner+1)%4).turn.flags.includes(marker));
    }
    if(before.flags.includes(marker)){
      closed++;
      assert.equal(g.h210.s.extraActive,false);
      assert.equal(g.turn.number,s.turn.number);
      assert.equal(g.turn.seat,owner);
      assert.deepEqual(phases(next),ordinary);
    }
  }
  assert.equal(open,1);
  assert.equal(closed,1);
  const save=encode(m);
  assert.deepEqual(restore(scenario,save).state,m.state);
  const traceSha256=verify(stem+".ndjson",trace);
  // All mutations are typed frames and must fail at the altered transition.
  for(const [name,k,mutate] of [
    ["lost-marker",at,f=>{f.flags=f.flags.filter(x=>x!==marker);}],
    ["false-slot",at,f=>{f.phase=3;}],
    ["missing-prepare",at+1,f=>{f.ticks=f.ticks.filter(t=>t.kind!==2 || t.value!==0);}],
    ["duplicate-prepare",at+1,f=>{f.ticks.unshift({kind:2,value:0});}],
  ]){
    const original=trace.moves[k].next;
    const altered=structuredClone(original);
    mutate(altered);
    assert.equal(scheduled(trace.moves[k-1].next,altered),false,name);
    trace.moves[k].next=altered;
    verify(stem+".invalid.ndjson",trace,k);
    trace.moves[k].next=original;
  }
  return {seed,owner,at,reply,ordinary,steps:m.state.revision,result:m.state.result,
    saveSha256:hash(save),traceSha256};
}
const matches=[play(9,30,2,"pass",[0,1]),play(21,8,0,"respond",[0,1,2,3]),play(26,3,3,"pass",[0,1,2,3])];
const receipt={versionKey:key,revision:hero.revision,matches};
writeFileSync(root+"clock.json",JSON.stringify(receipt,null,2)+"\n");
console.log("3 Dangxian interruptions restored, 3 terminal traces accepted, 12 invalid clocks rejected by TS and Lean");
