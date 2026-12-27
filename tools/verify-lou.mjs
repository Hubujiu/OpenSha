import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {chooseBotAction,newMatch,perspective,submit,restore,encode,checkState} from "../engine/index.ts";
import {trySubmit} from "../engine/match.ts";
import {project,command,authorize,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
const version="msgs-14393-classic",mode=pilotIdentity(5,version),hash=x=>createHash("sha256").update(x).digest("hex");
let m=newMatch(mode,1),seen=new Set(),events=[];
const trace={initial:project(m.state),moves:[]};
function decide(g){
 const v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===version);
 if(g.draft&&i>=0)return v.actions[i];
 if(v.prompt?.kind==="pick"&&/^(灌沙|急御)/.test(v.prompt.title))return v.actions[0];
 return v.actions.find(a=>a.type==="activate"&&a.name.startsWith(version+"/"))??chooseBotAction(v);
}
while(m.state.prompt&&m.state.revision<5000){
 const before=m,seq=m.state.sequence,a=decide(m.state);
 if(m.state.prompt.kind==="pick"){
  const q=perspective(m.state,(m.state.prompt.actor+1)%5);
  assert.equal(q.prompt.options.length,0);assert.equal(q.actions.length,0);
 }
 m=submit(m,a);checkState(m.state);trace.moves.push({action:command(a),next:project(m.state)});
 for(const e of perspective(m.state,0).events.filter(e=>e.seq>seq&&e.type==="skill"&&e.origin?.versionKey===version)){
  assert.equal(e.origin.sourceId,"printed");assert.equal(m.state.players[e.actor].general?.versionKey,version);
  assert.ok(m.state.players[e.actor].general.skills.includes(version+"/"+e.origin.skillId));
  assert.equal(e.name,e.origin.skillId==="sk-14394"?"灌沙":"急御");
  const key=e.origin.skillId+"/"+e.origin.branchId;seen.add(key);events.push({key,actor:e.actor,seq:e.seq});
  const reject=trySubmit(before,{...a,at:a.at+1});assert.equal(reject.accepted,false);assert.equal(encode(reject.match),encode(before));
 }
}
assert.ok(m.state.result);assert.deepEqual([...seen].sort(),["sk-14394/replace","sk-14395/first","sk-14395/repeat"]);
assert.deepEqual(restore(mode,encode(m)).state,m.state);assert.equal(encode(restore(mode,encode(m))),encode(m));
const bad=structuredClone(trace),pick=bad.moves.find(x=>x.action.kind===0&&x.action.stamp>6)??bad.moves.find(x=>x.action.kind===0);
assert.ok(pick);pick.action.choice=9999;
const badIndex=bad.moves.indexOf(pick);assert.throws(()=>authorize(badIndex===0?bad.initial:bad.moves[badIndex-1].next,pick.action));
// The primary known seed closes directly into the next turn after Guansha.
 // Find the first genuine same-turn limit witness from a fixed, bounded set.
 // Failed legal execution is never skipped. Only the absence of this exact
 // branch is a reason to inspect another seed.
function bonusGame(){
 const tested=[];
 for(let seed=2;seed<=64;seed++){
   let m=newMatch(mode,seed),accepted=false,limit=0;
   const trace={initial:project(m.state),moves:[]};
   let taken=false;
   while(m.state.prompt&&m.state.revision<5000){
     const before=m,turn=m.state.turn.number,seq=m.state.sequence;
     const a=decide(m.state);m=submit(m,a);checkState(m.state);trace.moves.push({action:command(a),next:project(m.state)});
     const events=perspective(m.state,0).events.filter(e=>e.seq>seq&&e.type==="skill"&&e.origin?.versionKey===version);
     if(events.length){const reject=trySubmit(before,{...a,at:a.at+1});assert.equal(reject.accepted,false);assert.equal(encode(reject.match),encode(before));}
     if(a.type==="activate"&&a.name===version+"/sk-14394"){
       assert.equal(events.filter(e=>e.origin.skillId==="sk-14394"&&e.origin.branchId==="replace").length,1);
       taken=true;limit=m.state.turn.flags.filter(f=>f==="guansha/14393").length;
       accepted=turn===m.state.turn.number&&limit>0;
       if(!accepted)break;
     }
   }
   tested.push({seed,taken,accepted,moves:m.state.revision});
   if(accepted){
     assert.ok(m.state.result);assert.deepEqual(restore(mode,encode(m)).state,m.state);
     assert.equal(encode(restore(mode,encode(m))),encode(m));
     return {trace,seed,limit,tested,result:m.state.result,moves:m.state.revision,restoreSha256:hash(encode(m))};
   }
 }
 assert.fail("no real same-turn Guansha limit witness in bounded seeds: "+JSON.stringify(tested));
}
const bonus=bonusGame();
const hostOnly=process.argv.includes("--host-only"),mutants=[];
function mutant(name,predicate,change,source=trace){
 const i=source.moves.findIndex((m,i)=>predicate(i===0?source.initial:source.moves[i-1].next,m));
 assert.ok(i>=0,"required actual step: "+name);
 const b=structuredClone(source),step=b.moves[i],prior=i===0?b.initial:b.moves[i-1].next;
 change(step.next);assert.throws(()=>certify(prior,step.next,step.action),undefined,name);mutants.push({name,trace:b});
}
mutant("forged-limited-spend",(_s,m)=>m.action.kind===1&&m.action.name===version+"/sk-14394",t=>t.pilot.louSpent=false);
mutant("forged-bonus",(s,m)=>m.action.kind===1&&m.action.name===version+"/sk-14394"&&m.next.turn===s.turn,t=>t.flags.push("guansha/14393"),bonus.trace);
mutant("wrong-private-cost-menu",(_s,m)=>m.action.kind===1&&m.action.name===version+"/sk-14395",t=>t.pilot.louMenu[0]=999);
mutant("lost-gained-obligation",(s,m)=>s.pilot.louMenu?.length>0&&m.action.choice<s.pilot.louMenu.length&&m.next.pilot.louPending?.length>0,t=>t.pilot.louPending.pop());
mutant("third-repeat-forged",(s,m)=>s.pilot.louMenu?.length>0&&s.flags.includes(version+"/sk-14395/second")&&m.action.choice<s.pilot.louMenu.length,t=>t.pilot.louPending=[t.people[t.owner].hand[0]]);

mkdirSync(".nsh/verify",{recursive:true});
function run(t,name,reject){
 const path=".nsh/verify/lou-"+name+".trace.ndjson",bytes=JSON.stringify(t)+"\n";
 writeFileSync(path,bytes);
 const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
 if(r.error)throw r.error;assert.equal(r.status,reject?1:0,r.stderr);return hash(bytes);
}
const negative=hostOnly?null:run(bad,"forged-pick",true),accepted=hostOnly?null:run(trace,"identity",false);
const bonusHash=hostOnly?null:run(bonus.trace,"identity-limit",false);
const negatives=[{name:"forged-pick",sha256:negative},...mutants.map(m=>({name:m.name,sha256:hostOnly?null:run(m.trace,m.name,true)}))];
console.log(JSON.stringify({version,seed:1,moves:m.state.revision,result:m.state.result,branches:[...seen],events,traceSha256:accepted,negativeSha256:negative,negatives,bonusGame:{seed:bonus.seed,moves:bonus.moves,result:bonus.result,limit:bonus.limit,tested:bonus.tested,restoreSha256:bonus.restoreSha256,traceSha256:bonusHash},restoreSha256:hash(encode(m)),hostOnly,leanAccepted:!hostOnly,leanNegativeRejected:!hostOnly,qualification:hostOnly?"host only; no Lean or hero signoff":"Lean replay and host; no audio or formal hero signoff"}));
