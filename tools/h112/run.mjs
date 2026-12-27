import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h112.ts";
import {identity} from "../../.nsh/h112/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h112/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h112/engine/index.ts";
import {project,command} from "../../.nsh/h112/engine/kernel.ts";
import {sealScenario,definePack} from "../../.nsh/h112/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const root=".nsh/h112/";
const switched=process.argv.includes("--switch"),alt=switched||process.argv.includes("--alt");
const prefix=switched?"alt-switch-":alt?"alt-":"";
const expected={"msgs-2977-classic":["2998.look"],"msgs-3403-classic":["3404.multi","3405.discard"],
  "msgs-3412-classic":[switched?"3413.switch":"3413.red"]};
function play(v,seed){
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const extra=alt && v.versionKey==="msgs-3412-classic"?{rulePack:definePack([{
    id:3413,title:"福绵",point:"@selectTarget",bindTo:{general:{name:v.versionKey}},
    requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:1}}
  }])}:{};
  const scenario=sealScenario({...base,...extra,id:"h112-"+prefix+v.versionKey+"-"+v.revision,identity:{
    roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const action=index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):(alt && s.h112c?.owner===q.actor && view.actions.find(x=>x.type==="play" && x.extra?.length))||chooseBotAction(view);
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
    assert.ok(!("h112Proof" in spectator || "h112a" in spectator || "h112b" in spectator || "h112c" in spectator));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  assert.equal(new Set(events.map(e=>e.skillId)).size,2,v.name+" missing skill");
  if(alt)for(const label of expected[v.versionKey])assert.ok(m.state.h112Proof?.some(x=>x.label===label),label);
  const raw=encode(m);
  assert.deepEqual(restore(scenario,raw).state,m.state);
  assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"old"})));
  const file=root+prefix+v.versionKey+".trace.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
  const record={...(alt?{branches:m.state.h112Proof??[]}:{}),versionKey:v.versionKey,seed,owner,steps:m.state.revision,result:m.state.result,events,
    saveSha256:hash(raw),traceSha256:hash(data)};
  writeFileSync(root+prefix+v.versionKey+".json",JSON.stringify(record,null,2)+"\n");
  console.log(record.branches?.map(x=>x.label),v.name,seed,owner,record.steps,record.result,[...new Set(events.map(e=>e.skillId))]);
  return true;
}
for(const v of versions){
  if(switched && v.name!=="吴苋")continue;
  if(process.argv[2] && !process.argv[2].startsWith("--") && !v.versionKey.includes(process.argv[2]))continue;
  const seed=switched?2:0;
  try{assert.equal(play(v,seed),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
