// Run after lake build. Pass the H3-04 deliveries directory as argv[2]. Traces remain private.
import {spawnSync} from "node:child_process";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {contestFrame} from "../engine/contest/check.ts";

import {cases,decideFourth} from "../tests/h3-fourth.ts";
import {trySubmit} from "../engine/match.ts";
import {createHash} from "node:crypto";
const hash=value=>createHash("sha256").update(value).digest("hex");
import {skillTitle} from "../ui/labels.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {load} from "../ui/session.ts";

mkdirSync(".nsh/verify",{recursive:true});
let label;
function run(trace,kind,reject=false,at,diagnostic){
  const path=".nsh/verify/"+label+"."+kind+(reject?".negative":"")+".trace.ndjson";
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[kind,path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  if(at!==undefined)assert.ok((r.stderr+r.stdout).includes("rejected after revision "+at+","));
  if(diagnostic)assert.ok((r.stderr+r.stdout).includes(diagnostic));
  console.log((r.stderr+r.stdout).trim());
}
for(const {name,versionKey:version,mode,pairs} of cases){
  const unit=version.replace("-classic","");
  const id=unit+"-"+(pairs?"ranked":"identity");
  if(process.argv[3] && !id.includes(process.argv[3]))continue;
  const season=mode.id.slice("contest-".length);
  const bytes=readFileSync(process.argv[2]+"/"+unit+".json");
  const doc=JSON.parse(bytes);
  assert.equal(doc.versionKey,version);
  assert.equal(doc.name,name);
  const seen=new Set(),matches=[];
  const schedule=JSON.parse(readFileSync("tools/h3-fourth-games.json","utf8"));
  for(const [seed,variant] of schedule[id]){
    let m=newMatch(mode,seed);
    const evidence=[],queue=heroVoiceQueue([]);
    queue.reset(version);
    const trace=pairs?{mode:season,initial:contestFrame(m.state),steps:[]}:{initial:project(m.state),moves:[]};
    while(m.state.prompt && m.state.revision<5000){
      const a=decideFourth(m.state,version,variant),seq=m.state.sequence;
      const before=m,prev=m.state;
      if(prev.prompt.kind==="pick"){
        const other=perspective(prev,(prev.prompt.actor+1)%prev.players.length);
        assert.equal(other.prompt.title,"选择中");
        assert.equal(other.prompt.options.length,0);
        assert.equal(other.actions.length,0);
      }
      m=submit(m,a);
      checkState(m.state);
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
        const source="printed";
        assert.equal(e.address.sourceId,source);
        assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
        assert.ok(general.skills.includes(version+"/"+e.address.skillId));

        const original=hash(encode(before));
        const rejected=trySubmit(before,{...a,at:a.at+1});
        assert.equal(rejected.accepted,false);
        assert.equal(hash(encode(rejected.match)),original);
        if(doc){
          assert.equal(general.name,doc.name);
          assert.equal(general.hp,doc.hp);
          assert.equal(general.faction,doc.faction);
          assert.equal(general.gender,doc.sex);
          assert.equal(doc.skills.find(x=>x.skillId===e.address.skillId)?.title,event.name);
          const candidates=doc.voice.filter(x=>x.address.kind==="skill" && x.address.skillId===e.address.skillId &&
            x.address.branchId===e.address.branchId && x.address.sourceId===source && x.address.versionKey===version);
          assert.equal(candidates.length,1);
          assert.ok(candidates[0].subtitle.length>0 && candidates[0].approved===false);
        }
        evidence.push({source,staleBefore:original,staleAfter:hash(encode(rejected.match)),revision:m.state.revision,seq:e.seq,actor:event.actor,skillId:e.address.skillId,branch:e.address.branchId});
      }
      if(pairs)trace.steps.push({actor:a.actor,stamp:a.at,moves:m.state.transfers,next:contestFrame(m.state)});
      else trace.moves.push({action:command(a),next:project(m.state)});
    }
    assert.ok(m.state.result!==null);
    const rebuilt=restore(mode,encode(m));
    assert.deepEqual(rebuilt.state,m.state);
    const restoreBefore=hash(encode(m)),restoreAfter=hash(encode(rebuilt));
    assert.equal(restoreBefore,restoreAfter);
    assert.equal(encode(load(encode(m))),encode(m));
    console.log(version,seed,m.state.revision,[...seen]);
    label=id+"-"+seed+"-"+variant;
    if(unit==="msgs-2161"){
      const checks=seed===11?[trace.moves.findIndex(x=>x.next.pilot.tag==="xunyou/confirm")+1]:variant===0?[6,7,27,28]:variant===3?[41]:variant===12?[6,9]:[7];
      for(const at of checks){
        const forged=structuredClone(trace),row=forged.moves[at],prior=forged.moves[at-1].next;
        assert.equal(row.action.kind,0);
        assert.ok(prior.pilot.tag.startsWith("xunyou/"));
        row.action.choice=row.action.choice===0?1:0;
        assert.ok(row.action.choice<prior.count);
        label=id+"-"+seed+"-"+variant+"-wrong-choice-"+at;
        if(prior.pilot.tag==="xunyou/confirm" && row.next.receipts.length)run(forged,"verify",true,at);
        else run(forged,"verify",true,undefined,"invalid pilot continuation");
      }
      label=id+"-"+seed+"-"+variant;
    }
    if(unit==="msgs-2217"){
      if(seed===68){
        const saved=trace.moves[277].next,recovered=trace.moves[278].next;
        assert.equal(saved.people[2].life,1);
        assert.equal(recovered.people[2].life,0);
        assert.equal(recovered.pilot.tag,"dian/dealt");
        assert.equal(recovered.pilot.range,3);
        for(const rev of [301,583]){
          assert.equal(trace.moves[rev-1].next.draw.length,3);
          const moves=trace.moves[rev].next.transfers;
          assert.ok(moves.some(m=>m.src===1 && m.dst===0));
          assert.equal(moves.filter(m=>m.src===0 && m.dst===2).length,4);
        }
      }
      const atList=seed===1?(variant===1?[5,11]:variant===2?[6,15,44]:variant===3?[6,152]:[5,6,15,156,168]):
        seed===2?[6,13,14]:seed===68?[279,302,584]:[39,135];
      for(const at of atList){
        const forged=structuredClone(trace),row=forged.moves[at],prior=forged.moves[at-1].next;
        assert.equal(row.action.kind,0);
        assert.ok(prior.pilot.tag.startsWith("dian/"));
        row.action.choice=row.action.choice===0?1:0;
        assert.ok(row.action.choice<prior.count);
        label=id+"-"+seed+"-"+variant+"-wrong-choice-"+at;
        run(forged,"verify",true,undefined,"invalid pilot continuation");
      }
      label=id+"-"+seed+"-"+variant;
    }
    if(unit==="msgs-1983"){
      const checks=variant===24?[9,12,17]:seed===1?[7,10,11]:seed===11?[97]:[7];
      for(const at of (seed===18?[21]:checks)){
        const forged=structuredClone(trace),row=forged.moves[at],prior=forged.moves[at-1].next;
        assert.equal(row.action.kind,0);
        assert.ok(prior.pilot.tag.startsWith("hong/"));
        row.action.choice=row.action.choice===0?1:0;
        assert.ok(row.action.choice<prior.count && prior.pilot.hongOptions[row.action.choice]!==999);
        label=id+"-"+seed+"-"+variant+"-wrong-choice-"+at;
        run(forged,"verify",true,undefined,"invalid pilot continuation");
      }
      label=id+"-"+seed+"-"+variant;
    }
    if(unit==="msgs-2224" && seed===1){
      // Keep the command in range. Changing its private index must no longer
      // agree with the real paid card, reward or damage on the recorded path.
      const at=variant===92?121:variant===91?27:26;
      const forged=structuredClone(trace);
      const row=forged.moves[at];
      assert.equal(row.action.kind,0);
      assert.equal(row.action.stamp,at);
      row.action.choice=row.action.choice===0?1:0;
      assert.ok(row.action.choice<forged.moves[at-1].next.count);
      label+="-legal-index-wrong-result";
      run(forged,"verify",true,undefined,"invalid pilot continuation");
      label=id+"-"+seed+"-"+variant;
    }
    if(unit==="msgs-2731" && (variant===81 || variant===82)){
      const base=label;
      const reject=(suffix,at,edit)=>{
        const wrong=structuredClone(trace);
        label=base+"-"+suffix;
        edit(wrong.moves[at]);
        run(wrong,"verify",true,at);
      };
      assert.equal(trace.moves[40].next.pilot.range,14);
      assert.equal(trace.moves[42].next.pilot.range,43);
      if(variant===81){
        reject("deferred",40,({next})=>{
          next.prompt=4; next.count=1; next.pilot.tag=""; next.pilot.range=0; next.pilot.supplySeats=[];
        });
        reject("redirect",41,({action})=>{action.choice=1});
        reject("occupied",42,({next})=>{next.pilot.supplySeats[0]=0});
      }else{
        assert.equal(trace.moves[41].action.choice,4);
        reject("unpaid",41,({action})=>{action.choice=0});
      }
      label=base;
    }
    const bad=structuredClone(trace);
    if(pairs){
      const wrong=structuredClone(trace);
      wrong.mode="pairs";
      run(wrong,"contest",true);
      const seat=bad.steps.find(e=>!e.next.draft).next.seats.find(p=>p.general===version);
      seat.general="msgs-3833-classic";
    }else{
      const pick=bad.moves.find(x=>x.action.kind===0 && x.action.stamp>6)??bad.moves.find(x=>x.action.kind===0);
      assert.ok(pick);
      pick.action.choice=9999;
    }
    label=id+"-"+seed+"-"+variant;
    run(bad,pairs?"contest":"verify",true);
    run(trace,pairs?"contest":"verify");
    assert.ok(evidence.length);
    matches.push({seed,variant,restoreBefore,restoreAfter,traceSha256:hash(JSON.stringify(trace)+"\n"),leanAccepted:true,negativeRejected:true,moves:m.state.revision,result:m.state.result,winners:m.state.winners,events:evidence});
  }
  const expected=new Set(doc.voice.filter(v=>v.address.kind==="skill").map(v=>v.address.skillId+"/"+v.address.branchId));
  // 2v2 has no lord. Xing Shuai cannot be issued or accepted in that scenario.
  if(pairs && unit==="msgs-2325"){
    for(const branch of ["summon","aid"])expected.delete("sk-2349/"+branch);
    assert.ok([...seen].every(tag=>!tag.startsWith("sk-2349/")));
  }
  const missing=[...expected].filter(k=>!seen.has(k));
  const report={version,name,scenario:mode.id,deliverySha256:hash(bytes),matches,missing};
  writeFileSync(".nsh/verify/"+id+".json",JSON.stringify(report,null,2)+"\n");
  assert.deepEqual(missing,[],id+" missing "+missing.join(","));
}
