import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h208.ts";
import {identity} from "../../.nsh/h208/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h208/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h208/engine/index.ts";
import {project,command} from "../../.nsh/h208/engine/kernel.ts";
import {sealScenario} from "../../.nsh/h208/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const root=".nsh/h208/";
function play(v,seed){
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const scenario=sealScenario({...base,id:"h208-"+v.versionKey+"-"+v.revision,identity:{
    roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const equipment=s.h208?.id===1189 && s.h208.s.awakened && owner===q.actor?
      view.actions.find(a=>a.type==="play" && a.as==="杀" && !a.materials && scenario.cards[a.card].family==="装备"):undefined;
    const converted=equipment??(v.name==="SP关羽" && s.players[q.actor].general?.versionKey===v.versionKey?view.actions.find(a=>(a.type==="play"||a.type==="respond") && a.as==="杀" && !a.materials):undefined);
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
    assert.equal(next.players[owner].general.versionKey,v.versionKey);
    const spectator=perspective(next,(owner+1)%4);
    assert.ok(!("h208" in spectator));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  assert.notEqual(owner,undefined);
  const expected={
    1189:["convert","awaken","ride","boost"],3439:["assist"],3432:["grow","awaken","decline","draw"],
    1637:["compare","extra","boost"],2828:["draw","discard","damage"],4408:["reveal"],
    3024:["arm","gift","copy"],328:["choose","end","draw"],344:["mark","black","red"]
  };
  if(!process.argv[3])for(const branch of expected[v.versionKey.split("-")[1]])
    assert.ok(events.some(e=>e.branchId===branch),"Missing branch "+branch);
  if(!events.length)return;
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
  const seed=Number(process.argv[3]??(["刘晔","王朗","毛玠","王元姬","羊徽瑜"].includes(v.name)?2:0));
  try{assert.equal(play(v,seed),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
