import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h209.ts";
import {identity} from "../../.nsh/h209/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h209/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h209/engine/index.ts";
import {project,command} from "../../.nsh/h209/engine/kernel.ts";
import {sealScenario} from "../../.nsh/h209/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const root=".nsh/h209/";
// Each row has its own trace, terminal result and observed branch requirements.
const trials={
  5366:[0,"treasury grant provoke"],
  3664:[0,"challenge take"],
  12848:[7,"compare prevent shield"],
  13224:[15,"mark redirect blame punish"],
  13511:[0,"guard prevent recover pay"],
  4363:[15,"inspect correct wrong spare"],
  14390:[4,"inspect replace mark loss discard clear"],
  13875:[4,"give slash redirect reward counter dodge"],
  13374:[10,"record give draw imitate"]
};
function play(v,seed,required){
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const scenario=sealScenario({...base,id:"h209-"+v.versionKey+"-"+v.revision,identity:{
    roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const converted=v.name==="王经" && q.actor===owner?view.actions.find(a=>
      (a.type==="play"||a.type==="respond") && a.as && !a.materials):undefined;
    const action=converted??(index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view));
    const before=JSON.stringify(s);
    assert.equal(trySubmit(m,{...action,at:-1}).accepted,false);
    assert.equal(JSON.stringify(s),before);
    m=submit(m,action);
    const next=m.state;
    checkState(next);
    assert.equal(JSON.stringify(s),before);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
    if(owner===undefined || next.draft)continue;
    assert.deepEqual(next.players[owner].general,hero);
    if(s.draft)assert.equal(next.players[owner].maxHp,v.hp);
    const spectator=perspective(next,(owner+1)%4);
    assert.ok(!("h209" in spectator));
    assert.ok(spectator.players.every(p=>!("hand" in p) && !("storage" in p)));
    if(q.actor!==owner && !s.result)assert.ok(!("h209" in view));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  assert.notEqual(owner,undefined);
  if(!events.length)return;
  for(const branch of required.split(" "))
    assert.ok(events.some(e=>e.branchId===branch),"Missing public branch "+branch);
  for(const skill of v.skills)
    assert.ok(events.some(e=>e.versionKey+"/"+e.skillId===skill),"No release "+skill);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-0-classic";
  assert.throws(()=>project(wrong));
  assert.equal(m.state.players[owner].general.name,v.name);
  const raw=encode(m);
  assert.deepEqual(restore(scenario,raw).state,m.state);
  assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"old"})));
  const file=root+v.versionKey+".trace.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
  const bad=root+v.versionKey+".invalid.ndjson";
  trace.moves[0].action.stamp=1;
  writeFileSync(bad,JSON.stringify(trace)+"\n");
  const rejected=spawnSync(root+"formal/.lake/build/bin/rules",["verify",bad],{encoding:"utf8"});
  assert.notEqual(rejected.status,0);
  assert.match(rejected.stderr+rejected.stdout,/rejected after revision 0,/);
  const record={versionKey:v.versionKey,seed,owner,steps:m.state.revision,result:m.state.result,events,
    saveSha256:hash(raw),traceSha256:hash(data)};
  writeFileSync(root+v.versionKey+".json",JSON.stringify(record,null,2)+"\n");
  console.log(v.name,seed,owner,record.steps,record.result,[...new Set(events.map(e=>e.skillId))]);
  return true;
}
for(const v of versions){
  if(process.argv[2] && !process.argv[2].split(",").includes(v.versionKey.split("-")[1]))continue;
  const [seed,required]=trials[v.versionKey.split("-")[1]];
  try{assert.equal(play(v,seed,required),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
