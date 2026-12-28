import {checkFieldChoices} from "./choice-controls.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chooseBotAction,newMatch,perspective,submit,trySubmit,restore,encode,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {fourthA} from "../engine/abilities/h4a-binding.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {skillTitle} from "../ui/labels.ts";

const dir=".nsh/verify/h4a-pair";
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const hash=value=>createHash("sha256").update(value).digest("hex");
const cases=[
  {version:"msgs-2846-classic",seed:1,skill:"sk-2847",branches:["draw"]},
  {version:"msgs-1642-classic",seed:0,skill:"sk-1664",branches:["store","reduce"]},
];
function decide(g,version){
  const v=perspective(g,g.prompt.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&index>=0)return v.actions[index];
  if(v.prompt?.kind==="pick"&&/^(精策|司敌)/.test(v.prompt.title))return v.actions[0];
  return v.actions.find(a=>a.type==="activate"&&a.name.startsWith(version+"/"))??chooseBotAction(v);
}
function verify(path,trace,reject=false){
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  console.log((r.stderr+r.stdout).trim());
}
for(const {version,seed,skill,branches} of cases){
  const profile=fourthA.find(h=>h.versionKey===version),mode=pilotIdentity(5,version);
  assert.equal(mode.identity.generals.at(-1).revision,profile.revision);
  assert.throws(()=>pilotIdentity(4,version));assert.throws(()=>pilotIdentity(5,profile.name));
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},seen=new Map(),mid=0,selected=false;
  const queue=heroVoiceQueue([]);queue.reset(version);
  while(m.state.prompt&&trace.moves.length<5000){
    const prev=m.state,q=prev.prompt,a=decide(prev,version);
    if(prev.draft&&perspective(prev,q.actor).candidates.some(h=>h.versionKey===version))selected=true;
    if(q.kind==="pick"){
      const other=perspective(prev,(q.actor+1)%prev.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      if(/^(精策|司敌)/.test(q.title)){
        assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
      }
    }
    const saved=encode(m),rev=prev.revision;
    const old=trySubmit(m,{...a,at:rev+1});assert.equal(old.accepted,false);assert.equal(encode(old.match),saved);
    m=submit(m,a);checkState(m.state);trace.moves.push({action:command(a),next:project(m.state)});
    const events=perspective(m.state,0).events.filter(e=>e.seq>prev.sequence),feed=publicVoiceEvents(version,events);
    queue.observe(feed);assert.equal(queue.take(),undefined);
    for(const e of feed){
      if(e.address?.kind!=="skill"||e.address.versionKey!==version)continue;
      assert.equal(e.address.skillId,skill);assert.equal(e.address.sourceId,"printed");
      const event=events.find(x=>x.seq===e.seq),general=m.state.players[event.actor].general;
      assert.equal(event.type,"skill");assert.equal(general.versionKey,version);
      assert.equal(event.name,skillTitle(version+"/"+skill));
      assert.equal(general.revision,profile.revision);
      assert.ok(general.skills.includes(version+"/"+skill));assert.ok(branches.includes(e.address.branchId));
      seen.set(e.address.branchId,(seen.get(e.address.branchId)??0)+1);
      assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
    }
  }
  assert.ok(selected);assert.ok(m.state.result);assert.ok(mid>0);
  assert.deepEqual([...seen.keys()].sort(),branches.slice().sort(),version+" branch coverage");
  const data=encode(m);assert.equal(encode(restore(mode,data)),data);
  const rejected=structuredClone(trace);
  const pick=rejected.moves.find(x=>x.action.kind===0&&x.action.stamp>6)??rejected.moves.find(x=>x.action.kind===0);
  assert.ok(pick);pick.action.choice=9999;
  verify(dir+"/"+version+"-negative.ndjson",rejected,true);
  verify(dir+"/"+version+".ndjson",trace);
  if(version==="msgs-1642-classic")checkFieldChoices(trace,version,[[42,"store"],[45,"reduce"],[119,"reduce"]]);
  const evidence={version,revision:profile.revision,seed,steps:trace.moves.length,result:m.state.result,branches:Object.fromEntries(seen),midRestores:mid,saveSHA:hash(data),traceSHA:hash(JSON.stringify(trace)+"\n")};
  console.log(JSON.stringify(evidence));
  writeFileSync(dir+"/"+version+".json",JSON.stringify(evidence,null,2)+"\n");
}
