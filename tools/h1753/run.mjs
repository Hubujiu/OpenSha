import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {identity} from "../../.nsh/h1753/standard/identity.ts";
import {sealScenario} from "../../.nsh/h1753/engine/ruleset/pack.ts";
import {perspective,checkState,chooseBotAction} from "../../.nsh/h1753/engine/index.ts";
import {submit,newMatch,encode,restore,trySubmit} from "../../.nsh/h1753/engine/match.ts";
import {command,project,certify,authorize} from "../../.nsh/h1753/engine/kernel.ts";
import {shan,key1753,shanCue} from "../../engine/abilities/msgs-1753.ts";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const e3=process.argv[2]?await import(pathToFileURL(resolve(process.argv[2],"ui/hero-voice.ts")).href):null;
const hash=s=>createHash("sha256").update(s).digest("hex");
function decide(v,mode,called){
  const a=v.actions,q=v.prompt;
  const pick=f=>a.find(x=>x.type==="choose" && f(q.options[x.index]));
  const act=name=>a.find(x=>x.type==="activate" && x.name===name);
  if(q.kind==="draft"){
    const h=v.candidates;
    const i=h.findIndex(p=>p.versionKey===key1753);
    return a.find(x=>x.index===(i>=0?i:Math.max(0,h.findIndex(p=>p.faction==="蜀"))));
  }

  const owner=v.players.find(p=>p.general?.versionKey===key1753)?.seat;
  if(q.kind==="assist" && owner===v.first)return a.find(x=>x.type==="respond")??chooseBotAction(v);
  if(q.kind==="play" && owner!==v.viewer){
    for(const name of ["决斗","杀","雷杀","火杀"]){
      const hit=a.find(x=>x.type==="play" && x.target===owner && (x.as??v.scenario.cards[x.card].name)===name);
      if(hit)return hit;
    }
  }
  if(q.kind==="pick"){
    if(q.title.startsWith("享乐"))return mode.pay++%2?a.at(-1):a[0];
    if(q.title.startsWith("放权 · 跳过"))return a[mode.normal++%2];
    if(q.title.startsWith("放权 · 指定"))return pick(o=>o.target!=null);
    if(q.title.startsWith("激将"))return pick(o=>o.target!=null);
  }
  if(owner===v.viewer && act("激将") && (q.kind!=="play" || !called.has(v.turn.number))){
    if(q.kind==="play")called.add(v.turn.number);
    return act("激将");
  }
  return chooseBotAction(v);
}
function play(seed,size,normal){
  const base=identity(size),pool=base.identity.generals.slice(0,size*3-1);
  const scenario=sealScenario({...base,id:"h1753-identity-41723-"+size,identity:{roles:base.identity.roles,generals:[...pool,shan]}});
  const speech=e3?.pilotSpeech();
  speech?.reset(scenario.id,0);
  const mode={normal,pay:0};
  let m=newMatch(scenario,seed),owner;
  const resumed=new Set(),checks=new Set();
  let rejected=0;
  const events=[],called=new Set(),trace={initial:project(m.state),moves:[]};
  while(!m.state.result){
    const s=m.state,q=s.prompt,v=perspective(s,q.actor),a=decide(v,mode,called);
    if(s.revision>500)throw Error("unfinished");
    if(q.kind==="draft" && v.candidates[a.index].versionKey===key1753)owner=q.actor;
    const before=JSON.stringify(s);
    function reject(action){
      const r=trySubmit(m,action);
      assert.equal(r.accepted,false);
      assert.equal(r.match,m);
      assert.equal(JSON.stringify(s),before);
      rejected++;
    }
    reject({...a,at:s.revision-1});
    reject({...a,actor:(a.actor+1)%size});
    if(q.kind==="play" && q.actor===owner){
      for(const name of ["享乐","若愚","放权"])reject({type:"activate",actor:owner,at:s.revision,name});
    }
    if(q.kind==="pick"){
      reject({...a,index:q.options.length});
      const other=perspective(s,(q.actor+1)%size);
      assert.deepEqual(other.prompt.options,[]);
      assert.deepEqual(other.actions,[]);
      assert.ok(v.prompt.options.every(o=>!("steps" in o)));

      if(/^(放权|享乐|激将)/.test(q.title)){
        const title=q.title;
        if(!checks.has("cancel-"+title)){
          const resumedState=restore(scenario,encode(m)).state;
          assert.deepEqual(perspective(resumedState,(q.actor+1)%size),other);
          assert.deepEqual(perspective(resumedState,q.actor),v);
        }
        const fork=submit(m,v.actions.at(-1)).state;
        assert.ok(!fork.events.some(e=>e.seq>s.sequence && ["grant","skip","use"].includes(e.origin?.branchId)));
        if(title.startsWith("享乐")){
          assert.ok(fork.events.some(e=>e.seq>s.sequence && e.origin?.branchId==="void"));
          assert.equal(fork.players[owner].hp,s.players[owner].hp);
          assert.deepEqual(fork.players[q.actor].hand,s.players[q.actor].hand);
        }
        if(title.startsWith("放权 · 指定"))assert.ok(!fork.ticks.some(x=>x.kind===3));
        if(title.startsWith("放权 · 跳过"))assert.equal(fork.prompt.kind,"play");
        if(title.startsWith("激将"))assert.deepEqual(fork.players,s.players);
        checks.add("cancel-"+title);
      }
    }
    if(q.kind==="play" && q.actor===owner && !s.players[owner].spent?.includes("若愚")){
      reject({type:"activate",actor:owner,at:s.revision,name:"激将"});
      checks.add(owner===s.first?"pre-awake":"non-lord");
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
        assert.ok(!fork.state.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-1770"));
        checks.add("decline");
      }
    }
    m=submit(m,a);
    assert.equal(JSON.stringify(s),before);
    const t=m.state;
    checkState(t);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(t)});
    if(t.draft)continue;
    assert.deepEqual(t.players[owner].general,shan);

    const awake=t.players[owner].spent?.includes("若愚");
    assert.equal(t.players[owner].maxHp,3+Number(size>=5 && owner===t.first)+Number(!!awake));
    const seen=perspective(t,(owner+1)%size);
    assert.ok(!("seed" in seen || "drawPile" in seen || "stack" in seen || "transfers" in seen));
    for(const p of seen.players){
      assert.ok(!("hand" in p || "storage" in p));
      if(!t.result && p.seat!==seen.viewer && p.seat!==t.first && p.life!=="dead")assert.equal(p.role,undefined);
    }
    const releases=seen.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey);

    if(speech){
      const expected=e3.publicVoiceEvents(scenario.id,releases);
      assert.deepEqual(expected.map(x=>x.address),releases.map(e=>({kind:"skill",...e.origin})));
      // #24 only binds printed skills. Never forge printed provenance for the derived skill.
      assert.deepEqual(speech.observe(seen,s.sequence),expected.filter(x=>x.address.sourceId==="printed")
        .map(({seq,address})=>({seq,address,available:false})));
      assert.equal(speech.take(),undefined);
      assert.deepEqual(speech.observe(seen,s.sequence),[]);
      speech.reset(scenario.id,t.sequence);
      assert.deepEqual(speech.observe(seen,0),[]);
      assert.equal(speech.take(),undefined);
    }
    for(const e of releases){
      assert.equal(e.actor,owner);
      const b=e.origin.branchId;
      assert.deepEqual(e.origin,shanCue(b).origin);
      assert.equal(e.name,shanCue(b).name);
      if(!resumed.has(b)){
        assert.deepEqual(restore(scenario,encode(m)).state,t);
        resumed.add(b);
      }
      if(b==="awaken"){
        assert.equal(t.players[owner].hp,(s.draft?t.players[owner].maxHp-1:s.players[owner].hp)+1);
        assert.ok(awake && owner===t.first && !s.players[owner].spent?.includes("若愚"));
        assert.deepEqual(t.changes[owner].slice(0,2),[{kind:5,amount:1},{kind:2,amount:1}]);
      }else if(b==="skip"){
        assert.ok(t.events.some(x=>x.seq>s.sequence && x.type==="skip" && x.phase==="play" && x.actor===owner));
        if(s.turn.number===t.turn.number)assert.ok(t.turn.flags.includes("放权") && t.turn.skipped.includes("play"));
        else {assert.equal(s.players[owner].hand.length,0);assert.ok(!t.ticks.some(x=>x.kind===3));checks.add("empty-skip")}
      }else if(b==="grant" || b==="pay"){
        const {card,target}=q.options[a.index];
        assert.ok(s.players[q.actor].hand.includes(card));
        assert.ok(t.transfers.some(x=>x.id===card && x.src===3+4*q.actor && x.dst===1));
        if(b==="grant"){
          assert.ok(s.turn.flags.includes("放权") && target!==owner);
          assert.deepEqual(t.ticks.slice(0,2),[{kind:3,value:target},{kind:1,value:target}]);
          if(t.turn.number===s.turn.number+1){assert.ok(t.turn.extra);assert.equal(t.turn.seat,target)}
          else {assert.ok(t.ticks.some(x=>x.kind===0));checks.add("extra-finished")}
        }else assert.equal(scenario.cards[card].family,"基本");
      }else if(b==="void"){
        assert.equal(t.players[owner].hp,s.players[owner].hp);
        checks.add(q.title?.startsWith("享乐")?"refused":"no-basic");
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

        assert.ok(awake && owner===t.first);
      }
      events.push({at:t.revision,seq:e.seq,...e.origin});
    }
  }
  assert.deepEqual(restore(scenario,encode(m)).state,m.state);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-1753-guozhan";
  assert.throws(()=>project(wrong));
  const save=JSON.parse(encode(m));
  save.scenario="old";
  assert.throws(()=>restore(scenario,JSON.stringify(save)));

  return {seed,size,normal,owner,lord:owner===m.state.first,steps:m.state.revision,result:m.state.result,
    save:hash(encode(m)),rejected,checks:[...checks],events,trace};
}
function verify(seed,size){
  const {trace,...result}=play(seed,size,1);
  const root=".nsh/h1753/",file=root+size+"-"+seed+".trace.ndjson";
  const data=JSON.stringify(trace)+"\n";
  function lean(payload,index){
    const f=index==null?file:root+"bad.ndjson";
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
  for(const e of result.events){
    const b=e.branchId;
    if(bad.some(x=>x.branch===b))continue;
    const i=e.at-1,entry=trace.moves[i],prior=trace.moves[i-1].next;
    const next=structuredClone(entry.next),action=structuredClone(entry.action);
    if(b==="awaken")next.flags=next.flags.filter(f=>f!=="shan.awake");
    else if(b==="grant")next.ticks=next.ticks.filter(k=>k.kind!==3);
    else if(b==="pay")next.transfers=next.transfers.filter(x=>x.src!==3+4*action.actor || x.dst!==1);
    else if(b==="use" || b==="respond")next.transfers=next.transfers.filter(x=>x.id!==action.costs[0]);
    else if(b==="skip")action.choice=1;
    else if(prior.flags.includes("shan.tax"))action.choice=0;
    else action.stamp--;
    assert.throws(()=>{authorize(prior,action);certify(prior,next,action)},b);
    const moves=trace.moves.slice(0,i);
    moves.push({action,next});
    lean(JSON.stringify({...trace,moves})+"\n",i);
    bad.push({branch:b,at:e.at});
  }
  console.log(size,seed,result.steps,result.result,result.checks);
  return {...result,traceHash:hash(data),bad};
}
const games=[[6,8],[21,8],[8,4],[5,5],[10,4],[3,5],[6,5]].map(([seed,size])=>verify(seed,size));
for(const check of ["pre-awake","non-lord","decline","converted-assist","refused","no-basic",
  "empty-skip","extra-finished","cancel-放权 · 指定额外回合","cancel-放权 · 跳过出牌阶段",
  "cancel-享乐 · 追加基本牌","cancel-激将 · 选择杀的目标"])
  assert.ok(games.some(g=>g.checks.includes(check)),check);
for(const g of games.slice(0,4)){
  assert.ok(g.lord);
  for(const b of ["skip","grant","pay","void","awaken","use","respond"])assert.ok(g.bad.some(x=>x.branch===b),b);
}
writeFileSync(".nsh/h1753/results.json",JSON.stringify({versionKey:key1753,games},null,2)+"\n");
