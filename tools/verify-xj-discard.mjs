// Replay each rejected prefix, including its exact proposed transition.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {newMatch,submit,trySubmit,encode,restore,perspective,legalActions,checkState} from "../engine/index.ts";
import {authorize,certify,project,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {xjDecision} from "../tests/xj-decision.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";

const key="msgs-2584-classic",scenario=pilotIdentity(5,key),dir=".nsh/verify/xj-discard-fixed/";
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

const frozen=JSON.parse(readFileSync("docs/tasks/hero-bundles/I52-XuJing-boundary.json","utf8"));
// Prefix plus the actual proposed move captured before closePhase in 1d2091a.
const proposed={
  "28": "9b20e1b48a8edb7d04a82d6135cef5fcc88c015195969a9e4485a69a9c6dba50",
  "29": "78c16f90e2f1ea395c0e5d850596a2ec77f8326a64e39fc1d92f6cc2226bccb6",
  "30": "252f2db99f6bc65e9f176301536f6d993e0872656d569e9abaf90c55471449ff",
  "32": "57678cfaa8f6c61a2d04931fae8932ac38b1841d1a1b822a4d229d8f1404a430",
  "44": "1c3e1c7fc64baf08fc22a32b6fb4a041bd61259ea8dd4806a14d544f8f9917c0",
  "49": "5415b466dcd329c753df7b325012d8418ea6d486682f99eb3f8646243c52dcf1"
};
function run({seed,steps:r,failure:f,sha:prefix},aid=false){
  const label=String(seed)+(aid?"-aid":""),owner=f.owner,i=f.actor;
  const steps=aid?109:({28:515,29:270,30:240,32:102,44:177,49:125})[seed],winner=aid?"反贼":"主忠";
  let m=newMatch(scenario,seed);
  const trace={initial:project(m.state),moves:[]},restored=[],events=[],rejected=[];
  const stream=pilotSpeech();
  stream.reset(scenario.id,0);
  while(!m.state.result){
    const s=m.state,n=s.revision+1,q=s.prompt,viewSeat=(q.actor+1)%5;
    const a=aid&&n===86?legalActions(s).find(x=>x.type==="respond"):xjDecision(s);
    assert.ok(n<=steps);
    if(!s.draft)assert.equal(s.players[owner].general.versionKey,key);
    if(n===r+1){
      assert.equal(sha(JSON.stringify(trace)+"\n"),prefix);
      assert.equal(sha(encode(m)),f.save);
      assert.deepEqual([a.type,a.actor,a.card,q.count,s.players[i].hp,s.xj.marks[i]],
        ["discard",i,f.card,f.count,f.hp,[f.card]]);
    }
    if(n>r && n<=r+3){
      assert.ok(legalActions(s).some(x=>JSON.stringify(x)===JSON.stringify(a)));
      const before=encode(m);
      for(const wrong of [{...a,actor:(a.actor+1)%5},{...a,at:a.at-1}]){
        const refusal=trySubmit(m,wrong);
        assert.ok(!refusal.accepted && refusal.match===m && encode(m)===before);
      }

      const spectator=perspective(s,viewSeat);
      assert.deepEqual(spectator.actions,[]);
      assert.ok(!("xj" in spectator) && !("hand" in spectator.players[q.actor]));
      m=restore(scenario,before);
      assert.deepEqual(m.state,s);
      assert.equal(encode(m),before);
      const resume=pilotSpeech();resume.reset(scenario.id,s.sequence);
      assert.deepEqual(resume.observe(perspective(m.state,viewSeat),0),[]);
      assert.equal(resume.take(),undefined);
      restored.push(n-1);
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

    if(n===r+1){
      assert.equal(sha(JSON.stringify(trace)+"\n"),proposed[seed]);
      assert.deepEqual(t.xj.marks[i],[]);
      assert.deepEqual(t.transfers[0],{id:f.card,src:3+4*i,dst:1,bottom:false});
      assert.deepEqual(skills.map(e=>e.origin.branchId),["loss"]);
      assert.equal(t.players[i].hp,f.hp-1);
      if(seed===28)assert.equal(t.players[i].life,"dead");
      else if(seed===32){
        assert.equal(t.prompt.kind,"rescue");
        assert.equal(t.transfers.length,1);
      }else{
        assert.equal(t.prompt.count,f.count+Number(i===owner));
        assert.equal(t.transfers[1].dst,3+4*owner);
      }
    }
    if(seed===32 && n===86){
      assert.equal(a.type,aid?"respond":"pass");
      if(aid)assert.deepEqual(command(a).costs,[71]);
      assert.equal(t.players[i].life,aid?"alive":"dead");
      assert.deepEqual(t.transfers.at(-1),{id:43,src:0,dst:7,bottom:false});
    }
  }
  assert.equal(m.state.revision,steps);
  assert.equal(m.state.result,winner);
  const save=encode(m);
  assert.deepEqual(restore(scenario,save).state,m.state);
  const traceSha256=proof(label,trace);
  function reject(n,reason,change){
    const moves=trace.moves.slice(0,n),e=moves[n-1]=structuredClone(moves[n-1]);
    change(e);
    const prev=moves[n-2].next;
    assert.throws(()=>{authorize(prev,e.action);certify(prev,e.next,e.action)},/Identity kernel rejected/);
    proof(label+"-"+reason,{initial:trace.initial,moves},n);
    rejected.push(reason);
  }

  reject(r+1,"omit-loss",e=>e.next.people[i].changes.shift());
  reject(r+1,"retain-mark",e=>e.next.xj.marks[i].push(f.card));
  if(seed===28)reject(r+1,"omit-death",e=>e.next.people[i].changes.pop());
  else if(seed===32){
    reject(85,"wrong-patient",e=>e.next.patient=1);
    reject(86,"omit-draw",e=>{
      const t=e.next,m=t.transfers.pop();
      assert.equal(t.people[owner].hand.pop(),m.id);
      t.draw.push(m.id);
    });
    if(!aid)reject(86,"repeat-rescue",e=>{
      const t=e.next=structuredClone(trace.moves[84].next);
      t.revision++;
      t.transfers=[];
      t.people.forEach(p=>p.changes=[]);
    });
  }else{
    reject(r+1,"short-count",e=>e.next.count--);
    reject(r+1,"early-close",e=>Object.assign(e.next,{phase:5,prompt:2,count:0}));
    if(seed===29)reject(r+2,"repeat-count",e=>e.next.count++);
  }
  return {label,owner,steps,winner,revision:r,prefix,proposal:proposed[seed],restored,
    missing:events.length,rejected,traceSha256,saveSha256:sha(save)};
}
const rows=frozen.rejectedOnly;
assert.deepEqual(rows.map(x=>x.seed),[28,29,30,32,44,49]);
const games=[...rows.map(x=>run(x)),run(rows[3],true)];
const report={versionKey:key,base:"1d2091aa6613452bef2146b9fc6d7f0d92054416",games,
  ruling:"hold",playback:"unverified",accepted:false};
writeFileSync(dir+"report.json",JSON.stringify(report,null,2)+"\n");
console.log("Xu Jing discard",games.map(g=>[g.label,g.steps,g.missing,g.rejected.length]));
