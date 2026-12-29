import {completeEvidence,requiredEvidence} from "../engine/replay-schema.ts";
import {checkJudgmentChoices} from "./choice-controls.mjs";
// Isolated source experiment, NOT a formal roster or Lean acceptance receipt.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {judgmentMatches} from "../engine/atomic/judgment-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
const version="msgs-3338-classic",mode=pilotIdentity(5,version);
const dir=".nsh/verify/chen-experiment";mkdirSync(dir,{recursive:true});
const sha=x=>createHash("sha256").update(x).digest("hex");
const hostOnly=process.argv.includes("--host-only"),runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const runs=[],verified=new Set(),negatives=[],reached=new Set(), categories={},swapEvidence=[],rewardEvidence=[],wire={};
function certifyLean(name,trace,reject=false){
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(trace)+"\n");
 if(hostOnly)return;
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
 if(r.error)throw r.error;assert.equal(r.status,reject?1:0,r.stderr);console.log((r.stderr+r.stdout).trim());
}
function witness(name,trace,bad,index){
 categories[name]=(categories[name]??0)+1;
 if(verified.has(name))return;verified.add(name);
 negatives.push({name,trace,index,bad});
}
const totals={steps:0,games:0,restores:0,hostRejected:0,recasts:0};
for(const {seed,ordinary,decline} of [{seed:1},{seed:2},{seed:6},{seed:1,ordinary:true},{seed:1,decline:true}]){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]};
  let entries=0,otherRejects=0,tagCounts={};
  while(m.state.prompt&&trace.moves.length<5000){
    const old=m.state,q=old.prompt,v=perspective(old,q.actor),before=project(old);
    if(before.pilot.judgment.pending.length&&before.pilot.tag==="judgmentRetrial")wire.retrial??=before;
    if(before.pilot.tag==="judgmentPay")wire.pay??=before;
    if(before.pilot.tag==="judgmentTarget")wire.target??=before;
    let a;
    const selected=v.candidates.findIndex(h=>h.versionKey===version);
    if(old.draft&&selected>=0)a=v.actions[selected];
    else if(decline&&before.pilot.tag==="judgmentStatus")a=v.actions[1];
    else if(ordinary)a=chooseBotAction(v);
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
    if(!next.pilot.judgment.journal.length&&!next.pilot.judgment.pending.length&&!next.pilot.judgment.rewards.length)wire.ordinary??=next;
    trace.moves.push({action:cmd,next});
    const mark=version+"/sk-3339/锦囊";
    if(ordinary&&a.type==="recast"&&old.players[a.actor].general?.versionKey===version&&!before.flags.includes(mark)){
      assert.ok(!next.flags.includes(mark));
      const bad=structuredClone(next);bad.flags.push(mark);
      assert.equal(judgmentMatches(before,bad,cmd),false);
      assert.throws(()=>certify(before,bad,cmd));totals.hostRejected++;otherRejects++;totals.recasts++;
      witness("recast-is-not-discard",trace,bad,trace.moves.length-1);
    }
    const events=perspective(m.state,0).events.filter(e=>e.seq>old.sequence);
    for(const e of events)if(e.type==="skill"&&e.origin?.versionKey===version){
      reached.add(e.origin.skillId+"/"+e.origin.branchId);tagCounts[e.origin.branchId]=(tagCounts[e.origin.branchId]??0)+1;
    }
    function rejectWindow(name,mutate){
      const bad=structuredClone(next);
      mutate(bad.pilot.judgment,bad);
      assert.equal(judgmentMatches(before,bad,cmd),false,name);
      assert.throws(()=>certify(before,bad,cmd));totals.hostRejected++;otherRejects++;
      witness(name,trace,bad,trace.moves.length-1);
    }
    const ledger=next.pilot.judgment;
    if(ledger.program)rejectWindow("foreign-"+next.pilot.tag,r=>{r.program++;});
    if(ledger.journal.length)rejectWindow("foreign-ledger",r=>{r.journal[0].program++;});
    if(ledger.issued.length){
      rejectWindow("status-missing",r=>{r.issued=[];r.waiting=[];r.current=0;});
      rejectWindow("status-edit",r=>{r.issued[0].edit++;});
      rejectWindow("status-owner",r=>{r.issued[0].owner++;});
      rejectWindow("status-direction",r=>{r.issued[0].active=!r.issued[0].active;});
      rejectWindow("status-clock",r=>{r.clock=r.issued[0].seq-1;});
      rejectWindow("status-repeat",r=>{r.issued.push(r.issued[0]);r.waiting.push(r.issued[0]);});
    }
    if(ledger.current){
      rejectWindow("status-foreign",r=>{r.current++;});
      rejectWindow("status-orphan",r=>{r.waiting=[];});
    }
    if(ledger.answered.length){
      rejectWindow("status-removal",r=>{r.answered=[];});
      rejectWindow("status-reanswer",r=>{r.answered.push(r.answered[0]);});
      rejectWindow("status-detached",r=>{r.answered[0].seq++;});
      if(ledger.answered[0].result==="decline"){
        assert.equal(ledger.answered[0].stop,0);
        rejectWindow("status-forced",r=>{r.answered[0].result="accept";});
      }
      if(ledger.answered[0].result==="accept"){
        rejectWindow("status-declined",r=>{r.answered[0].result="decline";r.answered[0].stop=0;});
        if(ledger.answered[0].stop)rejectWindow("status-short",r=>{r.answered[0].stop--;});
      }
    }
    for(const j of next.pilot.judgment.journal){
      entries++;reached.add("journal/"+j.kind);
      assert.ok(j.end>=j.start);
      wire['kind'+j.kind]??=next;
      if(j.kind===1)swapEvidence.push({seed,revision:next.revision,owner:j.owner,target:j.target,paid:j.paid,old:j.old,card:j.card,actor:j.actor,slice:next.transfers.slice(j.start,j.end)});
      if(j.kind===3)rewardEvidence.push({seed,owner:j.owner,target:j.target,card:j.card,draw:j.draw,slice:next.transfers.slice(j.start,j.end)});
      const bad=structuredClone(next);const b=bad.pilot.judgment.journal.find(x=>x.kind===j.kind);
      b.card=b.card===162?1:b.card+1;
      assert.equal(judgmentMatches(before,bad,cmd),false);
      assert.throws(()=>certify(before,bad,cmd));totals.hostRejected++;otherRejects++;witness('card-'+j.kind,trace,bad,trace.moves.length-1);
      function rejectLedger(name,mutate){
        const altered=structuredClone(next);mutate(altered);
        assert.equal(judgmentMatches(before,altered,cmd),false);
        assert.throws(()=>certify(before,altered,cmd));totals.hostRejected++;otherRejects++;
        witness(name,trace,altered,trace.moves.length-1);
      }
      if(j.kind===0&&next.pilot.judgment.pending.length&&next.pilot.judgment.journal.length===1){
        rejectLedger("omit-original-pending-zero",f=>{f.pilot.judgment.journal=[];f.pilot.judgment.pending[0].card=0;});
      }
      if(j.kind===1){
        rejectLedger("swap-wrong-owner",f=>{f.pilot.judgment.journal.find(x=>x.kind===1).actor=(j.actor+1)%f.people.length;});
        rejectLedger("swap-wrong-old-route",f=>{const m=f.transfers[j.start];m.dst=m.dst===1?3+4*j.actor:1;});
        rejectLedger("swap-omitted",f=>{f.pilot.judgment.journal=f.pilot.judgment.journal.filter(x=>x.kind!==1);});
      }
      if(j.kind===2)rejectLedger("final-owner",f=>{f.pilot.judgment.journal.find(x=>x.kind===2).owner=(j.owner+1)%f.people.length;});
      if(j.kind===3)rejectLedger("reward-amount",f=>{f.pilot.judgment.journal.find(x=>x.kind===3).draw=j.draw+1;});
      if(j.kind===2&&j.draw===0){
        const p=next.people[j.owner],edit=p.edits.find(e=>e.kind===8);
        if(edit){
          reached.add("red-status8");
          for(const code of [0,1,2,3,4,5,6,7,9,10]){
            const wrong=structuredClone(next);wrong.people[j.owner].edits.find(e=>e.kind===8).kind=code;
            assert.throws(()=>certify(before,wrong,cmd));totals.hostRejected++;otherRejects++;witness('status-'+code,trace,wrong,trace.moves.length-1);
          }
        }
      }
    }
  }
  assert.ok(m.state.result!==null);assert.deepEqual(restore(mode,encode(m)).state,m.state);
  totals.games++;totals.steps+=trace.moves.length;
  const row={seed,ordinary:!!ordinary,steps:trace.moves.length,entries,hostRejected:otherRejects,tags:tagCounts,raw:sha(JSON.stringify(trace)+"\n"),save:sha(encode(m))};
  console.log((decline?"JUDGMENT_DECLINE_GAME ":ordinary?"CHEN_ORDINARY_GAME ":"CHEN_REAL_GAME ")+JSON.stringify(row));
  runs.push(trace);
  assert.ok(entries>0);certifyLean((decline?"decline-seed":ordinary?"ordinary-seed":"seed")+seed,trace);
  for(const n of negatives.filter(n=>n.trace===trace)){
    const modified=structuredClone(trace);modified.moves[n.index].next=n.bad;
    certifyLean("negative-"+n.name,modified,true);
  }

}
assert.ok(totals.recasts>0);
for(const k of ["sk-3339/judge","sk-3339/black","sk-3339/red","sk-3340/flip","sk-3340/link","journal/0","journal/1","journal/2","journal/3","red-status8"])assert.ok(reached.has(k),k);
const frameNames=["ordinary","pay","target","retrial","kind0","kind1","kind2","kind3"];
const keys=["judgment","suitWindow","delayWindow","stockWindow"];
const refundFields=["program","owner","anchor","used","initial","card","eligible"];
const counterFields=["clock","rng","menu","pending","steps"];
const stockFields=["program","menu","spent","pending","response","rng","clock","note"];
const delayFields=["program","card","current","clock","menu","issued","waiting","expired","aims","pending","result","declared","skipped"];
const elements=["program","cards","targets","paid","retrials","pending","rewards","journal","issued","waiting","answered","current","clock"];
const missing=[];
for(const name of frameNames){
 assert.ok(wire[name],name);
 assert(completeEvidence(wire[name]));
 for(const key of ["evidenceVersion",...requiredEvidence]){
   const frame=structuredClone(wire[name]);
   const parent=key==="evidenceVersion"?frame:frame.pilot;
   assert(Object.hasOwn(parent,key));delete parent[key];
   assert(!completeEvidence(frame));
   missing.push({label:name+"/"+key,frame});
 }
 for(const k of refundFields){
   const frame=structuredClone(wire[name]),s=frame.refund;
   assert(Object.hasOwn(s,k));delete s[k];
   missing.push({label:name+"/refund/"+k,frame});
 }
 const refund=structuredClone(wire[name]);assert(Object.hasOwn(refund,"refund"));delete refund.refund;
 missing.push({label:name+"/refund",frame:refund});
 for(const k of counterFields){
   const frame=structuredClone(wire[name]),s=frame.counterWindow;
   assert(Object.hasOwn(s,k));delete s[k];
   missing.push({label:name+"/counterWindow/"+k,frame});
 }
 const outer=structuredClone(wire[name]);assert(Object.hasOwn(outer,"counterWindow"));delete outer.counterWindow;
 missing.push({label:name+"/counterWindow",frame:outer});
 for(const k of stockFields){
   const frame=structuredClone(wire[name]),s=frame.pilot.stockWindow;
   assert(Object.hasOwn(s,k));delete s[k];
   missing.push({label:name+"/stockWindow/"+k,frame});
 }
 for(const k of delayFields){
   const frame=structuredClone(wire[name]),s=frame.pilot.delayWindow;
   assert(Object.hasOwn(s,k));delete s[k];
   missing.push({label:name+"/delayWindow/"+k,frame});
 }
 for(const k of elements){
   const frame=structuredClone(wire[name]),s=frame.pilot.judgment;
   assert(Object.hasOwn(s,k));delete s[k];
   missing.push({label:name+"/judgment/"+k,frame});
 }
 for(const k of ["program","scraps","menu","note"]){
   const frame=structuredClone(wire[name]),s=frame.pilot.suitWindow;
   assert(Object.hasOwn(s,k));delete s[k];
   missing.push({label:name+"/suitWindow/"+k,frame});
 }
 for(const key of keys){const frame=structuredClone(wire[name]);assert.ok(Object.hasOwn(frame.pilot,key));delete frame.pilot[key];missing.push({label:name+"/"+key,frame});}
}
for(const k of ["omit-original-pending-zero","swap-wrong-owner","swap-wrong-old-route","swap-omitted","final-owner","reward-amount"])assert.ok(verified.has(k),k);
const complete=frameNames.map(name=>wire[name]);
assert.equal(missing.length,complete.length*(keys.length+4+elements.length+delayFields.length+stockFields.length+counterFields.length+1+refundFields.length+1+1+requiredEvidence.length));
writeFileSync(dir+"/wire.json",JSON.stringify({...wire,complete,missing}));
for(const k of ["foreign-judgmentPay","foreign-judgmentTarget","foreign-judgmentRetrial","foreign-judgmentStatus",
  "foreign-ledger","status-edit","status-missing","status-owner","status-direction","status-clock","status-repeat",
  "status-foreign","status-orphan","status-removal","status-reanswer","status-detached","status-declined","status-short","status-forced"])
  assert(verified.has(k),k);
if(!hostOnly){
 checkJudgmentChoices(runs,dir,["judgmentPay","judgmentTarget","judgmentRetrial","judgmentStatus"]);
 const out=spawnSync(runner,["frame-fields",dir+"/wire.json"],{encoding:"utf8"});
 if(out.error)throw out.error;
 assert.equal(out.status,0,out.stderr);
 assert.equal(out.stdout.trim(),"checked "+complete.length+" frames and rejected "+missing.length+" missing fields");
 console.log(out.stdout.trim());
}
console.log("CHEN_EXACT "+JSON.stringify({...totals,reached:[...reached],categories,lean:hostOnly?"not-run":"verified",swapEvidence,rewardEvidence}));
