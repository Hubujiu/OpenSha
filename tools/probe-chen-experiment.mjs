// Isolated source experiment, NOT a formal roster or Lean acceptance receipt.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {judgmentMatches} from "../engine/atomic/judgment-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
const version="msgs-3338-classic",mode=pilotIdentity(5,version);
const dir=".nsh/verify/chen-experiment";mkdirSync(dir,{recursive:true});
const sha=x=>createHash("sha256").update(x).digest("hex");
const reached=new Set(), totals={steps:0,games:0,restores:0,hostRejected:0};
for(let seed=1;seed<=12;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]};
  let entries=0,otherRejects=0,tagCounts={};
  while(m.state.prompt&&trace.moves.length<5000){
    const old=m.state,q=old.prompt,v=perspective(old,q.actor),before=project(old);
    let a;
    const selected=v.candidates.findIndex(h=>h.versionKey===version);
    if(old.draft&&selected>=0)a=v.actions[selected];
    else if(before.pilot.tag==="judgmentRetrial"&&v.actions.length>1)a=v.actions[0];
    else if(v.prompt?.kind==="pick"&&/^(定品|法恩)/.test(v.prompt.title))a=v.actions[0];
    else {
      const chain=v.actions.find(a=>a.type==="play"&&v.scenario.cards[a.card].name==="铁索连环");
      a=chain??v.actions.find(a=>a.type==="activate"&&a.name.startsWith(version+"/"))??chooseBotAction(v);
    }
    if(q.kind==="pick"&&/^(定品|法恩)/.test(v.prompt?.title??"")||before.pilot.tag==="judgmentRetrial"){
      assert.deepEqual(restore(mode,encode(m)).state,old);totals.restores++;
      const other=perspective(old,(q.actor+1)%old.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      const bad=trySubmit(m,{...a,index:9999});assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));
    }
    try{m=submit(m,a);checkState(m.state);}
    catch(e){console.error(JSON.stringify({seed,revision:old.revision,tag:before.pilot.tag,action:command(a),flags:before.flags,err:String(e)}));throw e;}
    const next=project(m.state),cmd=command(a);assert.ok(judgmentMatches(before,next,cmd));
    trace.moves.push({action:cmd,next});
    const events=perspective(m.state,0).events.filter(e=>e.seq>old.sequence);
    for(const e of events)if(e.type==="skill"&&e.origin?.versionKey===version){
      reached.add(e.origin.skillId+"/"+e.origin.branchId);tagCounts[e.origin.branchId]=(tagCounts[e.origin.branchId]??0)+1;
    }
    for(const j of next.pilot.judgment.journal){
      entries++;reached.add("journal/"+j.kind);
      assert.ok(j.end>=j.start);
      const bad=structuredClone(next);const b=bad.pilot.judgment.journal.find(x=>x.kind===j.kind);
      b.card=b.card===162?1:b.card+1;
      assert.equal(judgmentMatches(before,bad,cmd),false);
      assert.throws(()=>certify(before,bad,cmd));totals.hostRejected++;otherRejects++;
      if(j.kind===2&&j.draw===0){
        const p=next.people[j.owner],edit=p.edits.find(e=>e.kind===8);
        if(edit){
          reached.add("red-status8");
          for(const code of [0,1,2,3,4,5,6,7,9]){
            const wrong=structuredClone(next);wrong.people[j.owner].edits.find(e=>e.kind===8).kind=code;
            assert.throws(()=>certify(before,wrong,cmd));totals.hostRejected++;otherRejects++;
          }
        }
      }
    }
  }
  assert.ok(m.state.result!==null);assert.deepEqual(restore(mode,encode(m)).state,m.state);
  totals.games++;totals.steps+=trace.moves.length;
  const row={seed,steps:trace.moves.length,entries,hostRejected:otherRejects,tags:tagCounts,raw:sha(JSON.stringify(trace)+"\n"),save:sha(encode(m))};
  console.log("CHEN_REAL_GAME "+JSON.stringify(row));
  if(entries)writeFileSync(dir+"/seed"+seed+".ndjson",JSON.stringify(trace)+"\n");
  if(["sk-3339/judge","sk-3339/black","sk-3339/red","sk-3340/flip","sk-3340/link","journal/0","journal/1","journal/2","journal/3","red-status8"].every(x=>reached.has(x)))break;
}
console.log("CHEN_EXPERIMENT "+JSON.stringify({...totals,reached:[...reached],lean:"not-run"}));
