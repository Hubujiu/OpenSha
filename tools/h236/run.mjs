import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {identity} from "../../.nsh/h236/standard/identity.ts";
import {sealScenario} from "../../.nsh/h236/engine/ruleset/pack.ts";
import {perspective,checkState,chooseBotAction} from "../../.nsh/h236/engine/index.ts";
import {submit,newMatch,encode,restore,trySubmit} from "../../.nsh/h236/engine/match.ts";
import {command,project,certify} from "../../.nsh/h236/engine/kernel.ts";
import {jieBei,key236,crossed,recipient,event236} from "../../engine/abilities/msgs-236.ts";
const external=process.argv[2]?await import(pathToFileURL(resolve(process.argv[2],"ui/hero-voice.ts")).href):null;
const base=identity(4),pool=base.identity.generals.filter(h=>h.name!=="刘备").slice(0,11);
const scenario=sealScenario({...base,id:"h236-identity-36817",identity:{roles:base.identity.roles,generals:[...pool,jieBei]}});
const hash=s=>createHash("sha256").update(s).digest("hex");
function decide(v,mode,called){
  const a=v.actions,q=v.prompt;
  const pick=f=>a.find(x=>x.type==="choose" && f(q.options[x.index]));
  const act=name=>a.find(x=>x.type==="activate" && x.name===name);
  if(q.kind==="draft"){
    const h=v.candidates;
    const i=h.findIndex(p=>p.versionKey===key236);
    return a.find(x=>x.index===(i>=0?i:Math.max(0,h.findIndex(p=>p.faction==="蜀"))));
  }
  const lord=v.players[v.first].general?.versionKey===key236;
  const bei=v.players[v.viewer].general?.versionKey===key236;
  if(q.kind==="assist" && lord)return a.find(x=>x.type==="respond")??chooseBotAction(v);
  if(q.kind==="play" && lord && !bei){
    const duel=a.find(x=>x.type==="play" && x.target===v.first && (x.as??v.scenario.cards[x.card].name)==="决斗");
    if(duel)return duel;
  }
  if(bei){
    if(q.kind==="pick"){
      if(q.title==="仁德 · 基本牌"){
        for(const name of [mode,"桃","杀","雷杀","火杀","酒","放弃"]){
          const x=pick(o=>o.label===name);
          if(x)return x;
        }
      }
      if(q.title.startsWith("仁德")){
        return pick(o=>o.label==="发动仁德")??pick(o=>o.target!=null)??pick(o=>o.card!=null)??pick(o=>o.label==="取消");
      }
      if(q.title.startsWith("激将"))return pick(o=>o.target!=null);
    }
    if(q.kind==="play"){
      if(mode==="call" && !called.has(v.turn.number) && act("激将")){
        called.add(v.turn.number);return act("激将");
      }
      if(act("仁德"))return act("仁德");
    }else if(act("激将"))return act("激将");
  }
  return chooseBotAction(v);
}
function play(seed,mode){
  let m=newMatch(scenario,seed),owner;
  const speech=external?.pilotSpeech();
  speech?.reset(scenario.id);
  const resumed=new Set(),checks=new Set();
  let rejected=0;
  const events=[],called=new Set(),trace={initial:project(m.state),moves:[]};
  while(!m.state.result){
    const s=m.state,q=s.prompt,v=perspective(s,q.actor),a=decide(v,mode,called);
    if(s.revision>500)throw Error("unfinished");
    if(q.kind==="draft" && v.candidates[a.index].versionKey===key236)owner=q.actor;
    const before=JSON.stringify(s);
    function reject(action){
      const r=trySubmit(m,action);
      assert.equal(r.accepted,false);
      assert.equal(r.match,m);
      assert.equal(JSON.stringify(s),before);
      rejected++;
    }
    reject({...a,at:s.revision-1});
    reject({...a,actor:(a.actor+1)%4});
    if(q.kind==="pick"){
      reject({...a,index:q.options.length});
      const other=perspective(s,(q.actor+1)%4);
      assert.deepEqual(other.prompt.options,[]);
      assert.deepEqual(other.actions,[]);
      assert.ok(v.prompt.options.every(o=>!("steps" in o)));
      if(q.actor===owner && /^(仁德|激将)/.test(q.title)){
        const kind=q.title==="仁德 · 基本牌"?"basic":q.title.slice(0,2);
        const cancel=v.actions.find(x=>["放弃","取消"].includes(v.prompt.options[x.index].label));
        if(cancel && !checks.has("cancel-"+kind)){
          const fork=submit(m,cancel);
          assert.deepEqual(fork.state.players,s.players);
          assert.equal(fork.state.sequence,s.sequence);
          assert.equal(fork.state.prompt.kind,"play");
          assert.equal(JSON.stringify(s),before);
          checks.add("cancel-"+kind);
        }
        if(kind==="仁德"){
          for(const o of v.prompt.options)if(o.target!=null){
            assert.notEqual(o.target,owner);
            assert.ok(!s.turn.flags.includes(recipient(o.target)));
            if(s.turn.flags.some(f=>f.startsWith("rule#236-to-")))checks.add("recipient-lock");
          }
        }
        if(kind==="basic"){
          assert.ok(s.turn.flags.includes(crossed));
          for(const name of ["火杀","雷杀"]){
            const option=v.actions.find(x=>v.prompt.options[x.index].label===name);
            if(!option || checks.has(name))continue;
            const fork=submit(m,option);
            assert.ok(fork.state.events.some(e=>e.seq>s.sequence && e.type==="play" && e.actor===owner && e.as===name));
            assert.equal(fork.state.turn.attacks,s.turn.attacks+1);
            assert.deepEqual(fork.state.players[owner].hand,s.players[owner].hand);
            assert.deepEqual(restore(scenario,encode(fork)).state,fork.state);
            checks.add(name);
          }
          if(s.turn.attacks && !s.players[owner].equipment.weapon){
            assert.ok(!v.prompt.options.some(o=>o.label.endsWith("杀")));
            checks.add("attack-budget");
          }
          if(!s.players[owner].equipment.weapon && !s.players[owner].equipment.offensive &&
             s.players.filter(p=>p.life==="alive").length===4){
            assert.ok(!v.prompt.options.some(o=>o.target===(owner+2)%4));
            checks.add("range");
          }
          if(s.players[owner].hp===s.players[owner].maxHp)
            assert.ok(!v.prompt.options.some(o=>o.label==="桃"));
        }
      }
    }
    if(q.kind==="play" && q.actor===owner && owner!==s.first){
      reject({type:"activate",actor:owner,at:s.revision,name:"激将"});
      checks.add("non-lord");
    }
    if(q.kind==="assist" && q.request.actor===owner){
      assert.equal(s.players[q.actor].general.faction,"蜀");
      assert.notEqual(q.actor,owner);
      assert.equal(owner,s.first);
      if(!checks.has("decline")){
        let fork=m;
        while(fork.state.prompt?.kind==="assist"){
          const view=perspective(fork.state,fork.state.prompt.actor);
          fork=submit(fork,view.actions.find(x=>x.type==="pass"));
        }
        assert.ok(!fork.state.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-3461"));
        checks.add("decline");
      }
    }
    m=submit(m,a);
    assert.equal(JSON.stringify(s),before);
    const t=m.state;
    checkState(t);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(t)});
    if(t.draft)continue;
    assert.deepEqual(t.players[owner].general,jieBei);
    assert.equal(t.players[owner].maxHp,4);
    const seen=perspective(t,(owner+1)%4);
    assert.ok(!("seed" in seen || "drawPile" in seen || "stack" in seen || "transfers" in seen));
    for(const p of seen.players){
      assert.ok(!("hand" in p || "storage" in p));
      if(!t.result && p.seat!==seen.viewer && p.seat!==t.first && p.life!=="dead")assert.equal(p.role,undefined);
    }
    const releases=seen.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey);
    if(speech){
      const expected=releases.map(e=>({seq:e.seq,address:{kind:"skill",...e.origin},available:false}));
      assert.deepEqual(speech.observe(seen,s.sequence),expected);
      assert.equal(speech.take(),undefined);
      assert.deepEqual(speech.observe(seen,s.sequence),[]);
      speech.reset(scenario.id,t.sequence);
      assert.deepEqual(speech.observe(seen,0),[]);
      assert.equal(speech.take(),undefined);
    }
    for(const e of releases){
      assert.equal(e.actor,owner);
      assert.deepEqual(e.origin,event236(e.origin.branchId));
      const b=e.origin.branchId;
      assert.equal(e.name,e.origin.skillId==="sk-3460"?"仁德":"激将");
      if(!resumed.has(b)){
        assert.deepEqual(restore(scenario,encode(m)).state,t);
        resumed.add(b);
      }
      if(b==="give"){
        const gifts=t.transfers.filter(x=>x.src===3+4*owner && x.dst>=3 && (x.dst-3)%4===0);
        assert.ok(gifts.length);
        const dest=(gifts[0].dst-3)/4;
        assert.notEqual(dest,owner);
        assert.ok(!s.turn.flags.includes(recipient(dest)) && t.turn.flags.includes(recipient(dest)));
        assert.ok(gifts.every(x=>x.dst===3+4*dest && s.players[owner].hand.includes(x.id) &&
          !t.players[owner].hand.includes(x.id) && t.players[dest].hand.includes(x.id)));
        assert.equal(t.players[owner].hp,s.players[owner].hp);
        assert.ok(!("card" in e || "cards" in e || "target" in e));
      }else if(b==="use" || b==="respond"){
        assert.equal(q.kind,"assist");
        assert.equal(a.type,"respond");
        assert.ok((a.materials??[a.card]).every(id=>t.transfers.some(x=>x.id===id && x.dst===2)));
        assert.ok(seen.events.some(x=>x.seq>s.sequence && x.type==="respond" && x.actor===q.actor));
        if(b==="use"){
          assert.ok(seen.events.some(x=>x.seq>s.sequence && x.type==="play" && x.as==="杀" && x.actor===owner));
          if(q.request.kind==="lordAttack")assert.equal(t.turn.attacks,s.turn.attacks+1);
        }else assert.equal(q.request.kind,"duel");
        if(a.as==="杀")checks.add("converted-assist");
      }else{
        assert.equal(q.title,"仁德 · 基本牌");
        assert.equal(t.turn.flags.includes("rule#236-offered"),true);
        assert.deepEqual(t.players[owner].hand,s.players[owner].hand);
        if(b==="wine")assert.ok(t.turn.drank && t.turn.wine);
        if(b==="peach")assert.equal(t.players[owner].hp,s.players[owner].hp+1);
        if(b==="slash")assert.equal(t.turn.attacks,s.turn.attacks+1);
      }
      events.push({at:t.revision,seq:e.seq,...e.origin});
    }
  }
  assert.deepEqual(restore(scenario,encode(m)).state,m.state);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-236-guozhan";
  assert.throws(()=>project(wrong));
  const save=JSON.parse(encode(m));
  save.scenario="old";
  assert.throws(()=>restore(scenario,JSON.stringify(save)));
  return {m,trace,events,owner,checks:[...checks],rejected};
}
function verify(seed,mode,branches){
  const {m,trace,events,owner,checks,rejected}=play(seed,mode);
  for(const name of branches)assert.ok(events.some(e=>e.branchId===name),name);
  const root=".nsh/h236/",file=root+seed+".trace.ndjson";
  const data=JSON.stringify(trace)+"\n";
  function lean(payload,index){
    const f=index==null?file:root+seed+".bad.ndjson";
    writeFileSync(f,payload);
    const r=spawnSync(root+"formal/.lake/build/bin/rules",["verify",f],{encoding:"utf8"});
    if(index==null)assert.equal(r.status,0,r.stderr);
    else{
      assert.notEqual(r.status,0);
      assert.match(r.stderr+r.stdout,new RegExp("rejected after revision "+index+","));
    }
  }
  lean(data);
  const bad=[];
  for(const e of events){
    const b=e.branchId;
    if(bad.some(x=>x.branch===b))continue;
    const i=e.at-1,entry=trace.moves[i],prior=trace.moves[i-1].next;
    const next=structuredClone(entry.next);
    if(b==="give")next.flags=next.flags.filter(f=>!f.startsWith("rule#236-to-"));
    else if(b==="use" || b==="respond"){
      const id=entry.action.costs[0];
      next.transfers=next.transfers.filter(t=>t.id!==id);
    }else if(b==="peach")next.people[owner].hp--;
    else next.modes=[];
    assert.throws(()=>certify(prior,next,entry.action));
    const moves=trace.moves.slice();
    moves[i]={action:entry.action,next};
    lean(JSON.stringify({...trace,moves})+"\n",i);
    bad.push({branch:b,rejectedAfter:i});
  }
  return {seed,mode,owner,lord:owner===m.state.first,steps:m.state.revision,result:m.state.result,
    rejected,checks,bad,events,traceSha256:hash(data),saveSha256:hash(encode(m))};
}
const lord=verify(7,"call",["give","slash","peach","wine","use","respond"]);
const other=verify(1,"杀",["give","slash"]);
assert.equal(lord.lord,true);
assert.equal(other.lord,false);
for(const name of ["cancel-仁德","cancel-激将","cancel-basic","non-lord","range","attack-budget",
  "converted-assist","recipient-lock","decline","火杀","雷杀"])assert.ok([...lord.checks,...other.checks].includes(name),name);
writeFileSync(".nsh/h236/results.json",JSON.stringify({versionKey:key236,lord,other},null,2)+"\n");
if(external)console.log("E3 projected live public events, unapproved silent, no duplicate after reset");
console.log("identity verified",lord.steps,other.steps,lord.checks,other.checks);
