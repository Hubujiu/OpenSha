import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h109.ts";
const growth=process.argv.includes("--laishou");
const recovery=process.argv.includes("--jieyu");
assert.ok(!(growth && recovery));
const root=recovery?".nsh/h109-jieyu/":".nsh/h109/";
const load=file=>import("../../"+root+file);
const {identity}=await load("standard/identity.ts");
const {newMatch,submit,encode,restore,trySubmit}=await load("engine/match.ts");
const {chooseBotAction,perspective,checkState,legalActions}=await load("engine/index.ts");
const {project,command}=await load("engine/kernel.ts");
const {sealScenario,definePack}=await load("engine/ruleset/pack.ts");
const hash=s=>createHash("sha256").update(s).digest("hex");

const {nextVitals}=await load("engine/health.ts");
function blocked(m,scenario,action,err,trace,owner,v,seed){
  const cause=err.cause;
  assert.equal(owner,2);
  assert.equal(trace.moves.length,42);
  assert.deepEqual(cause,{seat:owner,hp:1,cap:3,incoming:3,afterHp:1,afterCap:6,life:"alive",
    changes:Array(3).fill({kind:5,amount:1}),origin:{versionKey:v.versionKey,skillId:"sk-13391",sourceId:"printed",branchId:"base"}});
  assert.throws(()=>nextVitals({life:0,hp:cause.hp,cap:cause.cap},cause.changes[0]),/Illegal health transition/);
  const raw=encode(m),restored=restore(scenario,raw);
  assert.deepEqual(restored.state,m.state);
  for(const match of [m,restored]){
    const before=JSON.stringify(match.state);
    const refused=trySubmit(match,action);
    assert.equal(refused.accepted,false);
    assert.equal(refused.reason,err.message);
    assert.equal(refused.match,match);
    assert.equal(JSON.stringify(match.state),before);
    assert.equal(encode(match),raw);
  }
  const file=root+"laishou.prefix.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  execFileSync(root+"formal/.lake/build/bin/rules",["prefix",file],{stdio:"inherit"});
  const record={seed,steps:trace.moves.length,uncommitted:cause,saveSha256:hash(raw),prefixSha256:hash(data)};
  writeFileSync(root+"laishou.json",JSON.stringify(record,null,2)+"\n");
  return true;
}

function play(v,seed){
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const own={bindTo:{general:{name:v.versionKey}},requireAll:[{isActor:{who:"owner"}}]};
  const modifier=v.versionKey==="msgs-13406-classic"?{rulePack:definePack([
    {...own,id:134081,title:"进讨·距离",point:"@inRange",replace:{fix:{n:1}}},
    {...own,id:134082,title:"进讨·次数",point:"@cardUsable",replace:{add:{n:1}}}
  ])}:{};
  const scenario=sealScenario({...base,...modifier,id:(recovery?"h109-jieyu-":"h109-")+v.versionKey+"-"+v.revision,identity:{
    roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const action=q.kind==="pick" && ["伺怠 · 选择目标","说盟 · 拼点并结束出牌","雪恨 · 转化杀","枪舞 · 不计次的杀"].includes(q.title)?view.actions[0]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
    const before=JSON.stringify(s);
    assert.equal(trySubmit(m,{...action,at:-1}).accepted,false);
    assert.equal(JSON.stringify(s),before);
    try{m=submit(m,action)}catch(err){
      if(!growth || err.message!=="来寿 requires an audited maximum-HP increase")throw err;
      assert.equal(JSON.stringify(s),before);
      return blocked(m,scenario,action,err,trace,owner,v,seed);
    }
    const next=m.state;
    checkState(next);
    assert.equal(JSON.stringify(s),before);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
    if(owner===undefined || next.draft)continue;
    assert.equal(next.players[owner].general.versionKey,v.versionKey);
    const spectator=perspective(next,(owner+1)%4);
    assert.ok(!("h109a" in spectator || "h109b" in spectator || "h109c" in spectator));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  if(growth)throw Error("Missing mandatory prevention");
  if(recovery){
    assert.ok(events.some(e=>e.skillId==="sk-13618"));
    assert.ok(trace.moves.some(m=>m.next.transfers.some(t=>t.src===1 && t.dst===3+4*owner)));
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
  if(growth?v.versionKey!=="msgs-13385-classic":recovery?v.versionKey!=="msgs-13582-classic":process.argv[2] && !v.versionKey.includes(process.argv[2]))continue;
  const seed=({"来敏":growth?0:7,"SP徐庶":5,"张星彩":4,"孙乾":2})[v.name]??0;
  try{assert.equal(play(v,seed),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
