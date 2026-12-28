import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,trySubmit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

mkdirSync(".nsh/verify",{recursive:true});
function verify(key,traces,negative=""){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.ok(r.stderr.includes(negative),r.stderr);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
import {wangDecision} from "../tests/wangji.ts";
import {wang,qizhi,jinqu} from "../engine/abilities/wangji-binding.ts";
const mode=pilotIdentity(5,wang),traces=[];
const refuse=(m,a)=>{
  const before=encode(m),bad=trySubmit(m,a);
  assert.ok(!bad.accepted&&bad.match===m&&encode(m)===before);
};
for(const seed of [0,1,13]){
  let m=newMatch(mode,seed),refusals=0;
  const trace={initial:project(m.state),moves:[]},record=trackPilot(trace,mode,seed,seed);
  const seen=new Set(),restored=new Set(),seat=seed===13?3:seed===1?0:4;
  while(m.state.prompt&&m.state.revision<800){
    const g=m.state,q=g.prompt,p=g.players[seat];
    const counter=seed===13&&q.kind==="counter"&&q.actor===seat&&g.turn.seat===seat;
    const a=(counter?perspective(g,seat).actions.find(c=>c.type==="respond"):undefined)??wangDecision(g,seed===1);
    const ballot=q.kind==="pick"&&q.title.startsWith("奇制");
    if(ballot){
      assert.equal(q.actor,seat);
      const other=(seat+1)%5;
      for(let i=0;i<5;i++)if(i!==seat){
        const v=perspective(g,i);
        assert.equal(v.prompt.title,"选择中");
        assert.deepEqual(v.prompt.options,[]);
        assert.deepEqual(v.actions,[]);
        assert.ok(v.players.every(row=>!("hand" in row)));
      }
      refuse(m,{...a,actor:other});refuse(m,{...a,index:q.options.length});
      const view=perspective(g,seat);
      assert.ok(view.prompt.options.every(o=>!("steps" in o)));
      if(q.title==="奇制"){
        const before=p.h4charge;
        assert.ok(before.point>0);
        assert.deepEqual(view.prompt.options.slice(0,-1).map(o=>o.target),
          g.players.filter(t=>t.life==="alive"&&!before.funded.includes(t.seat)).map(t=>t.seat));
        const cancel=submit(m,{...a,index:q.options.length-1});
        assert.deepEqual(cancel.state.players[seat].h4charge,before);
        assert.deepEqual(cancel.state.players.map(t=>t.hand),g.players.map(t=>t.hand));
        assert.ok(!cancel.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin));
      }else{
        const target=q.options[0].steps[0].target;
        assert.ok(p.h4charge.funded.includes(target));
        assert.deepEqual(view.prompt.options.map(o=>o.card),g.players[target].hand);
        assert.ok(view.prompt.options.every(o=>o.card!==undefined));
      }
      const loaded=restore(mode,encode(m));
      assert.deepEqual(loaded.state,g);
      m=loaded;
    }
    m=submit(m,a);
    const t=m.state;
    if(seed===13&&g.revision===209){
      assert.ok(counter&&a.type==="respond");
      assert.equal(t.players[seat].h4charge.uses,p.h4charge.uses+1);
      assert.equal(t.prompt.title,"奇制 · 查看手牌");
      assert.equal(t.prompt.options[0].steps[0].target,seat);
    }
    checkState(t);
    record(m,g.sequence);
    if(ballot){refuse(m,a);refusals++;}
    for(const e of t.events)if(e.seq>g.sequence&&e.type==="skill"&&e.origin){
      assert.equal(e.actor,seat);
      const b=e.origin.branchId,after=t.players[seat].h4charge;
      assert.deepEqual(e.origin,{versionKey:wang,skillId:["fund","discard"].includes(b)?qizhi.id:jinqu.id,sourceId:"printed",branchId:b});
      seen.add(b);
      const draws=i=>t.transfers.filter(r=>r.src===0&&r.dst===3+4*i).length;
      if(b==="fund"){
        const i=q.options[a.index].target;
        assert.equal(after.point,p.h4charge.point-1);
        assert.deepEqual(after.funded,[...p.h4charge.funded,i]);
        assert.equal(draws(i),2);
      }else if(b==="discard"){
        const {card,target}=q.options[a.index].steps[0];
        assert.ok(t.transfers.some(r=>r.id===card&&r.src===3+4*target&&r.dst===1));
      }else if(b==="charge"){
        assert.equal(after.point,p.h4charge.point+1);
        assert.equal(after.uses%2,0);
        assert.ok(after.peak<=2);
      }else{
        assert.equal(b,"draw");
        assert.equal(draws(seat),p.h4charge.peak);
      }
      if(!restored.has(b)){
        const loaded=restore(mode,encode(m));
        assert.deepEqual(loaded.state,t);
        restored.add(b);
      }
    }
    trace.moves.push({action:command(a),next:project(t)});
  }
  assert.equal(m.state.revision,seed===13?325:seed===1?212:312);
  assert.equal(m.state.result,"主忠");
  assert.deepEqual([...seen].sort(),["charge","discard","draw","fund"]);
  assert.deepEqual(restored,seen);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  verify(wang+"-"+seed,[trace]);traces.push(trace);
  console.log(seed,m.state.result,refusals,"ballots restored and refused stale, wrong seat and out-of-range choices");
}
const cases=[
  [8,"bad-peak",x=>x.next.pilot.wangPeak=1],
  [8,"lost-use",x=>x.next.pilot.wangUses=1],
  [13,"wrong-version",x=>x.action.name="msgs-3101-classic/sk-3103"],
  [14,"free-draw",x=>x.next.pilot.wangPoint=2],
  [15,"repeat-seat",x=>x.next.pilot.wangOffer[0]=0],
  [19,"wrong-hand",x=>x.action.choice=1],
  [19,"wrong-owner",x=>x.action.actor=1],
  [23,"lost-charge-draw",x=>x.next.transfers.shift()]
];
for(const [i,label,mutate] of cases){
  const bad=structuredClone(traces[1]);
  mutate(bad.moves[i]);
  verify(wang+"-"+label,[bad],"rejected after revision "+i+",");
}
for(const partial of [true,false]){
  const bad=structuredClone(traces[0]);
  for(const key of Object.keys(bad.moves[40].next.pilot))
    if(key.startsWith("wang")&&(!partial||key==="wangPeak"))delete bad.moves[40].next.pilot[key];
  verify(wang+(partial?"-partial":"-absent"),[bad],(partial?"partial":"missing")+" Wang ledger");
}
reportPilot(mode,traces);
