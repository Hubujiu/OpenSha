import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h110.ts";
import {identity} from "../../.nsh/h110/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h110/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h110/engine/index.ts";
import {project,command} from "../../.nsh/h110/engine/kernel.ts";
import {sealScenario,definePack} from "../../.nsh/h110/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const root=".nsh/h110/";
function play(v,seed){
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const own={bindTo:{general:{name:v.versionKey}},requireAll:[{isActor:{who:"owner"}}]};
  const modifier=v.versionKey==="msgs-1541-classic"?{rulePack:definePack([
    {...own,id:1539,title:"马术",point:"@distance",replace:{add:{n:-1}}}
  ])}:{};
  const scenario=sealScenario({...base,...modifier,id:"h110-"+v.versionKey+"-"+v.revision,identity:{
    roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const action=q.kind==="pick" && q.title.startsWith("H110 ")?view.actions[0]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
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
    assert.ok(!("h110a" in spectator || "h110b" in spectator || "h110c" in spectator));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  if(!events.length)return;
  const raw=encode(m);
  assert.deepEqual(restore(scenario,raw).state,m.state);
  assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"old"})));
  const file=root+v.versionKey+".trace.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
  const record={versionKey:v.versionKey,seed,owner,steps:m.state.revision,result:m.state.result,events,
    saveSha256:hash(raw),traceSha256:hash(data)};
  writeFileSync(root+v.versionKey+".json",JSON.stringify(record,null,2)+"\n");
  console.log(v.name,seed,owner,record.steps,record.result,[...new Set(events.map(e=>e.skillId))]);
  return true;
}
for(const v of versions){
  if(process.argv[2] && !v.versionKey.includes(process.argv[2]))continue;
  const seed=({"msgs-2741-classic":7,"msgs-1541-classic":1,"msgs-3369-classic":1})[v.versionKey]??0;
  try{assert.equal(play(v,seed),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
