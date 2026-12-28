import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {identity} from "../../.nsh/h1462/standard/identity.ts";
import {sealScenario} from "../../.nsh/h1462/engine/ruleset/pack.ts";
import {perspective,checkState,chooseBotAction} from "../../.nsh/h1462/engine/index.ts";
import {submit,newMatch,encode,restore,trySubmit} from "../../.nsh/h1462/engine/match.ts";
import {command,project,certify,authorize} from "../../.nsh/h1462/engine/kernel.ts";
import {meng,key1462,mengCue} from "../../engine/abilities/msgs-1462.ts";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const e3=process.argv[2]?await import(pathToFileURL(resolve(process.argv[2],"ui/hero-voice.ts")).href):null;
const hash=s=>createHash("sha256").update(s).digest("hex");
function decide(v,variant){
  const a=v.actions,q=v.prompt;
  if(q.kind==="draft"){
    const i=v.candidates.findIndex(p=>p.versionKey===key1462);
    return a.find(x=>x.index===(i>=0?i:0));
  }
  if(q.kind==="pick" && q.title==="再起")return a[variant?0:1];
  if(q.kind==="play"){
    const raid=a.find(x=>x.type==="play" && (x.as??v.scenario.cards[x.card].name)==="南蛮入侵");
    if(raid)return raid;
  }
  if(variant && (q.kind==="counter" || q.kind==="duel"))return a.find(x=>x.type==="pass")??chooseBotAction(v);
  return chooseBotAction(v);
}
function play(seed,size,variant){
  const base=identity(size),pool=base.identity.generals.slice(0,size*3-1);
  const scenario=sealScenario({...base,id:"h1462-identity-41796-"+size,identity:{roles:base.identity.roles,generals:[...pool,meng]}});
  const speech=e3?.pilotSpeech();
  speech?.reset(scenario.id,0);

  let m=newMatch(scenario,seed),owner;
  const resumed=new Set(),checks=new Set();
  let rejected=0;
  const events=[],trace={initial:project(m.state),moves:[]};
  while(!m.state.result){
    const s=m.state,q=s.prompt,v=perspective(s,q.actor),a=decide(v,variant);
    if(s.revision>1500)throw Error("unfinished");
    if(q.kind==="draft" && v.candidates[a.index].versionKey===key1462)owner=q.actor;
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
      for(const name of ["再起","祸首"])reject({type:"activate",actor:owner,at:s.revision,name});
    }
    if(q.kind==="pick"){
      reject({...a,index:q.options.length});
      const other=perspective(s,(q.actor+1)%size);
      assert.deepEqual(other.prompt.options,[]);
      assert.deepEqual(other.actions,[]);
      assert.ok(v.prompt.options.every(o=>!("steps" in o)));

      if(q.title==="再起"){
        assert.equal(q.actor,owner);
        assert.equal(s.turn.phase,"draw");
        assert.ok(s.players[owner].hp<s.players[owner].maxHp);
        const resumedState=restore(scenario,encode(m)).state;
        assert.deepEqual(perspective(resumedState,(q.actor+1)%size),other);
        assert.deepEqual(perspective(resumedState,q.actor),v);
        const fork=submit(m,v.actions[1]).state;
        assert.ok(!fork.events.some(e=>e.seq>s.sequence && e.origin?.versionKey===key1462));
        assert.equal(fork.players[owner].hp,s.players[owner].hp);
        assert.equal(fork.players[owner].hand.length,s.players[owner].hand.length+2);
        checks.add("normal-draw");
      }
    }
    const raid=s.stack.find(x=>x.kind==="invasionEnd");
    if(raid){
      assert.equal(raid.source,owner);
      assert.notEqual(raid.user,owner);
      if(!checks.has("raid-restore")){
        assert.deepEqual(restore(scenario,encode(m)).state,s);
        checks.add("raid-restore");
      }
      if(q.kind==="duel" && q.invasion)assert.notEqual(q.actor,owner);
    }
    m=submit(m,a);
    assert.equal(JSON.stringify(s),before);
    const t=m.state;
    checkState(t);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(t)});
    if(t.draft)continue;
    assert.deepEqual(t.players[owner].general,meng);

    assert.equal(t.players[owner].maxHp,4+Number(size>=5 && owner===t.first));
    const delta=t.events.filter(e=>e.seq>s.sequence);
    if(raid && a.type==="respond"){
      assert.ok(delta.some(e=>e.type==="respond" && e.actor===a.actor) || q.kind==="rescue" || q.kind==="counter");
      if(q.kind==="duel" && q.invasion)checks.add("raid-reply");
      if(q.kind==="counter" && scenario.cards[q.use.card].name==="南蛮入侵")checks.add("raid-counter");
    }
    if(q.title==="再起" && a.index===1){
      assert.ok(!delta.some(e=>e.origin?.skillId==="sk-1463"));
      assert.ok(delta.some(e=>e.type==="draw" && e.actor===owner && e.amount===2));
      checks.add("declined-live");
    }
    const starts=a.type==="play" && (a.as??scenario.cards[a.card].name)==="南蛮入侵";
    if(starts){
      assert.ok(delta.some(e=>e.type==="play" && e.actor===a.actor && e.card===a.card));
      const shifted=a.actor!==owner && s.players[owner].life==="alive";
      const pause=t.stack.some(e=>e.kind==="mengSource");
      assert.equal(delta.some(e=>e.origin?.branchId==="source"),shifted && !pause);
      if(pause){assert.equal(t.prompt.title,"集智");checks.add("delayed-source")}
      if(a.actor===owner)checks.add("own-raid");
      if(s.players[owner].life==="dead")checks.add("dead-raid");
    }
    if(project(t).flags.includes("meng.taken"))checks.add("taken-in-flight");
    if(t.mengLedger.some(f=>f.startsWith("meng.hit."))){
      assert.ok(raid || starts);
      const hits=delta.filter(e=>e.type==="damage" && e.source===owner && e.actor!==owner);
      assert.ok(hits.length);
      for(const hit of hits)assert.ok(t.mengLedger.includes("meng.hit."+owner+"."+hit.actor));
      checks.add("shifted-damage");
    }
    if(delta.some(e=>e.type==="phase" && e.phase==="draw" && e.actor===owner) &&
      t.players[owner].hp===t.players[owner].maxHp){
      assert.notEqual(t.prompt?.title,"再起");
      checks.add("healthy");
    }
    const seen=perspective(t,(owner+1)%size);
    assert.ok(!("seed" in seen || "drawPile" in seen || "stack" in seen || "transfers" in seen || "mengLedger" in seen));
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
      assert.deepEqual(e.origin,mengCue(b).origin);
      assert.equal(e.name,mengCue(b).name);
      if(!resumed.has(b)){
        assert.deepEqual(restore(scenario,encode(m)).state,t);
        resumed.add(b);
      }
      if(b==="source"){
        assert.ok((starts && a.actor!==owner) || s.stack.some(r=>r.kind==="mengSource"));
        assert.ok(t.events.findLast(x=>x.type==="play" && scenario.cards[x.card].name==="南蛮入侵").seq<e.seq);
      }else if(b==="immune"){
        assert.ok(delta.some(x=>x.type==="immune" && x.actor===owner && scenario.cards[x.card].name==="南蛮入侵"));
        assert.ok(!delta.some(x=>x.type==="damage" && x.actor===owner));
      }else{
        assert.equal(q.title,"再起");
        const p=s.players[owner],n=p.maxHp-p.hp;
        const ids=delta.filter(x=>x.type==="reveal" && x.actor===owner).map(x=>x.card);
        assert.equal(ids.length,n);
        assert.deepEqual(ids.slice(0,s.drawPile.length),s.drawPile.slice(-n).reverse());
        const hearts=ids.filter(id=>scenario.cards[id].suit==="♥"),gain=ids.filter(id=>!hearts.includes(id));
        assert.equal(b,!hearts.length?"gain":!gain.length?"heal":"mixed");
        assert.equal(t.players[owner].hp,p.hp+hearts.length);
        assert.deepEqual(t.players[owner].hand,[...p.hand,...gain]);
        for(const id of hearts){
          const path=t.transfers.filter(m=>m.id===id);
          assert.deepEqual(path.slice(0,2).map(m=>[m.src,m.dst]),[[0,2],[2,1]]);
          if(!t.discardPile.includes(id)){
            assert.ok(delta.some(x=>x.type==="shuffle") && path[2].src===1 && path[2].dst===0);
            checks.add("heart-reshuffled");
          }
        }
        assert.ok(!delta.some(x=>x.type==="draw" && x.actor===owner));
      }
      events.push({at:t.revision,seq:e.seq,...e.origin});
    }
  }
  assert.deepEqual(restore(scenario,encode(m)).state,m.state);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-1462-guozhan";
  assert.throws(()=>project(wrong));
  const save=JSON.parse(encode(m));
  save.scenario="old";
  assert.throws(()=>restore(scenario,JSON.stringify(save)));

  return {seed,size,variant,owner,lord:owner===m.state.first,steps:m.state.revision,result:m.state.result,
    save:hash(encode(m)),rejected,checks:[...checks],events,trace};
}
function verify(seed,size,variant=1){
  const {trace,...result}=play(seed,size,variant);
  const root=".nsh/h1462/",file=root+size+"-"+seed+"-"+variant+".trace.ndjson";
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
    if(b==="source" || b==="immune")next.flags=next.flags.filter(f=>f!=="meng."+b);
    else if(b==="heal")next.people[result.owner].hp--;
    else if(b==="gain")next.transfers=next.transfers.filter(m=>m.src!==2 || m.dst!==3+4*result.owner);
    else next.flags=next.flags.filter(f=>f!=="meng.reveal");
    assert.throws(()=>{authorize(prior,action);certify(prior,next,action)},b);
    const moves=trace.moves.slice(0,i);
    moves.push({action,next});
    lean(JSON.stringify({...trace,moves})+"\n",i);
    bad.push({branch:b,at:e.at});
  }
  const decline=trace.moves.findIndex((m,i)=>i && trace.moves[i-1].next.flags.includes("meng.offer") && m.action.choice===1);
  if(decline>0){
    const {action,next}=structuredClone(trace.moves[decline]);
    action.choice=0;
    assert.throws(()=>certify(trace.moves[decline-1].next,next,action),/replacement draw/);
    lean(JSON.stringify({...trace,moves:[...trace.moves.slice(0,decline),{action,next}]})+"\n",decline);
    bad.push({branch:"decline",at:decline+1});
  }
  const i=trace.moves.findIndex(m=>m.next.flags.some(f=>f.startsWith("meng.hit.")));
  if(i>0){
    const {action,next}=structuredClone(trace.moves[i]);
    next.flags=next.flags.map(f=>f.startsWith("meng.hit.")?"meng.hit."+((result.owner+1)%size)+"."+f.split(".")[3]:f);
    assert.throws(()=>certify(trace.moves[i-1].next,next,action),/raid damage/);
    lean(JSON.stringify({...trace,moves:[...trace.moves.slice(0,i),{action,next}]})+"\n",i);
    bad.push({branch:"damage-source",at:i+1});
  }
  console.log(size,seed,result.steps,result.result,result.checks);
  return {...result,traceHash:hash(data),bad};
}
const games=[[1,8],[11,8],[6,8],[11,5],[12,5],[2,5],[12,8],[3,8,0]].map(args=>verify(...args));
for(const check of ["healthy","normal-draw","shifted-damage","taken-in-flight","own-raid","dead-raid",
  "delayed-source","raid-restore","heart-reshuffled","raid-counter","raid-reply","declined-live"])
  assert.ok(games.some(g=>g.checks.includes(check)),check);
for(const g of games.slice(0,2)){
  for(const b of ["source","immune","gain","heal","mixed","damage-source"])assert.ok(g.bad.some(x=>x.branch===b),b);
}
assert.ok(games[1].lord && !games[0].lord);
writeFileSync(".nsh/h1462/results.json",JSON.stringify({versionKey:key1462,games},null,2)+"\n");
