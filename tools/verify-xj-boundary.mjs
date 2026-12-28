// Two additional legal five-seat matches. These are observations of the pilot
// policy, not an official ruling about first use or transfer of a card mark.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync,execFileSync} from "node:child_process";
import {newMatch,submit,trySubmit,encode,restore,perspective,legalActions,checkState} from "../engine/index.ts";
import {authorize,certify,project,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {xjDecision} from "../tests/xj-decision.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";

const key="msgs-2584-classic",scenario=pilotIdentity(5,key),dir=".nsh/verify/xj-boundary/";
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const sha=s=>createHash("sha256").update(s).digest("hex");
mkdirSync(dir,{recursive:true});
function proof(label,trace,badAt){
  const file=dir+label+".ndjson",raw=JSON.stringify(trace)+"\n";
  writeFileSync(file,raw);
  const r=spawnSync(runner,[badAt?"prefix":"verify",file],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,badAt?1:0,r.stderr);
  if(badAt)assert.ok(r.stderr.includes("rejected after revision "+(badAt-1)+","),r.stderr);
  else assert.match(r.stdout,/Lean accepted 1 complete match/);
  return sha(raw);
}
function run(seed,owner,reveal,transfer,steps,winner){
  let m=newMatch(scenario,seed);
  const trace={initial:project(m.state),moves:[]},restored=[],events=[],rejected=[];
  const stream=pilotSpeech();
  stream.reset(scenario.id,0);
  while(!m.state.result){
    const s=m.state,n=s.revision+1,a=xjDecision(s),q=s.prompt,viewSeat=(owner+2)%5;
    assert.ok(n<=steps);
    if(!s.draft)assert.equal(s.players[owner].general.versionKey,key);
    if(s.xj?.bm || s.xj?.ejian || [transfer,transfer+1].includes(n)){
      const before=encode(m);
      for(const wrong of [{...a,actor:(a.actor+1)%5},{...a,at:a.at-1}]){
        const refusal=trySubmit(m,wrong);
        assert.ok(!refusal.accepted && refusal.match===m && encode(m)===before);
      }
      if(s.xj?.bm || s.xj?.ejian){
        const spectator=perspective(s,viewSeat);
        assert.deepEqual(spectator.prompt.options,[]);
        assert.deepEqual(spectator.actions,[]);
        assert.ok(!("xj" in spectator) && !("hand" in spectator.players[owner]));
      }
      m=restore(scenario,before);
      assert.deepEqual(m.state,s);
      assert.equal(encode(m),before);
      const resume=pilotSpeech();resume.reset(scenario.id,s.sequence);
      assert.deepEqual(resume.observe(perspective(m.state,viewSeat),0),[]);
      assert.equal(resume.take(),undefined);
      restored.push(n-1);
    }
    if(n===reveal || n===reveal+1){
      const cancelled=submit(m,legalActions(s).at(-1)).state;
      const branch=n===reveal?"reveal":"use";
      assert.equal(s.xj.bm.stage,branch);
      assert.ok(!cancelled.events.some(e=>e.seq>s.sequence&&e.origin?.branchId===branch));
      if(n===reveal)assert.equal(cancelled.xj.previous,undefined);
    }
    m=submit(m,a);
    const t=m.state,view=perspective(t,viewSeat),delta=view.events.filter(e=>e.seq>s.sequence);
    checkState(t);
    trace.moves.push({action:command(a),next:project(t)});
    const observed=stream.observe(view,s.sequence).filter(e=>e.address.kind==="skill");
    const skills=delta.filter(e=>e.type==="skill"&&e.origin);
    assert.equal(observed.length,skills.length);
    for(const [i,e] of skills.entries()){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,key);
      assert.deepEqual(observed[i].address,{kind:"skill",...e.origin});
      assert.equal(observed[i].available,false);
      events.push({n,seq:e.seq,...e.origin});
    }
    assert.deepEqual(stream.observe(view,s.sequence),[]);
    assert.equal(stream.take(),undefined);
    if(n===reveal){
      assert.equal(s.xj.previous,undefined);
      assert.deepEqual(t.xj.previous,s.players[owner].hand);
      assert.deepEqual(delta.filter(e=>e.type==="reveal").map(e=>e.card),t.xj.previous);
      assert.equal(t.xj.bm.count,0);
      assert.equal(t.xj.bm.stage,"use");
      assert.deepEqual(t.transfers,[]);
      assert.deepEqual(skills.map(e=>e.origin.branchId),["reveal"]);
    }
    if(n===reveal+1){
      const card=q.options[a.index].card;
      assert.ok(s.players[owner].hand.includes(card));
      assert.deepEqual(t.transfers[0],{id:card,src:3+4*owner,dst:2,bottom:false});
      assert.equal(skills[0].origin.branchId,"use");
    }
    if(n===transfer){
      const [from,to,id]=seed===35?[0,1,122]:[1,0,140];
      assert.deepEqual(t.transfers,[{id,src:3+4*from,dst:3+4*to,bottom:false}]);
      assert.ok(s.xj.marks[from].includes(id)&&t.players[to].hand.includes(id));
      assert.deepEqual(t.xj.marks[to],[]);
      assert.deepEqual(t.xj.marks[from],seed===35?[123]:[]);
      assert.equal(delta.find(e=>e.type==="take").card,null);
      assert.equal(skills.filter(e=>e.origin.branchId==="loss").length,seed===35?0:1);
      assert.equal(t.players[from].hp,s.players[from].hp-(seed===35?0:1));
      if(seed===52){
        assert.equal(t.prompt.kind,"rescue");
        assert.ok(!delta.some(e=>e.type==="draw" && e.actor===owner));
      }
    }
    if(seed===35&&n===29){
      assert.equal(t.transfers[0].id,122);
      assert.ok(!skills.some(e=>e.origin.branchId==="loss"));
    }
    if(seed===52&&n===77){
      const heal=delta.findIndex(e=>e.type==="heal"&&e.actor===1);
      assert.ok(heal>=0 && delta.findIndex(e=>e.type==="draw"&&e.actor===owner)>heal);
      assert.equal(t.players[1].life,"alive");
    }
  }
  assert.equal(m.state.revision,steps);
  assert.equal(m.state.result,winner);
  const save=encode(m);
  assert.deepEqual(restore(scenario,save).state,m.state);
  const traceSha256=proof(String(seed),trace);
  function reject(n,label,change){
    const moves=trace.moves.slice(0,n),e=moves[n-1]=structuredClone(moves[n-1]);
    change(e);
    const prev=moves[n-2].next;
    assert.throws(()=>{authorize(prev,e.action);certify(prev,e.next,e.action)},/Identity kernel rejected/);
    proof(seed+"-"+label,{initial:trace.initial,moves},n);
    rejected.push(label);
  }
  reject(reveal+1,"unpaid",e=>e.next.transfers.shift());
  reject(transfer,"inherit",e=>e.next.xj.marks[seed===35?1:0].push(seed===35?122:140));
  if(seed===35){
    reject(transfer,"clear-survivor",e=>e.next.xj.marks[0]=[]);
    reject(reveal+1,"other-legal-card",e=>e.action.choice=1);
  }else reject(transfer,"omit-loss",e=>e.next.people[1].changes=[]);
  return {seed,owner,steps,winner,reveal,transfer,restored,events,rejected,traceSha256,saveSha256:sha(save)};
}
const games=[run(35,1,39,27,109,"主忠"),run(52,4,50,76,170,"反贼")];
const report={versionKey:key,commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  games,missing:games.reduce((sum,g)=>sum+g.events.length,0),ruling:"hold",playback:"unverified",accepted:false};
writeFileSync(dir+"report.json",JSON.stringify(report,null,2)+"\n");
console.log("Xu Jing boundary",games.map(g=>[g.seed,g.steps,g.restored.length,g.events.length,g.rejected.length]));
