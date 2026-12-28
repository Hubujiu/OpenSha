import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {identity} from "../../.nsh/h1108/standard/identity.ts";
import {sealScenario} from "../../.nsh/h1108/engine/ruleset/pack.ts";
import {perspective,checkState,chooseBotAction} from "../../.nsh/h1108/engine/index.ts";
import {submit,newMatch,encode,restore,trySubmit} from "../../.nsh/h1108/engine/match.ts";
import {command,project,certify,authorize} from "../../.nsh/h1108/engine/kernel.ts";
import {rong,key1108,rongCue} from "../../engine/abilities/msgs-1108.ts";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const e3=process.argv[2]?await import(pathToFileURL(resolve(process.argv[2],"ui/hero-voice.ts")).href):null;
const hash=s=>createHash("sha256").update(s).digest("hex");
function decide(v,variant){
  const a=v.actions,q=v.prompt;
  if(q.kind==="draft"){
    const i=v.candidates.findIndex(p=>p.versionKey===key1108);
    return a.find(x=>x.index===(i>=0?i:0));
  }
  const owner=v.players.find(p=>p.general?.versionKey===key1108)?.seat;
  if(q.kind==="pick"){
    if(q.title==="烈刃")return a[variant===0?1:0];
    if(q.title==="烈刃 · 拼点"){
      const value=x=>v.scenario.cards[q.options[x.index].card].rank;
      const high=variant===2 || owner===v.viewer;
      return [...a].sort((x,y)=>(value(x)-value(y))*(high?-1:1))[0];
    }
    if(q.title==="烈刃 · 获得牌")return a.at(-1);
  }
  if(q.kind==="play"){
    const raid=a.find(x=>x.type==="play" && (x.as??v.scenario.cards[x.card].name)==="南蛮入侵");
    if(raid)return raid;
    if(owner===v.viewer){
      const slash=a.find(x=>x.type==="play" && ["杀","火杀","雷杀"].includes(x.as??v.scenario.cards[x.card].name));
      if(slash)return slash;
    }
  }
  if(variant && ["counter","duel","evade"].includes(q.kind))return a.find(x=>x.type==="pass")??chooseBotAction(v);
  return chooseBotAction(v);
}
function play(seed,size,variant){
  const base=identity(size),pool=base.identity.generals.slice(0,size*3-1);
  const scenario=sealScenario({...base,id:"h1108-identity-39023-"+size,identity:{roles:base.identity.roles,generals:[...pool,rong]}});
  const speech=e3?.pilotSpeech();
  speech?.reset(scenario.id,0);

  let m=newMatch(scenario,seed),owner;
  const resumed=new Set(),checks=new Set();
  let rejected=0;
  const events=[],trace={initial:project(m.state),moves:[]};
  while(!m.state.result){
    const s=m.state,q=s.prompt,v=perspective(s,q.actor),a=decide(v,variant);
    if(s.revision>1500)throw Error("unfinished");
    if(q.kind==="draft" && v.candidates[a.index].versionKey===key1108)owner=q.actor;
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
      for(const name of ["烈刃","巨象"])reject({type:"activate",actor:owner,at:s.revision,name});
    }
    if(q.kind==="pick"){
      reject({...a,index:q.options.length});
      const other=perspective(s,(q.actor+1)%size);
      assert.deepEqual(other.prompt.options,[]);
      assert.deepEqual(other.actions,[]);
      assert.ok(v.prompt.options.every(o=>!("steps" in o)));

      if(q.title.startsWith("烈刃")){
        if(!resumed.has(q.title+q.actor)){
          const restored=restore(scenario,encode(m)).state;
          assert.deepEqual(perspective(restored,q.actor),v);
          assert.deepEqual(perspective(restored,(q.actor+1)%size),other);
          resumed.add(q.title+q.actor);
        }
        if(q.title==="烈刃"){
          const target=q.options[0].target;
          assert.equal(q.actor,owner);
          assert.notEqual(owner,target);
          assert.ok(s.players[target].hand.length && s.players[owner].hand.length);
          assert.ok(s.events.some(x=>x.type==="damage" && x.source===owner && x.actor===target));
          const fork=submit(m,v.actions[1]).state;
          assert.ok(!fork.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-1112"));
          assert.notEqual(fork.prompt?.title,"烈刃 · 拼点");
          checks.add("cancel");
        }
      }
    }
    const raid=s.stack.find(x=>x.kind==="invasionEnd");
    if(raid){
      assert.equal(raid.source,raid.user);
      assert.notEqual(raid.user,owner);
      if(!checks.has("raid-restore")){
        assert.deepEqual(restore(scenario,encode(m)).state,s);
        checks.add("raid-restore");
      }
      if(q.kind==="duel" && q.invasion)assert.notEqual(q.actor,owner);
    }
    const previous=m;
    m=submit(m,a);
    assert.equal(JSON.stringify(s),before);
    const t=m.state;
    checkState(t);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(t)});
    if(t.draft)continue;
    assert.deepEqual(t.players[owner].general,rong);

    assert.equal(t.players[owner].maxHp,4+Number(size>=5 && owner===t.first));
    const delta=t.events.filter(e=>e.seq>s.sequence);
    const starts=a.type==="play" && (a.as??scenario.cards[a.card].name)==="南蛮入侵";
    if(starts && (a.actor===owner || s.players[owner].life==="dead")){
      assert.ok(!t.stack.some(x=>x.kind==="invasionEnd"));
      assert.ok(!delta.some(e=>e.origin?.skillId==="sk-1113"));
      checks.add(a.actor===owner?"own-raid":"dead-raid");
    }
    if(raid && q.title==="奸雄" && t.transfers.some(x=>x.id===raid.card && x.src===2 && x.dst===3+4*q.actor)){
      assert.ok(!t.players[owner].hand.includes(raid.card));
      checks.add("jianxiong");
    }
    if(raid && t.rongLedger.includes("rong.closed") && !t.rongLedger.includes("rong.claim")){
      assert.ok(!s.resolving.includes(raid.card) || t.transfers.some(m=>m.id===raid.card && m.src===2 && m.dst!==1));
      checks.add("taken");
    }
    if(raid && a.type==="respond" && q.kind==="counter")checks.add("counter");
    if(t.rongLedger.some(f=>f.startsWith("rong.slash."))){
      const victim=Number(t.rongLedger.find(f=>f.startsWith("rong.slash.")).split(".")[2]);
      if(!t.players[owner].hand.length || !t.players[victim].hand.length || t.players[victim].life==="dead"){
        assert.notEqual(t.prompt?.title,"烈刃");
        if(t.players[victim].life==="alive" && !t.players[victim].hand.length)checks.add("empty-target");
        checks.add("no-comparison");
      }
    }
    if(q.title==="烈刃" && a.index===1)checks.add("decline-live");
    if(q.title==="烈刃 · 拼点" && q.actor===owner){
      assert.equal(t.prompt.title,q.title);
      assert.notEqual(t.prompt.actor,owner);
      assert.deepEqual(t.players,s.players);
      assert.equal(t.sequence,s.sequence);
      if(v.actions.length>1){
        const alt=submit(previous,v.actions.find(x=>x.index!==a.index)).state;
        assert.deepEqual(perspective(alt,t.prompt.actor),perspective(t,t.prompt.actor));
        checks.add("sealed");
      }
    }
    const seen=perspective(t,(owner+1)%size);
    assert.ok(!("seed" in seen || "drawPile" in seen || "stack" in seen || "transfers" in seen || "rongLedger" in seen));
    for(const p of seen.players){
      assert.ok(!("hand" in p || "storage" in p));
      if(!t.result && p.seat!==seen.viewer && p.seat!==t.first && p.life!=="dead")assert.equal(p.role,undefined);
    }
    const releases=seen.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey);

    if(speech){
      const expected=e3.publicVoiceEvents(scenario.id,releases);
      assert.deepEqual(expected.map(x=>x.address),releases.map(e=>({kind:"skill",...e.origin})));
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
      assert.deepEqual(e.origin,rongCue(b).origin);
      assert.equal(e.name,rongCue(b).name);
      if(!resumed.has(b)){
        assert.deepEqual(restore(scenario,encode(m)).state,t);
        resumed.add(b);
      }
      if(b==="immune"){
        assert.ok(delta.some(x=>x.type==="immune" && x.actor===owner && scenario.cards[x.card].name==="南蛮入侵"));
        assert.ok(!delta.some(x=>x.type==="damage" && x.actor===owner));
      }else if(b==="claim"){
        const id=raid?.card??a.card;
        const moves=t.transfers.filter(m=>m.id===id);
        assert.deepEqual(moves.slice(-2).map(x=>[x.src,x.dst]),[[2,1],[1,3+4*owner]]);
        assert.ok(t.players[owner].hand.includes(id) && !t.discardPile.includes(id));
        const corrupt=structuredClone(t);
        corrupt.transfers=corrupt.transfers.filter(x=>x.id!==id || x.dst!==1);
        assert.throws(()=>project(corrupt),/rong settlement/);
      }else if(b==="hand" || b==="gear"){
        assert.equal(q.title,"烈刃 · 获得牌");
        const step=q.options[a.index].steps[0];
        const moves=t.transfers.filter(x=>x.src===3+4*step.target+Number(b==="gear") && x.dst===3+4*owner);
        assert.equal(moves.length,1);
        assert.equal(step.card,b==="gear"?moves[0].id:null);
        assert.ok(delta.some(x=>x.type==="take" && x.actor===owner && x.card===step.card && x.obtain));
      }else{
        assert.equal(q.title,"烈刃 · 拼点");
        assert.notEqual(q.actor,owner);
        const {card,other}=q.options[a.index].steps[0];
        const left=scenario.cards[card].rank,right=scenario.cards[other].rank;
        assert.equal(b,left>right?"win":left===right?"tie":"lose");
        assert.deepEqual(delta.filter(x=>x.type==="reveal").slice(0,2).map(x=>x.card),[card,other]);
        for(const [id,seat] of [[card,owner],[other,q.actor]])
          assert.ok(t.transfers.some(x=>x.id===id && x.src===3+4*seat && x.dst===1));
        if(b!=="win")assert.notEqual(t.prompt?.title,"烈刃 · 获得牌");
        else if(!t.players[q.actor].hand.length && !Object.keys(t.players[q.actor].equipment).length){
          assert.notEqual(t.prompt?.title,"烈刃 · 获得牌");
          checks.add("nothing-left");
        }
      }
      events.push({at:t.revision,seq:e.seq,...e.origin});
    }
  }
  assert.deepEqual(restore(scenario,encode(m)).state,m.state);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-1108-guozhan";
  assert.throws(()=>project(wrong));
  const save=JSON.parse(encode(m));
  save.scenario="old";
  assert.throws(()=>restore(scenario,JSON.stringify(save)));

  return {seed,size,variant,owner,lord:owner===m.state.first,steps:m.state.revision,result:m.state.result,
    save:hash(encode(m)),rejected,checks:[...checks],events,trace};
}
function verify(seed,size,variant=1){
  const {trace,...result}=play(seed,size,variant);
  const root=".nsh/h1108/",file=root+size+"-"+seed+"-"+variant+".trace.ndjson";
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
    if(b==="claim" || b==="immune")next.flags=next.flags.filter(f=>f!=="rong."+b);
    else if(b==="gear" || b==="hand")next.transfers=next.transfers.filter(m=>m.dst!==3+4*result.owner);
    else if(b==="win")next.flags=next.flags.filter(f=>f!=="rong.win");
    else next.flags.push("rong.win");
    assert.throws(()=>{authorize(prior,action);certify(prior,next,action)},b);
    const moves=trace.moves.slice(0,i);
    moves.push({action,next});
    lean(JSON.stringify({...trace,moves})+"\n",i);
    bad.push({branch:b,at:e.at});
  }
  for(const phase of ["first","offer","second"]){
    const i=trace.moves.findIndex((m,n)=>n && trace.moves[n-1].next.flags.includes("rong."+phase));
    if(i<1)continue;
    const {action,next}=structuredClone(trace.moves[i]);
    if(phase==="first")next.flags=next.flags.filter(x=>!x.startsWith("rong.seal."));
    else if(phase==="second")next.transfers=next.transfers.filter(m=>m.src!==3+4*result.owner || m.dst!==1);
    else action.choice=1-action.choice;
    assert.throws(()=>certify(trace.moves[i-1].next,next,action));
    lean(JSON.stringify({...trace,moves:[...trace.moves.slice(0,i),{action,next}]})+"\n",i);
    bad.push({branch:phase,at:i+1});
  }
  console.log(size,seed,result.steps,result.result,result.checks);
  return {...result,traceHash:hash(data),bad};
}
const games=[[11,8,1],[6,8,2],[3,8,1],[10,8,1],[9,8,1],[8,8,0],[12,8,1],[26,8,1]].map(args=>verify(...args));
for(const branch of ["immune","claim","win","tie","lose","gear","hand","offer","first","second"])
  assert.ok(games.some(g=>g.bad.some(e=>e.branch===branch)),branch);
for(const check of ["raid-restore","taken","own-raid","dead-raid","sealed","cancel","decline-live","counter","jianxiong","empty-target","nothing-left"])
  assert.ok(games.some(g=>g.checks.includes(check)),check);
assert.ok(games.some(g=>g.lord) && games.some(g=>!g.lord));
writeFileSync(".nsh/h1108/results.json",JSON.stringify({versionKey:key1108,games},null,2)+"\n");
