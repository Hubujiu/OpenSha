import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {hero} from "../engine/abilities/xj.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../engine/match.ts";
import {perspective,checkState} from "../engine/index.ts";
import {project,command,authorize,certify} from "../engine/kernel.ts";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {xjDecision} from "../tests/xj-decision.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const seats=5,root=".nsh/verify/xj/",traces=new Map();
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
mkdirSync(root,{recursive:true});
const scenario=pilotIdentity(5,hero.versionKey);
for(const seed of [1,2,18]){
  const label=String(seed),restores=[];
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[],branches=new Set();
  const track=trackPilot(trace,scenario,seed);
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    assert.ok(s.revision<900);
    const index=view.candidates.findIndex(h=>h.versionKey===hero.versionKey);
    if(index>=0)owner=q.actor;
    const offer=q.kind==="pick" && /^(博名|恶荐) · /.test(q.title);
    const action=xjDecision(s);
    const before=JSON.stringify(s);
    for(const bad of [{...action,at:-1},{...action,actor:(action.actor+1)%seats}]){
      const rejected=trySubmit(m,bad);
      assert.equal(rejected.accepted,false);
      assert.equal(rejected.match,m);
    }
    if(offer){
      assert.equal(owner,q.actor);
      const illegal=trySubmit(m,{...action,index:q.options.length});
      assert.equal(illegal.accepted,false);
      assert.equal(illegal.match,m);
      m=restore(scenario,encode(m));
      assert.deepEqual(m.state,s);
      restores.push(s.revision);
      for(let i=0;i<seats;i++)if(i!==owner){
        const viewer=perspective(s,i);
        assert.deepEqual(viewer.actions,[]);
        assert.equal(viewer.prompt.title,"选择中");
        assert.ok(!("xj" in viewer) && !("hand" in viewer.players[owner]));
      }
      assert.deepEqual(perspective(s,(owner+1)%seats).prompt.options,[]);
      const cancelled=submit(m,view.actions.at(-1));
      assert.equal(s.players[owner].general.name,"许靖");
      if(!q.title.includes("摸牌"))assert.ok(!cancelled.state.events.some(e=>e.seq===s.sequence+1 && e.origin?.skillId===(q.title.startsWith("恶荐")?"sk-2690":"sk-2689") && e.origin.branchId===(q.title.includes("目标")?"grant":q.title.includes("展示")?"reveal":"use")));
    }
    m=submit(m,action);
    const next=m.state;
    checkState(next);
    track(m,s.sequence);
    assert.equal(JSON.stringify(s),before);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
    if(owner===undefined || next.draft)continue;
    assert.equal(next.players[owner].general.versionKey,hero.versionKey);
    const spectator=perspective(next,(owner+1)%seats);
    assert.ok(!("xj" in spectator));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,hero.versionKey);
      events.push({at:next.revision,seq:e.seq,...e.origin});
      const key=e.origin.skillId+"/"+e.origin.branchId;
      if(!branches.has(key)){
        branches.add(key);
        m=restore(scenario,encode(m));
        assert.deepEqual(m.state,next);
      }
    }
  }
  assert.equal(m.state.players[owner].general.revision,36611);
  assert.ok(events.length>0);
  const raw=encode(m);
  assert.deepEqual(restore(scenario,raw).state,m.state);
  assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"wrong"})));
  const file=root+label+".trace.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  console.log(seed,owner,m.state.revision,m.state.result,[...branches]);
  execFileSync(runner,["verify",file],{stdio:"inherit"});
  const record={restores,versionKey:hero.versionKey,seats,seed,owner,steps:m.state.revision,result:m.state.result,events,
    saveSha256:hash(raw),traceSha256:hash(data)};
  writeFileSync(root+label+".json",JSON.stringify(record,null,2)+"\n");
  assert.deepEqual([...branches].sort(),["sk-2689/draw","sk-2689/reveal","sk-2689/use","sk-2690/grant","sk-2690/loss"]);
  traces.set(seed,trace);
}
const step=(seed,n)=>traces.get(seed).moves[n-1].next;
assert.deepEqual(step(1,18).xj.marks[1],[151,138]);
assert.deepEqual(step(1,26).xj.marks[1],[138]);
assert.deepEqual(step(1,26).people[1].changes,[]);
assert.deepEqual(step(1,27).xj.marks[1],[]);
assert.deepEqual(step(1,27).people[1].changes,[{kind:1,amount:1}]);
assert.ok(step(1,27).transfers.some(m=>m.src===0&&m.dst===3));
assert.equal(step(1,14).transfers[0].src,0);
assert.equal(step(1,93).transfers[0].src,1);
assert.deepEqual(step(18,174).modes,[0,5]);
assert.deepEqual(step(2,50).transfers.slice(0,2).map(m=>m.dst),[7,11]);
const negative=[
  [1,14,"actor",e=>e.action.actor=1],
  [1,14,"stale",e=>e.action.stamp--],
  [1,35,"payment",e=>e.next.transfers[0].id=999],
  [1,14,"target",e=>e.next.transfers[0].dst=3],
  [1,27,"hp",e=>e.next.people[1].changes=[]],
  [18,174,"wine",e=>e.next.modes=[]],
  [1,93,"pile",e=>e.next.transfers[0].src=0],
  [1,18,"mark",e=>e.next.xj.marks[1].shift()],
  [1,13,"missing",e=>delete e.next.xj],
  [18,1,"scope",e=>e.next.xj={marks:[[],[],[],[],[]],boming:[],ejian:[]}]
];
for(const [seed,n,name,mutate] of negative){
  const {initial,moves}=traces.get(seed);
  const prefix=moves.slice(0,n),bad=prefix[n-1]=structuredClone(prefix[n-1]);
  const prev=prefix[n-2]?.next??initial;
  mutate(bad);
  assert.throws(()=>{authorize(prev,bad.action);certify(prev,bad.next,bad.action)},/Identity kernel rejected/,name);
  const path=root+name+".negative.ndjson";
  writeFileSync(path,JSON.stringify({initial,moves:prefix})+"\n");
  const r=spawnSync(runner,["prefix",path],{encoding:"utf8"});
  assert.equal(r.status,1,name);
  assert.ok(r.stderr.includes("rejected after revision "+(n-1)+","),r.stderr);
}
console.log("Xu Jing rejected TS + Lean",negative.map(x=>x[2]));
const scoped=structuredClone(traces.get(1));
for(const f of [scoped.initial,...scoped.moves.map(m=>m.next)]){
  for(const k of ["daiTurn","daiPaid","daiBan","daiMenu"])delete f.pilot[k];
}
const wrongWire=root+"legacy.negative.ndjson";
writeFileSync(wrongWire,JSON.stringify(scoped)+"\n");
const rejected=spawnSync(runner,["verify",wrongWire],{encoding:"utf8"});
assert.equal(rejected.status,1);
assert.match(rejected.stderr,/invalid Xu Jing wire scope/);
reportPilot(scenario,[...traces.values()]);
// Keep boundary observations in a separate report from the original three games.
await import("./verify-xj-boundary.mjs");
await import("./verify-xj-discard.mjs");
