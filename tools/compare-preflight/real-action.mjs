import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,trySubmit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {project,command,certify} from "../../engine/kernel.ts";
import {comparisonMatches} from "../../engine/atomic/comparison-check.ts";
import {printed} from "../../engine/abilities/filters.ts";
const key="msgs-3664-classic/sk-3668",version="msgs-3664-classic",mode=pilotIdentity(5,version);
const sha=x=>createHash("sha256").update(x).digest("hex");
const dir=".nsh/verify/private-compare";mkdirSync(dir,{recursive:true});
const hostOnly=process.argv.includes("--host-only"),runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
function lean(name,trace,reject=false){
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(trace)+"\n");
 if(hostOnly)return;
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});if(r.error)throw r.error;
 assert.equal(r.status,reject?1:0,r.stderr);console.log((r.stderr+r.stdout).trim());
}
function pickPair(g,desired){
 const p=g.players[g.turn.seat];if(p.general?.versionKey!==version)return null;
 for(const t of g.players)if(t!==p&&t.life==="alive"&&t.hand.length)
  for(const a of p.hand)for(const b of t.hand){
   const ar=printed(g,p,a).rank,br=printed(g,t,b).rank;
   if((ar===br?"tie":ar>br?"owner-win":"peer-win")===desired)return {target:t.seat,a,b};
  }
 return null;
}
function rejectAction(m,a){const x=trySubmit(m,a);assert.equal(x.accepted,false);assert.equal(encode(x.match),encode(m));}
function run(seed,desired){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},planned=null,done=false,restored=0,privateSteps=0,neg=[],cancelled=false,publicCount=0;
 let outcome=null,compareAt=-1;
 for(let i=0;i<2500&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g),tag=before.pilot.tag;
  assert.ok(!v.actions.some(a=>a.type==="activate"&&a.name===version+"/sk-3667"),"borrow must remain reactive rather than manually activated");
  const targetIndex=v.candidates.findIndex(h=>h.versionKey===version);
  let a;
  if(g.draft&&targetIndex>=0)a=v.actions[targetIndex];
  else if(tag==="compareTarget"){
    if(!cancelled){
      a=v.actions.at(-1);assert.ok(a);cancelled=true;
    }else {const at=v.prompt.options.findIndex(o=>o.target===planned?.target);assert.ok(at>=0);a=v.actions[at];}
  }else if(tag==="compareOwner"||tag==="comparePeer"){
    const id=tag==="compareOwner"?planned?.a:planned?.b,at=v.prompt.options.findIndex(o=>o.card===id);assert.ok(at>=0);a=v.actions[at];
    for(const observer of g.players.filter(p=>p.seat!==q.actor)){
      const other=perspective(g,observer.seat);assert.equal(other.prompt.title,"选择中");
      assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
    }
    rejectAction(m,{...a,actor:(q.actor+1)%g.players.length});rejectAction(m,{...a,at:a.at-1});rejectAction(m,{...a,index:9999});privateSteps++;
    const recovered=restore(mode,encode(m));assert.deepEqual(recovered.state,g);assert.deepEqual(submit(recovered,a).state,submit(m,a).state);restored++;
  }else if(!done&&v.actions.some(a=>a.type==="activate"&&a.name===key)){
    planned=pickPair(g,desired);
    if(planned)a=v.actions.find(a=>a.type==="activate"&&a.name===key);
  }
  a??=chooseBotAction({...v,actions:v.actions.filter(a=>!(a.type==='activate'&&a.name===key))});
  m=submit(m,a);checkState(m.state);const next=project(m.state),cmd=command(a);trace.moves.push({action:cmd,next});
  if(tag==="compareTarget"&&a.index===q.options.length-1){
    assert.equal(next.pilot.comparePending.length,0);assert.ok(!next.flags.includes(key));assert.equal(next.transfers.length,0);
  }
  if(tag==="compareOwner"){
    assert.equal(next.pilot.comparePending.length,1);assert.equal(next.transfers.length,0);
    assert.ok(!m.state.events.some(e=>e.seq>g.sequence&&e.type==="reveal"),"first choice never reveals");
    const b=structuredClone(next);b.pilot.comparePending[0].first=planned.b+1;
    assert.equal(comparisonMatches(before,b,cmd),false);assert.throws(()=>certify(before,b,cmd));neg.push({name:"wrong-first-owner",at:i,b});
  }
  if(tag==="comparePeer"){
    assert.equal(next.pilot.compareResults.length,1);
    const r=next.pilot.compareResults[0],label=r.winner===0?"tie":r.winner===r.owner+1?"owner-win":"peer-win";assert.equal(label,desired);
    assert.deepEqual(r.cards,[planned.a,planned.b]);
    const events=m.state.events.filter(e=>e.seq>g.sequence),reveals=events.filter(e=>e.type==="reveal");
    assert.deepEqual(reveals.slice(0,2).map(e=>[e.actor,e.card]),[[r.owner,planned.a],[r.target,planned.b]]);
    if(r.winner!==0){
      assert.ok(events.some(e=>e.type==="damage"&&e.source===r.winner-1&&e.actor===r.loser-1&&e.amount===1),"ordinary observed winner damage");
      const b=structuredClone(next);
      b.people[r.loser-1].changes=[];
      assert.equal(comparisonMatches(before,b,cmd),false,"winner damage must settle or have intervention evidence");
      assert.throws(()=>certify(before,b,cmd));neg.push({name:"omit-winner-damage",at:i,b});
    }
    else assert.ok(!events.some(e=>e.type==="damage"),"tie no damage");
    const moves=next.transfers.slice(0,4);
    assert.deepEqual(moves.map(x=>[x.id,x.src,x.dst]),[[planned.a,3+4*r.owner,2],[planned.b,3+4*r.target,2],[planned.a,2,1],[planned.b,2,1]]);
    for(const [name,mutate] of [["winner",x=>x.pilot.compareResults[0].winner=r.winner===0?1:0],["rank",x=>x.pilot.compareResults[0].ranks[0]++],["missing-result",x=>x.pilot.compareResults=[]],[" wrong-move",x=>x.transfers[0].src=3+4*r.target]]){
      const b=structuredClone(next);mutate(b);assert.equal(comparisonMatches(before,b,cmd),false,name);assert.throws(()=>certify(before,b,cmd));neg.push({name:name.trim(),at:i,b});
    }
    compareAt=i;outcome=r;done=true;
  }
  publicCount+=m.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===version&&e.origin.skillId==="sk-3668").length;
 }
 if(!done||m.state.result===null)return null;
 const final=restore(mode,encode(m));assert.deepEqual(final.state,m.state);assert.ok(cancelled&&privateSteps===2&&restored===2&&publicCount===1);
 return {trace,neg,summary:{seed,desired,moves:trace.moves.length,result:m.state.result,compareAt,outcome,privateSteps,restores:restored+1,negative:neg.length,publicCount,save:sha(encode(m)),trace:sha(JSON.stringify(trace)+"\n")}};
}
const summaries=[];
for(const wanted of ["owner-win","peer-win","tie"]){
 const found=run(0,wanted);
 assert.ok(found,"no real complete game for "+wanted);
 lean(wanted,found.trace);for(const n of found.neg){const copy=structuredClone(found.trace);copy.moves[n.at].next=n.b;lean(wanted+"-"+n.name,copy,true);}
 console.log("REAL_HANNAN "+JSON.stringify(found.summary));summaries.push(found.summary);
}
console.log("HANNAN_TOTAL "+JSON.stringify({games:summaries.length,moves:summaries.reduce((n,s)=>n+s.moves,0),negatives:summaries.reduce((n,s)=>n+s.negative,0),privateSteps:summaries.reduce((n,s)=>n+s.privateSteps,0),restores:summaries.reduce((n,s)=>n+s.restores,0),lean:hostOnly?"not-run":"verified",scope:"exact experimental 扞难 scenarios; reactive 借兵 can coexist; no shared registration"}));
