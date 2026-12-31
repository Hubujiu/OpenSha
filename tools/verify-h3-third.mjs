import {checkReserveChoices,checkReserveRecord} from "./choice-controls.mjs";
import {checkReactionChoices} from "./choice-controls.mjs";
import {checkFieldChoices} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {cases,decideThird} from "../tests/h3-third.ts";
import {trySubmit} from "../engine/match.ts";
import {createHash} from "node:crypto";
const hash=value=>createHash("sha256").update(value).digest("hex");
import {skillTitle} from "../ui/labels.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {load} from "../standard/archive-session.ts";

mkdirSync(".nsh/verify",{recursive:true});
let label;
function run(trace,kind,reject=false){
  const path=".nsh/verify/"+label+"."+kind+(reject?".negative":"")+".trace.ndjson";
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[kind,path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  if(reject)assert.match(r.stderr,/rejected after revision/);
  console.log((r.stderr+r.stdout).trim());
}
for(const {name,versionKey:version,mode} of cases){
  const unit=version.replace("-classic","");
  const id=unit+"-identity";
  const seen=new Set(),traces=[];
  const schedule=JSON.parse(readFileSync("tools/h3-third-games.json","utf8"));
  for(const [seed,variant] of schedule[id]){
    let m=newMatch(mode,seed);
    const evidence=[],queue=heroVoiceQueue([]);
    let skillChoice;
    queue.reset(version);
    const trace={initial:project(m.state),moves:[]};
    const observe=trackPilot(trace,mode,seed,variant);
    traces.push(trace);
    while(m.state.prompt && m.state.revision<5000){
      const a=decideThird(m.state,version,variant),seq=m.state.sequence;
      const before=m,prev=m.state;
      if(prev.prompt.kind==="pick"){
        if(/^(推锋|设伏|贲育|天妒|先辅|筹策|鸡肋|啖酪|安东|应势|权计|自立|排异)/.test(prev.prompt.title))
          skillChoice??=trace.moves.length;
        const other=perspective(prev,(prev.prompt.actor+1)%prev.players.length);
        assert.equal(other.prompt.title,"选择中");
        assert.equal(other.prompt.options.length,0);
        assert.equal(other.actions.length,0);
      }
      m=submit(m,a);
      checkState(m.state);
      observe(m,seq);
      const events=perspective(m.state,0).events.filter(e=>e.seq>seq);
      const feed=publicVoiceEvents(version,events);
      queue.observe(feed);
      assert.equal(queue.take(),undefined); // No approved audio. Never claim playback.
      for(const e of feed){
        if(!e.address)continue;
        assert.equal(e.address.versionKey,version);
        seen.add(e.address.skillId+"/"+e.address.branchId);
        const event=events.find(x=>x.seq===e.seq);
        assert.equal(event.type,"skill");
        const general=m.state.players[event.actor].general;
        assert.equal(general.versionKey,version);
        assert.equal(e.address.kind,"skill");
        const source=e.address.skillId==="sk-273"?"sk-265":"printed";
        assert.equal(e.address.sourceId,source);
        assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
        if(source==="printed")assert.ok(general.skills.includes(version+"/"+e.address.skillId));
        else assert.ok(m.state.players[event.actor].spent.includes(version+"/"+source));
        const original=hash(encode(before));
        const rejected=trySubmit(before,{...a,at:a.at+1});
        assert.equal(rejected.accepted,false);
        assert.equal(hash(encode(rejected.match)),original);
        assert.equal(general.name,name);
        evidence.push({source,staleBefore:original,staleAfter:hash(encode(rejected.match)),revision:m.state.revision,seq:e.seq,actor:event.actor,skillId:e.address.skillId,branch:e.address.branchId});
      }
      trace.moves.push({action:command(a),next:project(m.state)});
    }
    assert.ok(m.state.result!==null);
    const rebuilt=restore(mode,encode(m));
    assert.deepEqual(rebuilt.state,m.state);
    const restoreBefore=hash(encode(m)),restoreAfter=hash(encode(rebuilt));
    assert.equal(restoreBefore,restoreAfter);
    assert.equal(encode(load(encode(m))),encode(m));
    console.log(version,seed,m.state.revision,[...seen]);
    label=id+"-"+seed+"-"+variant;
    const bad=structuredClone(trace);
    const pick=bad.moves[skillChoice];
    assert.equal(pick.action.kind,0);
    pick.action.choice=9999;
    run(bad,"verify",true);
    run(trace,"verify");
    if(version==="msgs-3998-classic"&&seed===1&&variant===0){
      checkReserveChoices(trace,version,[[17,"name"],[18,"seal"],[25,"cut"],[41,"price"],
        [110,"price"],[111,"price"],[112,"price"]]);
      checkReserveRecord(trace,version,18,p=>p.namedCards[0][2]++);
      checkReserveRecord(trace,version,25,(p,prior)=>p.namedCards=prior.namedCards);
    }
    if(version==="msgs-3776-classic"&&seed===1){
      if(variant===0)checkReserveChoices(trace,version,[[5,"post"],[48,"consent"],[49,"reply"]]);
      if(variant===1)checkReserveChoices(trace,version,[[49,"reply"],[189,"claim"]]);
    }
    if(version==="msgs-3956-classic"&&seed===1)checkReactionChoices(trace,version,[
      [5,"bind"],[11,"judge"],[13,"resolve"],[52,"resolve"],[172,"judge"],[175,"judge"]]);
    if(version==="msgs-4084-classic"&&seed===0)checkReactionChoices(trace,version,[
      [75,"impose"],[84,"cancel"],[168,"impose"]]);
    if(version==="msgs-4084-classic"&&seed===1)checkReactionChoices(trace,version,[
      [64,"impose"],[132,"cancel"],[149,"cancel"]]);
    if(version==="msgs-4084-classic"&&seed===2)checkReactionChoices(trace,version,[[63,"impose"]]);
    if(version==="msgs-3990-classic"&&seed===1)checkFieldChoices(trace,version,[[64,"select"],[71,"select"]]);
    if(version==="msgs-263-classic"&&seed===139)checkFieldChoices(trace,version,[
      [35,"accept"],[36,"deposit"],[146,"reward"],[148,"grant"],[214,"grant"]]);
    assert.ok(evidence.length);
  }
  for(const key of mode.identity.generals.at(-1).skills){
    const id=key.split("/")[1];
    assert.ok([...seen].some(branch=>branch.startsWith(id+"/")),key);
  }
  if(version==="msgs-263-classic")assert.ok(seen.has("sk-273/strike"));
  reportPilot(mode,traces);
}
