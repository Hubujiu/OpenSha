import {checkFieldChoices} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,trySubmit,restore,restoreAsync,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

mkdirSync(".nsh/verify",{recursive:true});
function verify(key,traces,negative=null){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative!==null)assert.ok(r.stderr.includes("rejected after revision "+negative+","),r.stderr);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
import {legalActions} from "../engine/index.ts";
import {guanDecision} from "../tests/guan.ts";
import {guan,hongju,qingce,zhengrong} from "../tests/guan-reference.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";

const mode=pilotIdentity(5,guan),seat=4,seed=0;
const digest=s=>createHash("sha256").update(s).digest("hex");
const report={versionKey:guan,revision:26745,mode:mode.id,seed,seat,
  commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  events:[],restored:[],refusals:[],accepted:false,playback:"pending"};
const speech=pilotSpeech();
speech.reset(mode.id,0);
let m=newMatch(mode,seed);
const trace={initial:project(m.state),moves:[]};
const record=trackPilot(trace,mode,seed);
const resume=x=>{
  const saved=encode(x),loaded=restore(mode,saved);
  assert.deepEqual(loaded.state,x.state);
  assert.equal(encode(loaded),saved);
  return loaded;
};
function alternatives(start){
  const p=start.state.players[seat],skip=submit(start,legalActions(start.state).at(-1));
  assert.deepEqual(skip.state.players[seat].fields,p.fields);
  assert.equal(skip.state.players[seat].maxHp,3);
  let pair=start;
  for(let i=0;i<4;i++){
    pair=resume(submit(pair,legalActions(pair.state)[0]));
    assert.deepEqual(perspective(pair.state,0).actions,[]);
  }
  pair=submit(pair,legalActions(pair.state).at(-1));
  const next=pair.state.players[seat];
  assert.ok(next.hand.includes(p.fields[0])&&next.hand.includes(p.fields[1]));
  assert.deepEqual(next.fields,[p.fields[2],p.hand[0],p.hand[1]]);
  assert.equal(next.maxHp,3);
}
while(m.state.prompt && m.state.revision<500){
  const g=m.state,q=g.prompt,p=g.players[seat],a=guanDecision(g);
  if(!g.draft){
    assert.equal(p.general.versionKey,guan);
    assert.equal(p.general.name,"毌丘俭");
    assert.equal(p.general.faction,"魏");
    report.draftedAt??=g.revision;
  }
  const ballot=q.kind==="pick" && /^(征荣|鸿举|清侧)/.test(q.title);
  const refuse=(x,action)=>{
    const before=encode(x),bad=trySubmit(x,action);
    assert.ok(!bad.accepted && bad.match===x && encode(x)===before);
  };
  if(ballot){
    assert.equal(q.actor,seat);
    for(let i=0;i<seat;i++){
      const view=perspective(g,i);
      assert.equal(view.prompt.title,"选择中");
      assert.deepEqual(view.prompt.options,[]);
      assert.deepEqual(view.actions,[]);
      assert.ok(!("hand" in view.players[seat]));
    }
    refuse(m,{...a,actor:0});refuse(m,{...a,index:q.options.length});
    m=resume(m);report.restored.push(g.revision);
    if(q.title==="征荣"){
      assert.ok(q.options.every(o=>o.target!==undefined&&o.target!==seat&&o.card===undefined));
      assert.equal(p.h4honor%2,0);
    }
    if(g.revision===254)alternatives(m);
    if(q.title==="清侧"){
      const cancel=submit(m,legalActions(g).at(-1));
      assert.deepEqual(cancel.state.players[seat].fields,p.fields);
      assert.deepEqual(cancel.state.discardPile,g.discardPile);
      assert.ok(!cancel.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin));
    }
  }
  m=submit(m,a);
  const t=m.state,r=t.players[seat];
  checkState(t);
  record(m,g.sequence);
  if(ballot){refuse(m,a);report.refusals.push(g.revision);}
  trace.moves.push({action:command(a),next:project(t)});
  const view=perspective(t,0),delta=t.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin);
  const observed=speech.observe(view,g.sequence).filter(e=>e.address.kind==="skill");
  assert.deepEqual(speech.observe(view,g.sequence),[]);
  assert.equal(speech.take(),undefined);
  assert.equal(observed.length,delta.length);
  for(const e of delta){
    const id=e.origin.skillId,derived=id===qingce.id;
    assert.equal(e.actor,seat);
    assert.deepEqual(e.origin,{versionKey:guan,skillId:id,sourceId:derived?hongju.id:"printed",branchId:"base"});
    const ticket=observed.find(x=>x.seq===e.seq);
    assert.deepEqual(ticket.address,{kind:"skill",...e.origin});
    assert.equal(ticket.available,false);
    if(derived){
      // Use the real public event and its restored public speaker. No clip or test audio.
      const reject=(event=e,player={},prompt=view.prompt)=>{
        const guard=pilotSpeech();guard.reset(mode.id,g.sequence);
        const players=view.players.map(x=>x.seat===seat?{...x,...player}:x);
        assert.deepEqual(guard.observe({...view,players,events:[event],prompt},g.sequence),[]);
        assert.equal(guard.take(),undefined);
      };
      for(const patch of [{sourceId:"printed"},{sourceId:"derived"},{sourceId:"sk-265"},
        {branchId:"unknown"},{kind:"death"}])reject({...e,origin:{...e.origin,...patch}});
      reject(e,{spent:[]});
      reject(e,{spent:["msgs-263-classic/sk-265"]});
      reject(e,{general:{...view.players[seat].general,skills:[]}});
      reject(e,{partner:view.players[seat].general});
      reject(e,{seat:0});
      reject(e,{}, {kind:"draft",actor:seat});
      reject({...e,actor:0});
      const step=q.options[a.index].steps[0];
      assert.equal(step.kind,"field");
      assert.equal(step.id,1000006);
      assert.equal(step.stage,"grant");
      assert.ok(p.fields.includes(step.card)&&!r.fields.includes(step.card));
      assert.ok(t.discardPile.includes(step.card)&&t.discardPile.includes(step.discard));
      assert.ok(r.spent.includes(hongju.key));
    }else{
      if(id===zhengrong.id){
        const target=g.players[q.options[a.index].target],card=r.fields.at(-1);
        assert.ok([...target.hand,...Object.values(target.equipment)].includes(card));
        assert.equal(r.fields.length,(p.fields?.length??0)+1);
      }else{
        assert.equal(id,hongju.id);
        assert.equal(t.turn.phase,"prepare");
        assert.ok(t.players.some(x=>x.life==="dead")&&r.fields.length>=3);
        assert.equal(r.hand.length,p.hand.length+r.fields.length);
      }
    }
    for(const patch of [{skillId:"sk-0"},{versionKey:guan+"-alt"},{sourceId:"acquired"}]){
      const guard=pilotSpeech();guard.reset(mode.id,g.sequence);
      assert.deepEqual(guard.observe({...view,events:[{...e,origin:{...e.origin,...patch}}]},g.sequence),[]);
    }
    const guard=pilotSpeech();guard.reset(mode.id,g.sequence);
    assert.deepEqual(guard.observe({...view,events:[e],players:view.players.map(x=>x.seat===seat?{...x,concealed:true}:x)},g.sequence),[]);
    guard.reset(mode.id,t.sequence);
    assert.deepEqual(guard.observe(perspective(resume(m).state,0),0),[]);
    assert.equal(guard.take(),undefined);
    report.events.push({at:t.revision,seq:e.seq,...e.origin,route:"missing"});
  }
}
assert.equal(m.state.result,"主忠");
assert.equal(m.state.revision,283);
assert.deepEqual(report.events.map(e=>e.at),[44,177,244,254,259,261,263,271,273]);
assert.deepEqual([zhengrong,hongju,qingce].map(s=>report.events.filter(e=>e.skillId===s.id).length),[4,1,4]);
assert.equal(report.restored.length,11);
assert.equal(report.refusals.length,11);
resume(m);
verify(guan,[trace]);
checkFieldChoices(trace,guan,[[43,"sample"],[254,"exchange"],[255,"exchange"],[256,"exchange"],
  [258,"grant"],[260,"grant"],[262,"grant"],[272,"grant"]]);
const counterexamples=[
  [43,"wrong-seat",x=>x.action.actor=0],
  [43,"bad-deposit",x=>x.next.transfers.find(m=>m.dst===47).src=1],
  [256,"no-awakening",x=>x.next.people[seat].awakened=false],
  [256,"wrong-swap",x=>x.next.transfers.find(m=>m.src===47).dst=1],
  [257,"wrong-source",x=>x.action.name="msgs-263-classic/sk-273"],
  [258,"unpaid",x=>x.next.transfers.shift()]
];
for(const [index,name,corrupt] of counterexamples){
  const bad=structuredClone(trace);corrupt(bad.moves[index]);
  verify(guan+"-"+name,[bad],index);
}
Object.assign(report,{moves:m.state.revision,result:m.state.result,lean:"accepted",leanRejected:counterexamples.map(a=>a[1]),
  saveSha256:digest(encode(m)),traceSha256:digest(JSON.stringify(trace)+"\n")});
const saved=encode(m);
assert.equal(m.moves.length,283);
for(const cold of [restore(mode,saved),await restoreAsync(mode,saved)]){
  assert.deepEqual(cold.state,m.state);
  assert.deepEqual(cold.moves,m.moves);
  assert.equal(encode(cold),saved);
  for(const p of m.state.players)assert.deepEqual(perspective(cold.state,p.seat),perspective(m.state,p.seat));
}
writeFileSync(".nsh/verify/"+guan+".candidate.json",JSON.stringify(report,null,2)+"\n");
console.log(report.moves,report.result,report.traceSha256,report.saveSha256);
reportPilot(mode,[trace]);
