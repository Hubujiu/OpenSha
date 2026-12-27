// Run after lake build. Pass the H3-04 deliveries directory as argv[2]. Traces remain private.
import {spawnSync} from "node:child_process";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {contestFrame} from "../engine/contest/check.ts";

import {cases,decideFifth} from "../tests/h3-fifth.ts";
import {trySubmit} from "../engine/match.ts";
import {createHash} from "node:crypto";
const hash=value=>createHash("sha256").update(value).digest("hex");
import {skillTitle} from "../ui/labels.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {load} from "../ui/session.ts";

mkdirSync(".nsh/verify",{recursive:true});
let label;
const gaps=[];
function run(trace,kind,reject=false){
  const path=".nsh/verify/"+label+"."+kind+(reject?".negative":"")+".trace.ndjson";
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[kind,path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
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
  const schedule=JSON.parse(readFileSync("tools/h3-fifth-games.json","utf8"));
  for(const [seed,variant] of schedule[id]){
    let m=newMatch(mode,seed);
    const evidence=[],queue=heroVoiceQueue([]);
    queue.reset(version);
    const trace=pairs?{mode:season,initial:contestFrame(m.state),steps:[]}:{initial:project(m.state),moves:[]};
    while(m.state.prompt && m.state.revision<5000){
      const a=decideFifth(m.state,version,variant),seq=m.state.sequence;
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
        const general=m.state.players.find(p=>p.general?.versionKey===version)?.general;
        assert.ok(general);
        const owner=m.state.players[event.actor].general;
        const legacy=m.state.legacy2494?.find(t=>t.actor===event.actor);
        const derived=e.address.skillId==="sk-2509";
        if(derived || owner?.versionKey!==version){
          assert.equal(version,"msgs-2494-classic");
          assert.ok(legacy && (derived || e.address.skillId==="sk-2508" && legacy.inherit));
        }else assert.ok(general.skills.includes(version+"/"+e.address.skillId));
        assert.equal(e.address.kind,"skill");
        const source=derived?"sk-2508":"printed";
        assert.equal(e.address.sourceId,source);
        assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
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
    if(unit==="msgs-2752" && variant===81){
      const floor=structuredClone(trace);
      const discard=floor.moves.find(x=>x.next.revision===354).next;
      assert.equal(discard.count,4);
      discard.count=3; // the old, incorrect one-card floor
      label+="-old-floor";
      run(floor,"verify",true);
      label=id+"-"+seed+"-"+variant;
    }
    if(unit==="msgs-14304"){
      const swapped=structuredClone(trace);
      const deal=swapped.moves.find(x=>x.next.initialOrder.length);
      const ts=deal.next.transfers;
      assert.deepEqual(ts.slice(20,22).map(t=>t.id),[162,163]);
      assert.equal(evidence.filter(e=>e.skillId==="sk-14287" && e.branch==="opening").length,1);
      [ts[20],ts[21]]=[ts[21],ts[20]];
      label+="-swapped";
      run(swapped,"verify",true);
      label=id+"-"+seed+"-"+variant;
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
  const missing=[...expected].filter(k=>!seen.has(k));
  const report={version,name,scenario:mode.id,deliverySha256:hash(bytes),matches,missing};
  writeFileSync(".nsh/verify/"+id+".json",JSON.stringify(report,null,2)+"\n");
  for(const key of missing)gaps.push(id+" missing "+key);
}
assert.deepEqual(gaps,[],gaps.join(", "));
