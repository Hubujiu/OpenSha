import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {identity} from "../../.nsh/h1097/standard/identity.ts";
import {sealScenario} from "../../.nsh/h1097/engine/ruleset/pack.ts";
import {perspective,checkState,chooseBotAction} from "../../.nsh/h1097/engine/index.ts";
import {submit,newMatch,encode,restore,trySubmit} from "../../.nsh/h1097/engine/match.ts";
import {command,project,certify,authorize} from "../../.nsh/h1097/engine/kernel.ts";
import {wolong,key1097,wolongCue} from "../../engine/abilities/msgs-1097.ts";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const e3=process.argv[2]?await import(pathToFileURL(resolve(process.argv[2],"ui/hero-voice.ts")).href):null;
const hash=s=>createHash("sha256").update(s).digest("hex");
function decide(v,variant){
  const a=v.actions,q=v.prompt;
  if(q.kind==="draft"){
    const i=v.candidates.findIndex(p=>p.versionKey===key1097);
    return a.find(x=>x.index===(i>=0?i:0));
  }
  const owner=v.players.find(p=>p.general?.versionKey===key1097)?.seat;
  if(q.kind==="pick"){
    if(q.title==="八卦阵" && q.actor===owner)return a[variant===0?1:0];
    if(q.title.startsWith("火攻 · 弃置") && q.actor===owner)return variant===0?a.at(-1):a[0];
    if(q.title.startsWith("鬼才") && variant===2)return a[0];
  }
  if(q.kind==="play"){
    const act=name=>a.find(x=>x.type==="play" && (x.as??v.scenario.cards[x.card].name)===name);
    if(owner===v.viewer){
      const armor=a.find(x=>x.type==="play" && !x.as && v.scenario.cards[x.card].effect.slot==="armor");
      if(variant===2 && armor)return armor;
      const fire=a.find(x=>x.type==="play" && x.as==="火攻" && x.target!==owner);
      if(fire)return fire;
    }else{
      const slash=a.find(x=>x.type==="play" && ["杀","火杀","雷杀"].includes(x.as??v.scenario.cards[x.card].name) && x.target===owner);
      const priority=act("青釭剑")??slash??act("万箭齐发");
      if(priority)return priority;
    }
  }
  if(q.kind==="counter"){
    const pass=a.find(x=>x.type==="pass");
    if(q.actor===owner && variant!==0 && (q.use.actor!==owner || q.cancelled))
      return a.find(x=>x.as==="无懈可击")??pass;
    return variant===2 && q.actor!==owner?chooseBotAction(v):pass;
  }
  return chooseBotAction(v);
}
function play(seed,size,variant){
  const base=identity(size),pool=base.identity.generals.slice(0,size*3-1);
  const scenario=sealScenario({...base,id:"h1097-identity-41784-"+size,identity:{roles:base.identity.roles,generals:[...pool,wolong]}});
  const speech=e3?.pilotSpeech();
  speech?.reset(scenario.id,0);

  let m=newMatch(scenario,seed),owner;
  const resumed=new Set(),checks=new Set();
  let rejected=0;
  const events=[],trace={initial:project(m.state),moves:[]};
  while(!m.state.result){
    const s=m.state,q=s.prompt,v=perspective(s,q.actor),a=decide(v,variant);
    if(s.revision>1500)throw Error("unfinished");
    if(q.kind==="draft" && v.candidates[a.index].versionKey===key1097)owner=q.actor;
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
      for(const name of ["火计","看破","八阵"])reject({type:"activate",actor:owner,at:s.revision,name});
    }
    if(q.kind==="pick"){
      reject({...a,index:q.options.length});
      const other=perspective(s,(q.actor+1)%size);
      assert.deepEqual(other.prompt.options,[]);
      assert.deepEqual(other.actions,[]);
      assert.ok(v.prompt.options.every(o=>!("steps" in o)));

      if(/^(八卦阵|火攻|鬼才)/.test(q.title) && !resumed.has(q.title)){
        const restored=restore(scenario,encode(m)).state;
        assert.deepEqual(perspective(restored,q.actor),v);
        assert.deepEqual(perspective(restored,(q.actor+1)%size),other);
        resumed.add(q.title);
      }
      if(q.title==="八卦阵" && q.actor===owner && s.players[owner].equipment.armor==null){
        assert.ok(!q.options[0].steps[0].judge.attack.ignoreArmor);
        const fork=submit(m,v.actions[1]).state;
        assert.ok(!fork.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-1098"));
        checks.add("skip-armor");
      }
    }
    const p=s.players[owner];
    if(!s.draft && q.actor===owner && (q.kind==="play" || q.kind==="counter")){
      const fire=q.kind==="play",face=fire?"火攻":"无懈可击";
      for(const x of v.actions.filter(x=>x.as===face)){
        assert.ok(p.hand.includes(x.card));
        assert.equal(["♥","♦"].includes(scenario.cards[x.card].suit),fire);
        if(fire)assert.ok(s.players[x.target].hand.some(id=>id!==x.card));
      }
      const wrong=p.hand.find(id=>["♥","♦"].includes(scenario.cards[id].suit)!==fire);
      const cast=id=>({actor:owner,at:s.revision,card:id,as:face,...(fire?{type:"play",target:(owner+1)%size}:{type:"respond"})});
      if(wrong!=null){reject(cast(wrong));checks.add("wrong-"+face)}
      for(const id of Object.values(p.equipment)){reject(cast(id));checks.add("equipment-"+face)}
      if(fire && v.actions.some(x=>x.as===face)){
        const end=v.actions.find(x=>x.type==="end");
        assert.ok(end);
        const skip=submit(m,end).state;
        assert.ok(!skip.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-1101"));
        checks.add("skip-fire");
        const legal=v.actions.find(x=>x.as===face);
        reject({...legal,target:size});
        if(p.hand.length===1){reject({...legal,target:owner});checks.add("last-card")}
      }
      if(!fire && v.actions.some(x=>x.as===face)){
        const fork=submit(m,v.actions.find(x=>x.type==="pass")).state;
        assert.ok(!fork.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-1102"));
        checks.add("pass-counter");
      }
    }
    m=submit(m,a);
    assert.equal(JSON.stringify(s),before);
    const t=m.state;
    checkState(t);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(t)});
    if(t.draft)continue;
    assert.deepEqual(t.players[owner].general,wolong);
    assert.equal(t.players[owner].maxHp,3+Number(owner===t.first && size>=5));
    const delta=t.events.filter(e=>e.seq>s.sequence);
    if(q.title==="八卦阵" && q.actor===owner){
      if(p.equipment.armor!=null){
        assert.ok(!delta.some(e=>e.origin?.skillId==="sk-1098"));
        checks.add("physical-armor");
      }else if(a.index===1)checks.add("declined-live");
    }
    if(s.wolongJudge && q.title?.startsWith("鬼才") && q.options[a.index].card!=null)
      {
        const id=q.options[a.index].card;
        assert.ok(delta.some(x=>x.type==="skill" && x.actor===q.actor && x.name==="鬼才"));
        assert.ok(t.transfers.some(x=>x.src===3+4*q.actor && x.dst===2 && x.id===id));
        if(!t.wolongJudge)assert.ok(delta.some(x=>x.type==="judge" && x.actor===owner && x.card===id));
        checks.add("retrial");
      }
    if(q.title==="火攻 · 展示手牌" && q.options[0].steps[0].source===owner){
      const id=q.options[a.index].card;
      assert.ok(delta.some(x=>x.type==="reveal" && x.actor===q.actor && x.card===id));
      if(t.prompt?.title?.startsWith("火攻 · 弃置 ")){
        assert.equal(t.prompt.title.slice(-1),scenario.cards[id].suit);
        for(const o of t.prompt.options)if(o.card!=null){
          assert.ok(t.players[owner].hand.includes(o.card));
          assert.equal(scenario.cards[o.card].suit,scenario.cards[id].suit);
        }
      }else checks.add("no-match");
    }
    if(q.actor===owner && q.title?.startsWith("火攻 · 弃置 ")){
      const cause=q.options[0].steps.find(x=>x.kind==="damage");
      const converted=scenario.cards[cause.card].name!=="火攻";
      const card=q.options[a.index].card;
      if(card==null){
        assert.ok(!delta.some(x=>x.type==="damage" && x.source===owner));
        assert.deepEqual(t.players[owner].hand,p.hand);
        if(converted)checks.add("decline-cost");
      }
      else{
        assert.equal(scenario.cards[card].suit,q.title.slice(-1));
        assert.ok(t.transfers.some(x=>x.id===card && x.src===3+4*owner && x.dst===1));
        if(converted && delta.some(e=>e.type==="damage" && e.nature==="fire" && e.source===owner && e.actor===cause.target))checks.add("burn");
      }
    }
    if(q.kind==="counter" && q.actor===owner && a.as==="无懈可击"){
      if(delta.some(e=>e.type==="cancel" && e.card===q.use.card))checks.add("cancelled");
      if(q.chain?.length)checks.add("counter-chain");
      if(t.resolving.includes(a.card)){
        assert.ok(t.receipts.some(x=>x.id===a.card && x.kind===3));
        if(!checks.has("chain-restore"))assert.deepEqual(restore(scenario,encode(m)).state,t);
        checks.add("chain-restore");
      }
    }
    if(t.prompt?.kind==="evade" && t.prompt.actor===owner && t.prompt.attack.ignoreArmor && t.players[owner].equipment.armor==null){
      assert.equal(scenario.cards[t.players[t.prompt.attack.source].equipment.weapon].name,"青釭剑");
      assert.ok(!delta.some(e=>e.origin?.skillId==="sk-1098"));
      checks.add("bypass");
    }
    const seen=perspective(t,(owner+1)%size);
    assert.ok(!("seed" in seen || "drawPile" in seen || "stack" in seen || "transfers" in seen || "wolongLedger" in seen || "wolongJudge" in seen));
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
      assert.deepEqual(e.origin,wolongCue(b).origin);
      assert.equal(e.name,wolongCue(b).name);
      if(!resumed.has(b)){
        assert.deepEqual(restore(scenario,encode(m)).state,t);
        resumed.add(b);
      }
      if(b==="red" || b==="black"){
        const judge=delta.find(x=>x.type==="judge" && x.name==="八卦阵" && x.actor===owner);
        assert.ok(judge && p.equipment.armor==null);
        assert.equal(["♥","♦"].includes(scenario.cards[judge.card].suit),b==="red");
        assert.ok(t.transfers.some(x=>x.id===judge.card && x.src===2 && x.dst===1));
        if(b==="red" && !delta.some(x=>x.type==="damage" && x.actor===owner))checks.add("evaded");
        if(b==="black" && t.prompt?.kind==="evade" && t.prompt.actor===owner)checks.add("fallback");
      }else{
        const fire=b==="fire";
        assert.equal(q.kind,fire?"play":"counter");
        assert.equal(a.as,fire?"火攻":"无懈可击");
        assert.ok(p.hand.includes(a.card));
        assert.ok(t.transfers.some(x=>x.id===a.card && x.src===3+4*owner && x.dst===2));
        assert.ok(delta.some(x=>x.actor===owner && x.type===(fire?"play":"respond") && x.as===a.as));
      }
      events.push({at:t.revision,seq:e.seq,...e.origin});
    }
  }
  assert.deepEqual(restore(scenario,encode(m)).state,m.state);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-1097-guozhan";
  assert.throws(()=>project(wrong));
  const save=JSON.parse(encode(m));
  save.scenario="old";
  assert.throws(()=>restore(scenario,JSON.stringify(save)));

  return {seed,size,variant,owner,lord:owner===m.state.first,steps:m.state.revision,result:m.state.result,
    save:hash(encode(m)),rejected,checks:[...checks],events,trace};
}
function verify(seed,size,variant=1){
  const {trace,...result}=play(seed,size,variant);
  const root=".nsh/h1097/",file=root+size+"-"+seed+"-"+variant+".trace.ndjson";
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
    if(b==="red" || b==="black")next.flags=next.flags.map(f=>f==="wl."+b?(b==="red"?"wl.black":"wl.red"):f);
    else next.transfers=next.transfers.filter(m=>m.id!==action.costs[0]);
    assert.throws(()=>{authorize(prior,action);certify(prior,next,action)},b);
    const moves=trace.moves.slice(0,i);
    moves.push({action,next});
    lean(JSON.stringify({...trace,moves})+"\n",i);
    bad.push({branch:b,at:e.at});
  }
  for(const phase of ["offer","match"]){
    const i=trace.moves.findIndex((m,n)=>n && trace.moves[n-1].next.flags.includes("wl."+phase));
    if(i<1)continue;
    const {action,next}=structuredClone(trace.moves[i]);
    if(phase==="offer")action.choice=1-action.choice;
    else if(action.choice===trace.moves[i-1].next.count-1)action.choice=0;
    else next.transfers=next.transfers.filter(m=>m.src!==3+4*result.owner || m.dst!==1);
    assert.throws(()=>certify(trace.moves[i-1].next,next,action));
    lean(JSON.stringify({...trace,moves:[...trace.moves.slice(0,i),{action,next}]})+"\n",i);
    bad.push({branch:phase,at:i+1});
  }
  const shown=trace.moves.findIndex(m=>m.next.flags.includes("wl.match"));
  if(shown>0){
    const {action,next}=structuredClone(trace.moves[shown]);
    next.flags=next.flags.filter(f=>!f.startsWith("wl.suit."));
    assert.throws(()=>certify(trace.moves[shown-1].next,next,action),/shown suit/);
    lean(JSON.stringify({...trace,moves:[...trace.moves.slice(0,shown),{action,next}]})+"\n",shown);
    bad.push({branch:"shown",at:shown+1});
  }
  for(const name of ["火攻","无懈可击"]){
    const i=trace.moves.findIndex((m,n)=>n && m.action.name===name && m.action.actor===result.owner &&
      trace.moves[n-1].next.people[result.owner].hand.some(id=>["♥","♦"].includes(identity(size).cards[id].suit)!==(name==="火攻")));
    if(i<1)continue;
    const prior=trace.moves[i-1].next,{action,next}=structuredClone(trace.moves[i]);
    action.costs=[prior.people[result.owner].hand.find(id=>["♥","♦"].includes(identity(size).cards[id].suit)!==(name==="火攻"))];
    assert.throws(()=>authorize(prior,action));
    lean(JSON.stringify({...trace,moves:[...trace.moves.slice(0,i),{action,next}]})+"\n",i);
    bad.push({branch:"wrong-"+name,at:i+1});
  }
  console.log(size,seed,result.steps,result.result,result.checks);
  return {...result,traceHash:hash(data),bad};
}
const games=[[1,8,2],[3,8,2],[6,8,2],[5,8,0],[14,8,1],[4,8,1]].map(args=>verify(...args));
for(const branch of ["red","black","fire","counter","offer","match","shown","wrong-火攻","wrong-无懈可击"])
  assert.ok(games.some(g=>g.bad.some(e=>e.branch===branch)),branch);
for(const check of ["pass-counter","skip-armor","skip-fire","evaded","fallback","retrial","counter-chain","chain-restore",
  "cancelled","burn","physical-armor","bypass","no-match","declined-live","decline-cost","equipment-火攻","equipment-无懈可击"])
  assert.ok(games.some(g=>g.checks.includes(check)),check);
assert.ok(games.some(g=>g.lord) && games.some(g=>!g.lord));
writeFileSync(".nsh/h1097/results.json",JSON.stringify({versionKey:key1097,games},null,2)+"\n");
