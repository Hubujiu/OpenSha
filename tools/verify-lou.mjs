import {stockMatches} from "../engine/atomic/stock-check.ts";
import {checkStockChoices} from "./choice-controls.mjs";
import {catalog} from "../engine/generated.ts";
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
       taken=true;limit=m.state.turn.flags.filter(f=>f==="pileLimit/2500001").length;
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
function declineOnce(){
  let m=newMatch(mode,1),declined=false;
  const trace={initial:project(m.state),moves:[]};
  while(m.state.prompt&&trace.moves.length<5000){
    const s=project(m.state),g=m.state;
    const decline=!declined&&s.pilot.stockWindow.program!==0;
    const a=decline?perspective(g,g.prompt.actor).actions.at(-1):decide(g);
    if(decline)assert.deepEqual(restore(mode,encode(m)).state,g);
    m=submit(m,a);
    const t=project(m.state);
    if(decline){
      assert.equal(t.pilot.stockWindow.note,null);
      assert.equal(t.pilot.stockWindow.rng,s.pilot.stockWindow.rng);
      assert.deepEqual(t.transfers,[]);
      assert.deepEqual(t.draw,s.draw);
      assert.deepEqual(t.people[s.owner].hand,s.people[s.owner].hand);
      assert.deepEqual(restore(mode,encode(m)).state,m.state);
      declined=true;
    }
    trace.moves.push({action:command(a),next:t});
  }
  assert(declined&&m.state.result);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  return trace;
}
const refusal=declineOnce();
const hostOnly=process.argv.includes("--host-only"),mutants=[];
function mutant(name,predicate,change,source=trace){
 const i=source.moves.findIndex((m,i)=>predicate(i===0?source.initial:source.moves[i-1].next,m));
 assert.ok(i>=0,"required actual step: "+name);
 const b=structuredClone(source),step=b.moves[i],prior=i===0?b.initial:b.moves[i-1].next;
 change(step.next,prior);
 assert.equal(stockMatches(prior,step.next,step.action),false,name);
 assert.throws(()=>certify(prior,step.next,step.action),undefined,name);
 mutants.push({name,trace:b,index:i});
}
mutant("forged-limited-spend",(_s,m)=>m.action.kind===1&&m.action.name===version+"/sk-14394",t=>t.pilot.stockWindow.spent=[]);
mutant("forged-bonus",(s,m)=>m.action.kind===1&&m.action.name===version+"/sk-14394"&&m.next.turn===s.turn,t=>t.flags.push("pileLimit/2500001"),bonus.trace);
mutant("wrong-private-cost-menu",(_s,m)=>m.action.kind===1&&m.action.name===version+"/sk-14395",t=>t.pilot.stockWindow.menu[0]=999);
mutant("lost-gained-obligation",(s,m)=>s.pilot.stockWindow.menu?.length>0&&m.action.choice<s.pilot.stockWindow.menu.length&&m.next.pilot.stockWindow.pending?.length>0,t=>t.pilot.stockWindow.pending.pop());
mutant("third-repeat-forged",(s,m)=>s.pilot.stockWindow.menu?.length>0&&s.flags.includes(version+"/sk-14395/second")&&m.action.choice<s.pilot.stockWindow.menu.length,t=>t.pilot.stockWindow.pending=[t.people[t.owner].hand[0]]);

const paid=(_,x)=>x.next.pilot.stockWindow.note?.program===2500002;
const closed=(_,x)=>x.next.pilot.stockWindow.note?.program===2500001;
const note=t=>t.pilot.stockWindow.note;
for(const [label,edit] of [
  ["owner",x=>x.owner=(x.owner+1)%5],["program",x=>x.program++],["turn",x=>x.turn++],
  ["seq",x=>x.seq=0],["rng-before",x=>x.before=(x.before+1)>>>0],
  ["rng-after",x=>x.after=(x.after+1)>>>0],["stop",x=>x.stop--],
  ["price",x=>x.paid.pop()],["extra",x=>x.got.push(x.got[0])],
  ["gain",x=>x.got.pop()],
]){
  for(const [kind,at] of [["exchange",closed],["gather",paid]]){
    mutant(kind+"-"+label,at,t=>edit(note(t)));
  }
}
mutant("wrong-clock",paid,t=>note(t).seq++);
mutant("unrecorded-roll",(_,x)=>!!note(x.next)&&x.next.transfers.length===note(x.next).stop,
  t=>t.pilot.stockWindow.rng=(t.pilot.stockWindow.rng+1)>>>0);
mutant("removed-payment",paid,t=>t.pilot.stockWindow.note=null);
mutant("reordered-results",(_,x)=>note(x.next)?.got.length>=2,t=>note(t).got.reverse());
mutant("wrong-restoration",(_,x)=>x.next.transfers.some(m=>m.src===2&&m.dst===0)&&!!note(x.next),t=>{
  const r=t.transfers.find(m=>m.src===2&&m.dst===0);
  r.bottom=true;
});
mutant("forged-shared-group",(s,x)=>{
  const n=note(x.next);
  return n&&n.got.length&&s.draw.some(id=>!n.got.includes(id)&&catalog[id][1]===catalog[n.got[0]][1]);
},(t,s)=>{
  const n=note(t);
  n.got[0]=s.draw.find(id=>!n.got.includes(id)&&catalog[id][1]===catalog[n.got[0]][1]);
});
mutant("forged-reply",(_,x)=>x.next.pilot.stockWindow.menu.length>0,t=>t.pilot.stockWindow.response=true);
mutant("forged-gather-identity",(_,x)=>x.next.pilot.stockWindow.menu.length>0,t=>t.pilot.stockWindow.program=2500001);
mutant("premature-repeat",(s,x)=>paid(s,x)&&x.next.pilot.stockWindow.pending.length>0,t=>{
  t.flags=t.flags.filter(f=>f!==version+"/sk-14395");
  t.flags.push(version+"/sk-14395/second");
  t.pilot.stockWindow.pending=[];
});
mutant("lost-reopen",(s,x)=>s.pilot.stockWindow.pending.length>0&&!x.next.pilot.stockWindow.pending.length&&
  s.turn===x.next.turn&&x.next.flags.includes(version+"/sk-14395/second"),t=>{
    t.flags=t.flags.filter(f=>f!==version+"/sk-14395/second");
});
mutant("paid-after-refusal",(s,x)=>s.pilot.stockWindow.menu.length&&x.action.choice===s.pilot.stockWindow.menu.length,
  t=>t.pilot.stockWindow.rng=(t.pilot.stockWindow.rng+1)>>>0,refusal);
mkdirSync(".nsh/verify",{recursive:true});
function run(t,name,reject,index){
 const path=".nsh/verify/lou-"+name+".trace.ndjson",bytes=JSON.stringify(t)+"\n";
 writeFileSync(path,bytes);
 const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
 if(r.error)throw r.error;assert.equal(r.status,reject?1:0,r.stderr);
 if(index!==undefined)assert.match(r.stderr+r.stdout,new RegExp("rejected after revision "+index+","),name);
 return hash(bytes);
}
if(!hostOnly){
  run(refusal,"decline",false);
  checkStockChoices([trace,bonus.trace,refusal],".nsh/verify");
}
console.log("Pile search evidence",trace.moves.length+bonus.trace.moves.length+refusal.moves.length,mutants.length);
const negative=hostOnly?null:run(bad,"forged-pick",true),accepted=hostOnly?null:run(trace,"identity",false);
const bonusHash=hostOnly?null:run(bonus.trace,"identity-limit",false);
const negatives=[{name:"forged-pick",sha256:negative},...mutants.map(m=>({name:m.name,sha256:hostOnly?null:run(m.trace,m.name,true,m.index)}))];
console.log(JSON.stringify({version,seed:1,moves:m.state.revision,result:m.state.result,branches:[...seen],events,traceSha256:accepted,negativeSha256:negative,negatives,bonusGame:{seed:bonus.seed,moves:bonus.moves,result:bonus.result,limit:bonus.limit,tested:bonus.tested,restoreSha256:bonus.restoreSha256,traceSha256:bonusHash},restoreSha256:hash(encode(m)),hostOnly,leanAccepted:!hostOnly,leanNegativeRejected:!hostOnly,qualification:hostOnly?"host only; no Lean or hero signoff":"Lean replay and host; no audio or formal hero signoff"}));
