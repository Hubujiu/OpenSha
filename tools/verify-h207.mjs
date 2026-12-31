import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {ma,huang} from "../tests/h207.ts";
import {decide07} from "../tests/h207.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";

mkdirSync(".nsh/verify",{recursive:true});
function match(key,seed,plan,defense){
  const mode=pilotIdentity(5,key);
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]},seen=[];
  const record=trackPilot(trace,mode,seed,[plan,defense]);
  while(m.state.prompt && trace.moves.length<5000){
    const g=m.state,a=decide07(g,key,plan,defense);
    if(g.prompt.kind==="pick" && /^(烈弓|铁骑)/.test(g.prompt.title)){
      const v=perspective(g,(g.prompt.actor+1)%5);
      assert.deepEqual(v.prompt.options,[]);
      assert.equal(v.prompt.title,"选择中");
      if(!seen.length)assert.deepEqual(restore(mode,encode(m)).state,g);
    }
    m=submit(m,a);
    record(m,g.sequence);
    checkState(m.state);
    const events=perspective(m.state,2).events.filter(e=>e.seq>g.sequence);
    for(const e of publicVoiceEvents("h207",events)){
      if(!e.address)continue;
      assert.equal(e.address.versionKey,key);
      assert.equal(e.address.skillId,key===ma?"sk-3523":"sk-3527");
      seen.push([g.revision,e.address.branchId]);
    }
    trace.moves.push({action:command(a),next:project(m.state)});
  }
  assert.ok(m.state.result);
  assert.equal(m.state.players[0].general.versionKey,key);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  console.log(key,seed,m.state.result,trace.moves.length,JSON.stringify(seen));
  assert.ok(seen.some(([,b])=>b===(key===huang?"reveal":plan===defense?"blocked":plan?"draw":"raid")));
  return trace;
}
function alternatives(traces){
  let count=0;
  for(const trace of traces){
    let prev=trace.initial;
    for(const {action,next} of trace.moves){
      const menu=prev.pilot.strike?.menu;
      if(menu){
        assert.equal(prev.count,menu.choices.length);
        assert.equal(action.kind,0);
        assert(action.choice>=0&&action.choice<prev.count);
        certify(prev,next,action);
        for(let choice=0;choice<prev.count;choice++)if(choice!==action.choice){
          assert.throws(()=>certify(prev,next,{...action,choice}),/suppression lifetime|targeted strike receipt/,
            menu.stage+" at "+prev.revision+" choice "+choice);
          count++;
        }
      }
      prev=next;
    }
  }
  return count;
}
function forge(key,trace,find,change){
  const copy=structuredClone(trace);
  const index=copy.moves.findIndex(m=>find(m.next.pilot.strike,m.next));
  assert(index>0);
  const {next,action}=copy.moves[index],prev=copy.moves[index-1].next;
  certify(prev,next,action);
  change(next.pilot.strike,next);
  assert.throws(()=>certify(prev,next,action),/targeted strike receipt/);
  verify(key,[copy],true);
}
function verify(key,traces,negative=false,audit=0){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),[audit?"strikes":"verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/rejected after revision|invalid pilot continuation/);
  if(audit)assert(r.stdout.includes("Lean rejected "+audit+" other strike choices."),r.stdout);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
for(const key of [ma,huang]){
  const traces=(key===ma?[[1,0],[0,1],[0,0]]:[[0,0]]).map(([a,b])=>match(key,1,a,b));
  const bad=structuredClone(traces[0]);
  const move=bad.moves.find((m,i)=>i>=5 && m.action.kind===0 && bad.moves[i-1].next.actor===0);
  move.action.choice=999;
  verify(key,[bad],true);
  const wrong=structuredClone(traces[0]);
  wrong.moves.find(m=>m.next.pilot.tag===(key===ma?"sealPlan":"suitOffer")).next.pilot.tag=key===ma?"counterPlan":"planOffer";
  verify(key,[wrong],true);
  if(key===ma){
    for(const field of ["silenced","silenceTarget"]){
      const forged=structuredClone(traces[0]);
      const index=forged.moves.findIndex(m=>m.next.pilot.tag==="sealPlan");
      const {next,action}=forged.moves[index];
      const previous=forged.moves[index-1].next;
      certify(previous,next,action);
      delete next.pilot[field];
      assert.throws(()=>certify(previous,next,action),/suppression lifetime/);
      verify(key,[forged],true);
    }
  }
  if(key===ma){
    forge(key,traces[0],w=>w?.menu?.stage==="counterPlan",w=>w.menu.plan=1);
    forge(key,traces[0],w=>w?.notes[0]?.cue.endsWith("/draw"),w=>w.notes[0].cue=w.notes[0].cue.replace("/draw","/blocked"));
    forge(key,traces[1],w=>w?.menu?.stage==="planObtain"&&w.menu.choices.length>1,w=>w.menu.choices.reverse());
    forge(key,traces[2],w=>w?.notes[0]?.cue.endsWith("/blocked"),w=>w.notes=[]);
  }else{
    forge(key,traces[0],w=>w?.banks.length,w=>w.banks[0].suits.push(w.banks[0].suits[0]));
    forge(key,traces[0],w=>w?.evading,w=>w.evading=0);
    forge(key,traces[0],w=>w?.notes.some(n=>n.kind==="record"),(w,t)=>{
      const n=w.notes.find(n=>n.kind==="record");
      n.card=t.draw.find(i=>!t.transfers.some(m=>m.id===i));
      assert(Number.isInteger(n.card));
    });
    forge(key,traces[0],w=>w?.notes[0]?.bonus>0,w=>w.notes[0].bonus--);
    forge(key,traces[0],w=>w?.notes[0]?.shown.length>1,w=>w.notes[0].shown.reverse());
    forge(key,traces[0],w=>w?.evading,w=>w.locks[0].target=w.locks[0].owner);
    forge(key,traces[0],w=>w?.notes.some(n=>n.kind==="clear"),w=>w.notes=w.notes.filter(n=>n.kind!=="clear"));
  }
  const count=alternatives(traces);
  assert.equal(count,key===ma?38:3);
  verify(key,traces,false,count);
  reportPilot(pilotIdentity(5,key),traces);
}
