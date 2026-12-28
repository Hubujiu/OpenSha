import {renKey,renSeeds,renDecision,renPrefixes,checkRen,rejectRen} from "./ranked-ren.mjs";
// Private double projection: the team ledger and the shared skill validators
// must accept the same sequence of real commands. Never ship these traces.
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFileSync,mkdirSync,readFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,encode,restore,submit,checkState,perspective,trySubmit} from "../engine/index.ts";
import {rankedFrame,command} from "../engine/kernel.ts";
import {contestFrame} from "../engine/contest/check.ts";
import {rankedEntries,rankedPairs} from "../standard/ranked.ts";
import {distance,threatens} from "../engine/rules.ts";
import {decide07 as wuBot} from "../tests/h207.ts";
import {decide as decideH4} from "../tests/h4.ts";
import {decide07} from "../tests/h207.ts";
import {decideThird} from "../tests/h3-third.ts";
import {giftDecision} from "../tests/gifts.ts";
import {maoKey,decideMao,maoPrefixRuns,checkMao} from "./ranked-mao.mjs";
import {chenKey,chenSeeds,decideChen,checkChen,verifyChenHost,chenPrefixes} from "./ranked-chen.mjs";
import {caoXiuKey,caoXiuSeeds,decideCaoXiu,checkCaoXiu,verifyCaoXiuHost,caoXiuPrefixes} from "./ranked-caoxiu.mjs";
import {sunLiuKey,sunLiuSeeds,decideSunLiu,checkSunLiu,verifySunLiuHost,sunLiuPrefixes} from "./ranked-sunliu.mjs";
import {guohuaiKey,guohuaiSeeds,decideGuohuai,checkGuohuai,verifyGuohuaiHost,guohuaiPrefixRuns} from "./ranked-guohuai.mjs";
import {xiKey,decideXi,xiPrefixRuns,checkXi,verifyXiHost} from "./ranked-xi.mjs";
import {duKey,decideDu,duPrefixRuns,checkDu,verifyDuHost} from "./ranked-du.mjs";
import {zhongKey,decideZhong,zhongPrefixRuns,checkZhong,verifyZhongHost} from "./ranked-zhong.mjs";
import {brothersKey,decideBrothers,brothersPrefixRuns,checkBrothers,verifyBrothersHost} from "./ranked-brothers.mjs";
import {dengKey,decideDeng,dengPrefixRuns,checkDeng} from "./ranked-deng.mjs";
import {caoDecision} from "../tests/cao-pilot.ts";
import {caiDecision} from "../tests/cai-pilot.ts";
import {guoDecision} from "../tests/guo-pilot.ts";
import {windowDecision} from "../tests/window-pilot.ts";
import {caiFrame} from "./ranked-cai.mjs";
import {sun,sunDecision} from "../tests/sun-pilot.ts";
import {spSunSeeds,sunPrefixes,checkSun,rejectSun} from "./ranked-sp-sun.mjs";
import {rankedDecision} from "../tests/ranked-pilot.ts";
import {negativeReplays} from "./negative-replays.mjs";

import {pilotSpeech} from "../ui/hero-voice.ts";
import {rankedVoices} from "../ui/ranked-voice.ts";
import {evidence} from "./ranked-evidence.mjs";
import {branchRuns} from "./ranked-branches.mjs";

const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const stateHash=g=>sha(JSON.stringify(g));

const s12Runs=new Map([
  [renKey,{seed:renSeeds[0],extraSeeds:renSeeds.slice(1),decide:renDecision}],
  [sun,{seed:spSunSeeds[0],extraSeeds:spSunSeeds.slice(1),decide:sunDecision}],
  [chenKey,{seed:chenSeeds[0],extraSeeds:chenSeeds.slice(1),decide:decideChen}],
  [caoXiuKey,{seed:caoXiuSeeds[0],extraSeeds:caoXiuSeeds.slice(1),decide:decideCaoXiu}],
  [sunLiuKey,{seed:sunLiuSeeds[0],extraSeeds:sunLiuSeeds.slice(1),decide:decideSunLiu}],
  [guohuaiKey,{seed:guohuaiSeeds[0],extraSeeds:guohuaiSeeds.slice(1),decide:decideGuohuai}],
  [xiKey,{seed:91,extraSeeds:[58],decide:decideXi}],
  [duKey,{seed:31,extraSeeds:[38,27],decide:decideDu}],
  [zhongKey,{seed:1,extraSeeds:[4],decide:decideZhong}],
  [brothersKey,{seed:5,extraSeeds:[1,4],decide:decideBrothers}],
  [dengKey,{seed:9,extraSeeds:[1,4],decide:decideDeng}],
  [maoKey,{seed:5,extraSeeds:[1],decide:decideMao}],
  ["msgs-2153-classic",{seed:5,decide:g=>decideH4(g,"msgs-2153-classic",g.seed===17?1:0),extraSeeds:[17]}],
  ["msgs-1065-classic",{seed:37,decide:g=>decideH4(g,"msgs-1065-classic",0),extraSeeds:[22]}],
  ["msgs-2048-classic",{seed:0,decide:g=>decideH4(g,"msgs-2048-classic",0),extraSeeds:[20]}],
  ["msgs-3998-classic",{seed:0,decide:g=>decideThird(g,"msgs-3998-classic",0),extraSeeds:[4]}],
  ["msgs-3807-classic",{seed:17,decide:caiDecision}],
  ["msgs-12409-classic",{seed:4,decide:windowDecision}],
  ["msgs-17464-classic",{seed:4,decide:guoDecision}],
]);

const liKey="msgs-3990-classic";
// Read only each current actor's legal choices. Discovery actually plays each
// bounded candidate; no hardcoded success seeds or forged histories.
function discoverLi(scenario){
  const found=[];let tried=0,decline;
  for(const seed of [5,...Array.from({length:128},(_,i)=>i).filter(i=>i!==5)]){
    let m=newMatch(scenario,seed);
    if(!m.state.draft.pool.flat().some(h=>h.versionKey===liKey))continue;
    tried++;
    const branches=new Set();
    while(m.state.prompt && m.state.revision<1000){
      const g=m.state,view=perspective(g,g.prompt.actor);
      if(!decline && branches.size>0 && view.prompt?.kind==="pick" && view.prompt.title==="推锋 · 置牌"){
        const index=view.prompt.options.findIndex(o=>o.label==="放弃");
        if(index>=0){
          const a=view.actions[index],pass=submit(m,a);
          assert.ok(!pass.state.events.some(e=>e.seq>g.sequence&&e.origin?.versionKey===liKey&&e.origin.branchId==="store"));
          decline={seed,inputs:pass.moves};
        }
      }
      m=submit(m,decideThird(g,liKey,0));
      for(const e of m.state.events)if(e.seq>g.sequence && e.origin?.versionKey===liKey)branches.add(e.origin.branchId);
    }
    const seat=m.state.players.findIndex(p=>p.general?.versionKey===liKey);
    if(seat<0 || m.state.result===null || !branches.has("store") || !branches.has("release"))continue;
    const result=m.state.result==="draw"?"draw":m.state.winners.includes(seat)?"win":"loss";
    if(!found.some(r=>r.result===result))found.push({seed,result});
    if(found.some(r=>r.result==="win")&&found.some(r=>r.result==="loss")&&decline)break;
  }
  assert.ok(found.some(r=>r.result==="win")&&found.some(r=>r.result==="loss"),"Li Tong requires actual positive win and loss games with both branches");
  assert.ok(decline,"Li Tong needs a real decline after an earlier skill event");
  const first=found.find(r=>r.result==="win"),second=found.find(r=>r.result==="loss");
  console.log(liKey,"deterministic discovery",tried,"actual selected runs",first.seed,second.seed,"decline",decline.seed);
  return {seed:first.seed,extraSeeds:[second.seed],decline,decide:g=>decideThird(g,liKey,0)};
}
function checkFeng(g,t,e){
  const a=e.actor,zone=43+a,hand=3+4*a,gear=4+4*a;
  if(e.origin.branchId==="store"){
    assert.equal(g.prompt?.kind,"pick");assert.equal(g.prompt.actor,a);
    const deposited=t.transfers.filter(m=>m.dst===zone);
    assert.ok(deposited.length>0);
    for(const m of deposited){
      const i=t.transfers.indexOf(m);
      assert.equal(m.src,2);
      assert.ok(t.transfers.slice(0,i).some(x=>x.id===m.id&&(x.src===hand||x.src===gear)&&x.dst===2));
    }
  }else if(e.origin.branchId==="release"){
    const removed=t.transfers.filter(m=>m.src===zone&&m.dst===1);
    assert.ok(removed.length>0);
    assert.ok(t.transfers.filter(m=>m.src===0&&m.dst===hand).length>=Math.min(2*removed.length,g.drawPile.length));
    if(t.turn.seat===a&&t.players[a].life==="alive")assert.equal(t.turn.flags.filter(f=>f==="feng/3990").length,removed.length);
  }else throw Error("Unknown Li Tong branch");
}

const miKey="msgs-2762-classic",miAid=miKey+"/sk-2772";
function miDecision(g){return giftDecision(g,miKey,g.seed%2);}
function checkMi(g,t,e,action){
  const a=e.actor,p=t.players[a],hand=3+4*a,gear=4+4*a;
  if(e.origin.skillId==="sk-2773"){
    assert.ok(g.draft&&!t.draft);
    assert.equal(p.maxHp,3);
    assert.equal(p.role,undefined);
    const extra=t.transfers.slice(17,17+p.maxHp);
    assert.deepEqual(extra.map(m=>[m.src,m.dst]),Array.from({length:p.maxHp},()=>[0,hand]));
    return ["opening"];
  }
  assert.equal(e.origin.skillId,"sk-2772");assert.equal(g.prompt?.kind,"pick");
  assert.equal(g.prompt.actor,a);assert.equal(g.prompt.title,"资援 · 交给");assert.equal(action.type,"choose");
  const target=g.prompt.options[action.index].target;assert.ok(Number.isInteger(target)&&target!==a);
  const q=g.players[target],paid=t.transfers.filter(m=>m.dst===3+4*target&&(m.src===hand||m.src===gear));
  assert.ok(paid.length>0&&new Set(paid.map(m=>m.id)).size===paid.length);
  assert.equal(paid.reduce((n,m)=>n+g.scenario.cards[m.id].rank,0),13);
  assert.equal(t.players[target].hp,Math.min(q.hp+1,q.maxHp));
  assert.ok(!g.turn.flags.includes(miAid));assert.equal(t.turn.flags.filter(f=>f===miAid).length,1);
  return [q.hp<q.maxHp?"heal":"capped",...(paid.some(m=>m.src===gear)?["gear"]:[])];
}
// Actual bounded candidate search; no borrowed identity seed or fabricated receipt.
function discoverMi(scenario){
  const required=["win","loss","heal","capped","gear"],covered=new Set(),found=[];let decline,tried=0;
  for(const seed of [5,...Array.from({length:192},(_,i)=>i).filter(i=>i!==5)]){
    let m=newMatch(scenario,seed);
    if(!m.state.draft.pool.flat().some(h=>h.versionKey===miKey))continue;
    tried++;
    const observed=new Set(),skills=new Set();let openings=0;
    while(m.state.prompt && m.state.revision<1000){
      const g=m.state,v=perspective(g,g.prompt.actor);
      if(!decline && openings===1 && v.prompt?.kind==="pick" && v.prompt.title.startsWith("资援")){
        const i=v.prompt.options.findIndex(o=>o.label==="放弃");
        if(i>=0){
          const back=submit(m,v.actions[i]);
          assert.equal(back.state.sequence,g.sequence);
          assert.deepEqual(back.state.transfers,[]);assert.deepEqual(back.state.turn.flags,g.turn.flags);
          decline={seed,inputs:back.moves};
        }
      }
      const action=miDecision(g);m=submit(m,action);
      for(const e of m.state.events)if(e.seq>g.sequence&&e.origin?.versionKey===miKey){
        skills.add(e.origin.skillId);if(e.origin.skillId==="sk-2773")openings++;
        for(const branch of checkMi(g,m.state,e,action))observed.add(branch);
      }
    }
    const seat=m.state.players.findIndex(p=>p.general?.versionKey===miKey);
    if(seat<0||m.state.result===null||skills.size!==2)continue;
    assert.equal(openings,1);
    const result=m.state.result==="draw"?"draw":m.state.winners.includes(seat)?"win":"loss";
    observed.add(result);
    if(required.some(x=>observed.has(x)&&!covered.has(x))){
      found.push({seed,result});for(const x of observed)covered.add(x);
    }
    if(required.every(x=>covered.has(x))&&decline)break;
  }
  assert.ok(required.every(x=>covered.has(x)),"Mi Zhu requires actual win/loss, wounded/full receipt, and equipment payment");
  assert.ok(decline,"Mi Zhu requires actual silent cancellation");
  const first=found.find(r=>r.result==="win");
  console.log(miKey,"deterministic discovery",tried,"selected seeds",found.map(r=>r.seed),"decline",decline.seed);
  return {seed:first.seed,extraSeeds:found.filter(r=>r!==first).map(r=>r.seed),decline,decide:miDecision};
}

const wuVersion="msgs-13406-classic",wuSkill=wuVersion+"/sk-13408";
const slashFace=name=>["杀","火杀","雷杀"].includes(name);
function wuDecision(g){
  const v=perspective(g,g.prompt.actor);
  if(v.prompt?.kind==="play"&&v.players[v.viewer].general?.versionKey===wuVersion){
    const choices=v.actions.filter(a=>a.type==="play"&&a.target!=null&&slashFace(a.as??v.scenario.cards[a.card].name)&&
      v.players[a.target].team!==v.players[v.viewer].team);
    if(choices.length)return choices.find(a=>!threatens(g,g.players[v.viewer],a.target))??choices[0];
  }
  return wuBot(g,wuVersion);
}
// Audit only the observed direct Slash window; forced or chained combinations
// retain a separate review requirement. Seed search never fabricates states.
function discoverWu(scenario){
  const found=[],prefixes=[],coverage=new Set();let tried=0;
  for(const seed of [5,...Array.from({length:192},(_,i)=>i).filter(i=>i!==5)]){
    let m=newMatch(scenario,seed);
    if(!m.state.draft.pool.flat().some(h=>h.versionKey===wuVersion))continue;
    tried++;
    let emitted=false,directFirst=false;
    while(m.state.prompt&&m.state.revision<1000){
      const g=m.state,a=wuDecision(g);m=submit(m,a);
      const t=m.state,fresh=t.events.filter(e=>e.seq>g.sequence);
      const cue=fresh.find(e=>e.origin?.versionKey===wuVersion&&e.origin.skillId==="sk-13408");
      if(!cue)continue;
      emitted=true;
      const actor=cue.actor;
      if(a.type!=="play"||a.actor!==actor||a.target==null||!slashFace(a.as??g.scenario.cards[a.card].name))continue;
      const target=a.target,count=g.turn.flags.filter(x=>x===wuSkill).length;
      assert.ok(count<2);
      if(t.turn.number===g.turn.number){
        assert.equal(t.turn.flags.filter(x=>x===wuSkill).length,count+1);
        if(count===0)directFirst=true;
      }
      if(!coverage.has("remote")&&!threatens(g,g.players[actor],target)&&t.result===null){
        prefixes.push({seed,inputs:m.moves});coverage.add("remote");
      }
      if(count===0&&!coverage.has("first")&&t.result===null){
        const dodges=g.players[target].hand.filter(id=>g.scenario.cards[id].name==="闪");
        if(dodges.length&&fresh.some(e=>e.type==="damage"&&e.actor===target)&&
           dodges.some(id=>t.players[target].hand.includes(id))&&t.prompt?.kind!=="evade"){
          prefixes.push({seed,inputs:m.moves});coverage.add("first");
        }
      }
      if(count===1&&!coverage.has("second")&&t.prompt?.kind==="evade"&&t.prompt.actor===target){
        const v=perspective(t,target),dodge=v.actions.find(a=>a.type==="respond"),pass=v.actions.find(a=>a.type==="pass");
        if(dodge&&pass){
          const loaded=restore(scenario,encode(m));assert.deepEqual(loaded.state,t);
          const guard=submit(loaded,dodge),hit=submit(m,pass);
          const damage=hit.state.events.some(e=>e.seq>t.sequence&&e.type==="damage"&&e.actor===target&&e.amount===2);
          if(guard.state.players[target].hp===t.players[target].hp&&damage&&guard.state.result===null&&hit.state.result===null){
            prefixes.push({seed,inputs:guard.moves},{seed,inputs:hit.moves});coverage.add("second");
          }
        }
      }
    }
    const seat=m.state.players.findIndex(p=>p.general?.versionKey===wuVersion);
    if(seat<0||m.state.result===null||!emitted||!directFirst)continue;
    const result=m.state.result==="draw"?"draw":m.state.winners.includes(seat)?"win":"loss";
    if(!found.some(r=>r.result===result))found.push({seed,result});
    if(found.some(r=>r.result==="win")&&found.some(r=>r.result==="loss")&&coverage.size===3)break;
  }
  assert.ok(found.some(r=>r.result==="win")&&found.some(r=>r.result==="loss"),"Wu Ban requires real win and loss games");
  assert.deepEqual([...coverage].sort(),["first","remote","second"],"Wu Ban requires actual remote Slash, first unanswerable despite Dodge, and second Dodge/pass two damage");
  const first=found.find(r=>r.result==="win"),second=found.find(r=>r.result==="loss");
  console.log(wuVersion,"deterministic discovery",tried,"selected seeds",first.seed,second.seed,"prefix seeds",prefixes.map(p=>p.seed));
  return {seed:first.seed,extraSeeds:[second.seed],prefixes,decide:wuDecision};
}

// #54 migration, checked against actual transitions independently of the skill stream.
// Opening and result calls belong to the local viewer. Death is heard by every seat.
function checkLifecycle(g,t,view,observed,run){
  const versionKey=t.scenario.ranked.versionKey;
  const owner=t.players.find(p=>p.general?.versionKey===versionKey);
  const expected=[];
  for(const e of view.events.filter(e=>e.seq>g.sequence)){
    const kind=e.type==="selected" && g.draft && !t.draft?"intro":
      e.type==="death" && e.actor===owner?.seat?"death":
      e.type==="result"?(t.result==="draw"?"draw":t.winners.includes(owner.seat)?"win":"loss"):undefined;
    if(!kind){
      assert.equal(e.voiceOrigins,undefined);
      continue;
    }
    const address={kind,versionKey,sourceId:"hero",branchId:"base"};
    assert.deepEqual(e.voiceOrigins,[{actor:owner.seat,...address}]);
    const call={seq:e.seq,address,available:false};
    expected.push(call);
    const check=(v,event)=>{
      const probe=pilotSpeech();
      probe.reset(t.scenario.id,g.sequence);
      return probe.observe({...v,events:[event]},g.sequence);
    };
    const other=perspective(t,(owner.seat+1)%4);
    assert.deepEqual(check(other,other.events.find(x=>x.seq===e.seq)),kind==="death"?[call]:[]);
    const hidden=view.players.map(p=>p.seat===owner.seat?{...p,concealed:true}:p);
    assert.deepEqual(check({...view,players:hidden},e),[]);
    for(const change of [{versionKey:"msgs-16322-classic"},{sourceId:"printed"},{branchId:"wrong"}])
      assert.deepEqual(check(view,{...e,voiceOrigins:[{...e.voiceOrigins[0],...change}]}),[]);
    (run.lifecycle??=[]).push({revision:t.revision,seq:e.seq,actor:owner.seat,address,audio:"missing"});
  }
  assert.deepEqual(observed.filter(a=>a.address.kind!=="skill"),expected);
  if(t.draft)assert.deepEqual(observed,[]);
}

function trace(scenario,seed,inputs,run,onStep){
  let m=newMatch(scenario,seed);
  const versionKey=scenario.ranked.versionKey;
  const pool=m.state.draft.pool.map(row=>row.map(h=>h.versionKey??h.name));
  const game={mode:"pairs",ranked:{seed,versionKey,scenario:scenario.id,pool},initial:contestFrame(m.state),steps:[]};
  const record={game,initial:rankedFrame(m.state),moves:[]};
  if(versionKey==="msgs-3807-classic")record.cai=[];
  const historical={
    "msgs-3521-classic":g=>decide07(g,versionKey,1,0),
    "msgs-3525-classic":g=>decide07(g,versionKey),
    "msgs-2973-classic":g=>windowDecision(g,1),
    "msgs-3833-classic":caoDecision,
  };
  const decide=historical[versionKey]??s12Runs.get(versionKey)?.decide??rankedDecision;
  const seen=new Set();
  const stream=pilotSpeech(),ownerStream=pilotSpeech();
  ownerStream.reset(scenario.id,0);
  stream.reset(scenario.id,0);
  while(inputs?m.state.revision<inputs.length:m.state.prompt && m.state.revision<1000){
    const g=m.state;
    const action=inputs?inputs[g.revision]:decide(g);
    if(run && action.type==="activate" && action.name.startsWith("msgs-")){
      const before=JSON.stringify(g);
      for(const change of [{at:g.revision-1},{actor:(action.actor+1)%4},{name:"msgs-16322-classic/sk-16327"}]){
        const failed=trySubmit(m,{...action,...change});
        assert.equal(failed.accepted,false);
        assert.equal(failed.match,m);
        assert.equal(JSON.stringify(g),before);
      }
    }
    const previous=m;
    m=submit(m,action);
    checkState(m.state);
    const t=m.state;
    onStep?.(previous,m,action);
    if(versionKey===renKey)checkRen(g,t,action);
    if(versionKey===sun)checkSun(g,t,action);
    if(versionKey===dengKey)checkDeng(g,t,action);
    if(versionKey===brothersKey)checkBrothers(g,t,action);
    if(versionKey===zhongKey)checkZhong(g,t,action);
    if(versionKey===duKey)checkDu(g,t,action);
    if(versionKey===chenKey)checkChen(g,t,action);
    if(versionKey===caoXiuKey)checkCaoXiu(g,t,action);
    if(versionKey===sunLiuKey)checkSunLiu(g,t,action);
    if(versionKey===guohuaiKey)checkGuohuai(g,t,action);
    if(versionKey===xiKey)checkXi(g,t,action);
    if(run && t.lcTraps?.length){
      for(const p of t.players)if(p.general!==scenario.ranked){
        const view=perspective(t,p.seat);
        assert.equal(view.lcTraps,undefined);
        for(const {actor} of t.lcTraps){
          assert.equal(view.players[actor].fields,undefined);
          assert.equal(view.players[actor].fieldCount,t.players[actor].fields.length);
        }
      }
    }
    if(run && versionKey==="msgs-3521-classic" && g.draft && !t.draft){
      assert.equal(t.players[0].general.versionKey,versionKey);
      const before=stateHash(t),out=distance(t,0,2),back=distance(t,2,0);
      assert.deepEqual([out,back],[1,2]);
      assert.equal(stateHash(t),before);
      run.silentQuery={skill:"sk-3522",revision:t.revision,from:0,to:2,out,back};
    }
    record.cai?.push(caiFrame(g,t));
    game.steps.push({actor:action.actor,stamp:action.at,...(g.draft?{pick:action.index}:{}),
      moves:t.transfers,next:contestFrame(t)});
    record.moves.push({action:command(action),next:rankedFrame(t)});
    if(run && t.sequence>g.sequence){
      const viewer=perspective(t,0);
      const ownerView=perspective(t,t.players.find(p=>p.general?.versionKey===versionKey)?.seat??0);
      const calls=rankedVoices(viewer,g.sequence);
      const observed=stream.observe(viewer,g.sequence);
      const ownerCalls=ownerStream.observe(ownerView,g.sequence);
      checkLifecycle(g,t,ownerView,ownerCalls,run);
      assert.deepEqual(ownerCalls.filter(a=>a.address.kind==="skill"),observed.filter(a=>a.address.kind==="skill"));
      assert.deepEqual(ownerStream.observe(ownerView,g.sequence),[]);
      assert.equal(ownerStream.take(),undefined);
      assert.deepEqual(observed.filter(a=>a.address.kind==="skill"),calls.map(({seq,origin,available})=>({seq,address:{kind:"skill",...origin},available})));
      assert.deepEqual(stream.observe(viewer,g.sequence),[]);
      assert.equal(stream.take(),undefined);
      assert.deepEqual(calls.map(c=>c.seq),t.events.filter(e=>e.seq>g.sequence && e.origin).map(e=>e.seq));
      const failures=[];
      if(calls.length){
        const before=JSON.stringify(g);
        for(const change of [{at:g.revision-1},{actor:(action.actor+1)%4}]){
          const rejected=trySubmit(previous,{...action,...change});
          assert.equal(rejected.accepted,false);
          assert.equal(rejected.match,previous);
          assert.equal(JSON.stringify(g),before);
          failures.push({reason:"at" in change?"stale":"foreign actor",
            beforeSha256:sha(before),afterSha256:stateHash(rejected.match.state)});
        }
      }
      for(const {seq,actor,origin,available} of calls){
        const view=perspective(t,(actor+1)%4);
        const event=view.events.find(e=>e.seq===seq);
        assert.equal(event.origin.versionKey,versionKey);
        assert.deepEqual(rankedVoices({...view,events:[event]},g.sequence),[{seq,actor,origin,available}]);
        const hidden=view.players.map(p=>p.seat===actor?{...p,concealed:true}:p);
        assert.deepEqual(rankedVoices({...view,players:hidden,events:[event]},g.sequence),[]);
        for(const change of [{versionKey:"msgs-16322-classic"},{sourceId:"borrowed"},{skillId:"sk-16327"}]){
          const fake={...event,origin:{...origin,...change}};
          assert.deepEqual(rankedVoices({...view,events:[fake]},g.sequence),[]);
        }
        assert.equal(available,false,"Approved audio requires new playback review");
        run.events.push({seq,revision:t.revision,actor,origin,audio:"missing"});
        (run.rejections??=[]).push({seq,skillId:origin.skillId,branchId:origin.branchId,failures});
      }
      if(calls.length && run.events.length===calls.length){
        const resumed=restore(scenario,encode(m));
        assert.deepEqual(resumed.state,t);
        stream.reset(scenario.id,t.sequence);
        ownerStream.reset(scenario.id,t.sequence);
        assert.deepEqual(ownerStream.observe(perspective(resumed.state,ownerView.viewer),0),[]);
        assert.deepEqual(stream.observe(perspective(resumed.state,0),0),[]);
        assert.equal(stream.take(),undefined);
        run.restore={revision:t.revision,beforeSha256:stateHash(t),afterSha256:stateHash(resumed.state)};
        assert.equal(run.restore.beforeSha256,run.restore.afterSha256);
        m=resumed;
      }
    }
    for(const e of t.events)if(e.seq>g.sequence && e.type==="skill" && e.origin){
      assert.equal(e.origin.versionKey,versionKey);
      assert.equal(e.origin.sourceId,versionKey===sun&&e.origin.skillId==="sk-3007"?"derived":versionKey===zhongKey&&e.origin.skillId==="sk-273"?"sk-265":"printed");
      if(versionKey===zhongKey&&e.origin.skillId==="sk-273"){
        assert.ok(t.players[e.actor].spent.includes(zhongKey+"/sk-265"));
        const view=perspective(t,e.actor),bare=view.players.map(p=>p.seat===e.actor?{...p,spent:[]}:p);
        assert.deepEqual(rankedVoices({...view,events:[{...e,origin:{...e.origin,sourceId:"printed"}}]},g.sequence),[]);
        assert.deepEqual(rankedVoices({...view,players:bare,events:[e]},g.sequence),[]);
      }
      assert.equal(t.players[e.actor].general.versionKey,versionKey);
      if(versionKey==="msgs-3521-classic")assert.equal(e.origin.skillId,"sk-3523");
      seen.add(versionKey+"/"+e.origin.skillId);
      if(versionKey===liKey)checkFeng(g,t,e);
      if(versionKey===miKey)checkMi(g,t,e,action);
      if(versionKey===maoKey)checkMao(g,t,e,action);
    }
  }
  if(run){
    const t=m.state;
    run.moves=t.revision;
    run.seat=t.players.findIndex(p=>p.general?.versionKey===versionKey);
    assert.ok(run.seat>=0 && run.events.length>0);
    assert.ok(run.events.every(e=>e.actor===run.seat));
    if(!inputs){
      assert.ok(t.result===0 || t.result===1,"ranked pairs require a winning team");
      run.winner=t.result;
    }
    const resumed=restore(scenario,encode(m));
    assert.deepEqual(resumed.state,t);
    stream.reset(scenario.id,t.sequence);
    assert.deepEqual(stream.observe(perspective(resumed.state,run.seat),0),[]);
    assert.equal(stream.take(),undefined);
    const result=t.result==="draw"?"draw":t.winners.includes(run.seat)?"win":"loss";
    assert.deepEqual(run.lifecycle.map(e=>e.address.kind),["intro",
      ...(t.players[run.seat].life==="dead"?["death"]:[]),...(t.result===null?[]:[result])]);
  }
  if(!inputs){
    assert.notEqual(m.state.result,null);
    const covered=new Set(seen);
    if(versionKey==="msgs-3521-classic"){
      assert.equal(run.silentQuery.skill,"sk-3522");
      covered.add(versionKey+"/"+run.silentQuery.skill);
    }
    assert.deepEqual(covered,new Set([...scenario.ranked.skills,...(versionKey===sun?[sun+"/sk-3007"]:versionKey===zhongKey?[zhongKey+"/sk-273"]:[])]));

    console.log(versionKey,"seed",seed,"moves",m.state.revision,"winner",m.state.result);
  }
  return record;
}

// Targeted result audits use the same committed commands, origin checks,
// save roundtrips and private Lean projections as the full ranked suite.
export function rankedBranch(scenario,{seed,inputs}){
  const run={seed,events:[]};
  const record=trace(scenario,seed,inputs,run);
  return {record,run};
}

export function rankedTerminal(versionKey,seed,onStep){
  const run={seed,events:[]};
  const record=trace(rankedPairs(versionKey),seed,undefined,run,onStep);
  return {record,run};
}

export function inspectRanked(runner,work,s,save){
  const m=restore(s,save),path=resolve(work,"ranked-save.ndjson");
  writeFileSync(path,JSON.stringify(trace(s,m.state.seed,m.moves))+"\n");
  execFileSync(runner,[m.state.result===null?"ranked-prefix":"ranked",path],{stdio:"inherit"});
}

// Share the actual legal decision policies and supplementary command sequences
// with the result audit. Discovery is deterministic and specific to each version.
export function rankedPlan(scenario){
  const versionKey=scenario.ranked.versionKey;
  if(versionKey===liKey)s12Runs.set(liKey,discoverLi(scenario));
  if(versionKey===miKey)s12Runs.set(miKey,discoverMi(scenario));
  if(versionKey===wuVersion)s12Runs.set(wuVersion,discoverWu(scenario));
  const policy=s12Runs.get(versionKey);
  const seed=policy?.seed??(versionKey==="msgs-4743-classic"?1:5);
  const branches=[...branchRuns(scenario),
    ...(versionKey===renKey?renPrefixes(scenario):[]),
    ...(versionKey===sun?sunPrefixes(scenario):[]),
    ...([liKey,miKey].includes(versionKey)?[s12Runs.get(versionKey).decline]:[]),
    ...(versionKey===wuVersion?s12Runs.get(wuVersion).prefixes:[]),
    ...(versionKey===maoKey?maoPrefixRuns(scenario):[]),
    ...(versionKey===dengKey?dengPrefixRuns(scenario):[]),
    ...(versionKey===brothersKey?brothersPrefixRuns(scenario):[]),
    ...(versionKey===zhongKey?zhongPrefixRuns(scenario):[]),
    ...(versionKey===duKey?duPrefixRuns(scenario):[]),
    ...(versionKey===xiKey?xiPrefixRuns(scenario):[]),
    ...(versionKey===guohuaiKey?guohuaiPrefixRuns(scenario):[]),
    ...(versionKey===sunLiuKey?sunLiuPrefixes(scenario):[]),
    ...(versionKey===caoXiuKey?caoXiuPrefixes(scenario):[]),
    ...(versionKey===chenKey?chenPrefixes(scenario):[])];
  return {seed,extraSeeds:policy?.extraSeeds??[],branches};
}

export function verifyRanked(runner,work){
  mkdirSync(work,{recursive:true});
  const path=resolve(work,"ranked.ndjson");
  const runs=[],prefixes=[],additional=[];
  const records=rankedEntries.map(({versionKey})=>{
    const scenario=rankedPairs(versionKey);
    if(versionKey===brothersKey)verifyBrothersHost(scenario);
    if(versionKey===zhongKey)verifyZhongHost(scenario);
    if(versionKey===duKey)verifyDuHost(scenario);
    if(versionKey===chenKey)verifyChenHost(scenario);
    if(versionKey===caoXiuKey)verifyCaoXiuHost(scenario);
    if(versionKey===sunLiuKey)verifySunLiuHost(scenario);
    if(versionKey===guohuaiKey)verifyGuohuaiHost(scenario);
    if(versionKey===xiKey)verifyXiHost(scenario);
    const {seed:primary,extraSeeds,branches}=rankedPlan(scenario);
    const run={seed:primary,events:[],negatives:[],prefixes:[]};
    runs.push(run);
    for(const {seed,inputs} of branches){
      const prefix={seed,events:[]};
      prefixes.push(trace(scenario,seed,inputs,prefix));
      run.prefixes.push(prefix);
    }
    for(const seed of extraSeeds){
      const extra={seed,events:[]};
      const replay=trace(scenario,seed,undefined,extra);
      additional.push(replay);
      const path=versionKey+"-"+seed+".ndjson",bytes=JSON.stringify(replay)+"\n";
      writeFileSync(resolve(work,path),bytes);
      (run.additional??=[]).push({...extra,trace:{path,sha256:sha(bytes)}});
    }
    return trace(scenario,run.seed,undefined,run);
  });
  if(prefixes.length){
    const extra=resolve(work,"ranked-prefix.ndjson");
    writeFileSync(extra,prefixes.map(r=>JSON.stringify(r)+"\n").join(""));
    execFileSync(runner,["ranked-prefix",extra],{stdio:"inherit"});
  }
  writeFileSync(path,[...records,...additional].map(r=>JSON.stringify(r)+"\n").join(""));
  execFileSync(runner,["ranked",path],{stdio:"inherit"});
  const bad=negativeReplays(runner,"ranked");
  const index=key=>records.findIndex(r=>r.game.ranked.versionKey===key);
  const atlas=index("msgs-4367-classic");
  const reject=(i,label,change)=>{
    const r=JSON.parse(JSON.stringify(records[i]));
    change(r);
    bad.add(label,r);
    runs[i].negatives.push(label);
  };
  reject(atlas,"unknown version",r=>r.game.ranked.versionKey="msgs-16322-classic");
  reject(atlas,"wrong revision",r=>r.game.ranked.scenario+="0");
  reject(atlas,"wrong mode",r=>r.game.mode="reserves");
  reject(atlas,"seed substitution",r=>r.game.ranked.seed++);
  reject(atlas,"offer permutation",r=>r.game.ranked.pool[0].reverse());
  reject(atlas,"cross-seat draft",r=>r.game.steps[0].actor++);
  reject(atlas,"forged choice",r=>{r.game.steps[0].pick=1;r.moves[0].action.choice=1});
  reject(atlas,"missing draft witness",r=>delete r.game.ranked);
  reject(atlas,"unearned victory",r=>r.game.steps.at(-1).next.winners=[]);
  for(const [i,r] of records.entries()){
    const key=r.game.ranked.versionKey;
    if(key==="msgs-3521-classic"){
      const j=r.moves.findIndex(e=>e.next.pilot.tag==="tieOffer");
      assert.ok(j>=4 && r.moves[j+2].next.pilot.tag==="tieDefend");
      reject(i,"declined cavalry still plans",r=>r.moves[j+1].action.choice=1);
      reject(i,"skipped private plan",r=>r.moves[j+1].next.pilot.tag="tieDefend");
      reject(i,"invalid defense index",r=>r.moves[j+3].action.choice=2);
      continue;
    }
    if(key==="msgs-3525-classic"){
      const j=r.moves.findIndex((e,n)=>e.next.pilot.tag==="bowOffer" &&
        r.moves[n+1].next.transfers.some(m=>m.src===0 && m.dst===2));
      assert.ok(j>=4);
      reject(i,"declined bow still reveals",r=>r.moves[j+1].action.choice=1);
      reject(i,"invalid bow choice",r=>r.moves[j+1].action.choice=2);
      reject(i,"foreign cavalry offer",r=>r.moves[j].next.pilot.tag="tieOffer");
      continue;
    }
    if(key==="msgs-2973-classic"){
      const j=r.moves.findIndex(e=>e.next.pilot.tag==="loyalty" && e.next.pilot.dodges.length);
      assert.ok(j>=4 && r.moves[j+1].next.pilot.boost);
      reject(i,"unearned dodge",r=>r.moves[j].next.pilot.dodges=[999]);
      reject(i,"wrong recipient",r=>r.moves[j+1].action.choice=0);
      reject(i,"missing boost",r=>r.moves[j+1].next.pilot.boost=false);
      reject(i,"retained boost",r=>r.moves[j+2].next.pilot.boost=true);
      reject(i,"missing ban",r=>r.moves.find(e=>e.next.pilot.banned.length).next.pilot.banned=[]);
      continue;
    }
    if(key==="msgs-2153-classic"){
      const first=r.moves.findIndex(e=>e.next.pilot.tag==="h4XunFirst");
      const second=r.moves.findIndex(e=>e.next.pilot.tag==="h4XunSecond");
      const victim=r.moves.findIndex(e=>e.next.pilot.tag==="h4XunVictim");
      const draw=r.moves.findIndex(e=>e.next.pilot.tag==="h4XunDraw");
      assert.ok(first>=4 && second>=4 && victim>=4 && draw>=4);
      reject(i,"Xun Yu wrong first private card",r=>r.moves[first+1].action.choice=0);
      reject(i,"Xun Yu wrong second private card",r=>r.moves[second+1].action.choice=0);
      reject(i,"Xun Yu premature reveal",r=>r.moves[first+1].next.pilot.tag="h4XunVictim");
      reject(i,"Xun Yu wrong victim",r=>r.moves[victim+1].action.choice=1);
      reject(i,"Xun Yu wrong draw recipient",r=>r.moves[draw+1].action.choice=1);
      reject(i,"Xun Yu decline but draws",r=>r.moves[draw+1].action.choice=4);
    }
    if(key==="msgs-1065-classic"){
      const cost=r.moves.findIndex(e=>e.next.pilot.tag==="h4Assault");
      assert.ok(cost>=4);
      reject(i,"Dian Wei wrong cost choice",r=>r.moves[cost+1].action.choice=0);
      reject(i,"Dian Wei decline paid assault",r=>r.moves[cost+1].action.choice=2);
      reject(i,"Dian Wei missing per-target lock",r=>r.moves[cost+1].next.flags=[]);
      reject(i,"Dian Wei wrong target lock",r=>r.moves[cost+1].next.flags=["msgs-1065-classic/sk-4656-1"]);
    }
    if(key==="msgs-2048-classic"){
      const envy=r.moves.findIndex(e=>e.next.pilot.tag==="h4Envy");
      const draw=r.moves.findIndex(e=>e.next.pilot.tag==="h4Draw");
      const gift=r.moves.findIndex(e=>e.next.pilot.tag==="h4Gift0");
      assert.ok(envy>=4 && draw>=4 && gift>=4);
      reject(i,"Guo Jia wrong judgement choice",r=>r.moves[envy+1].action.choice=1);
      reject(i,"Guo Jia declined but draws",r=>r.moves[draw+1].action.choice=1);
      reject(i,"Guo Jia wrong recipient",r=>r.moves[gift+1].action.choice=1);
      reject(i,"Guo Jia wrong card",r=>r.moves[gift+1].action.choice=3);
      reject(i,"Guo Jia illegal third gift prompt",r=>r.moves[gift+2].next.pilot.tag="h4Gift1");
    }
    if(key===liKey){
      const j=r.moves.findIndex(e=>e.next.transfers.some(m=>m.dst>=43));
      assert.ok(j>=4);
      reject(i,"Li Tong cross-seat attachment detour",r=>{
        for(const moves of [r.game.steps[j].moves,r.moves[j].next.transfers]){
          const i=moves.findIndex(m=>m.dst>=43),m=moves[i],other=43+(m.dst-43+1)%4;
          moves.splice(i,0,{...m,dst:other},{...m,src:other,dst:2});
        }
      });
      reject(i,"Li Tong missing attachment in final projection",r=>{
        const a=r.moves[j].next.transfers.find(m=>m.dst>=43).dst-43;
        r.moves[j].next.people[a].fields=[];
      });
    }
    if(key===miKey){
      const j=r.moves.findIndex((e,k)=>k>=4&&e.next.flags.includes(miAid)&&!r.moves[k-1].next.flags.includes(miAid));
      assert.ok(j>=4);
      reject(i,"Mi Zhu wrong recipient or decline",r=>r.moves[j].action.choice++);
      reject(i,"Mi Zhu missing committed gift limit",r=>r.moves[j].next.flags=r.moves[j].next.flags.filter(f=>f!==miAid));
      reject(i,"Mi Zhu wrong opening draw recipient",r=>{
        const at=3;
        for(const moves of [r.moves[at].next.transfers,r.game.steps[at].moves]){
          const m=moves[17];assert.equal(m.src,0);
          m.dst=3+4*((Math.floor((m.dst-3)/4)+1)%4);
        }
      });
    }
    if(key===wuVersion){
      const alterBook=(r,change)=>{
        r.initial.book=change(r.initial.book);
        for(const e of r.moves)e.next.book=change(e.next.book);
      };
      reject(i,"Wu Ban substituted rule pack",r=>alterBook(r,b=>b.filter(rule=>rule.id!==134084)));
      reject(i,"Wu Ban missing standard rule",r=>alterBook(r,b=>b.filter(rule=>rule.id!==1)));
      reject(i,"Wu Ban changed standard rule",r=>alterBook(r,b=>b.map(rule=>rule.id===1?{...rule,order:{...rule.order,priority:1}}:rule)));
      reject(i,"Wu Ban extra unapproved rule",r=>alterBook(r,b=>[...b,{...b.at(-1),id:134085}]));
      reject(i,"Wu Ban unsorted complete book",r=>alterBook(r,b=>[b[1],b[0],...b.slice(2)]));
      const j=r.moves.findIndex((e,k)=>k>=4&&e.action.kind===2&&e.next.flags.includes(wuSkill)&&!r.moves[k-1].next.flags.includes(wuSkill));
      assert.ok(j>=4);
      reject(i,"Wu Ban erased first Slash marker",r=>r.moves[j].next.flags=r.moves[j].next.flags.filter(f=>f!==wuSkill));
      reject(i,"Wu Ban self-target Slash",r=>r.moves[j].action.targets=[r.moves[j].action.actor]);
    }
    if(key===maoKey){
      const j=r.moves.findIndex((_,i)=>i>=4&&r.moves[i-1].next.pilot.tag==="maoDiscard");
      const k=r.moves.findIndex((_,i)=>i>=4&&r.moves[i-1].next.pilot.tag==="maoDamage");
      assert.ok(j>=4&&k>=4);
      reject(i,"Mao Jie wrong discard receipt",r=>r.moves[j].action.choice=0);
      reject(i,"Mao Jie forged suit count",r=>r.moves[j-1].next.pilot.maoSuits=[0,1]);
      reject(i,"Mao Jie cancelled damage still hits",r=>r.moves[k].action.choice=r.moves[k-1].next.count-1);
    }
    if(key===chenKey){
      const at=tag=>r.moves.findIndex(e=>e.next.pilot.tag===tag);
      const j=kind=>r.moves.findIndex(e=>e.next.pilot.chenAudit?.journal.some(x=>x.kind===kind));
      const red=r.moves.findIndex(e=>e.next.people.some(p=>p.edits.some(x=>x.kind===8)));
      assert.ok([at("chenTarget"),at("chenRetrial"),at("chenFaen"),j(0),j(1),j(2),j(3),red].every(i=>i>=4));
      const row=(x,k)=>x.moves[j(k)].next.pilot.chenAudit.journal.find(y=>y.kind===k);
      reject(i,"Chen wrong payment",x=>x.moves[at("chenTarget")].next.pilot.chenAudit.paid=0);
      reject(i,"Chen wrong target",x=>x.moves[at("chenTarget")].next.pilot.chenAudit.targets=[]);
      reject(i,"Chen fake initial judgment",x=>row(x,0).card=0);
      reject(i,"Chen wrong replacement",x=>row(x,1).card=(row(x,1).card%162)+1);
      reject(i,"Chen wrong retrial owner",x=>row(x,1).actor=(row(x,1).actor+1)%4);
      reject(i,"Chen wrong final judgment",x=>row(x,2).card=(row(x,2).card%162)+1);
      reject(i,"Chen fake reward",x=>row(x,3).draw++);
      reject(i,"Chen wrong red status material",x=>{const p=x.moves[red].next.people.find(p=>p.edits.some(e=>e.kind===8));p.edits.find(e=>e.kind===8).value=(p.edits.find(e=>e.kind===8).value+1)%162;});
      reject(i,"Chen fake Faen menu",x=>x.moves[at("chenFaen")].next.pilot.chenAudit.faMenu=999999);
      reject(i,"Chen omitted live Faen source",x=>x.moves[at("chenFaen")].next.pilot.chenAudit.faOffers=[]);
      reject(i,"Chen forged event kind",x=>x.moves[at("chenFaen")].next.pilot.chenAudit.faEvents.at(-1).kind="flip");
      reject(i,"Chen duplicated live Faen",x=>{const a=x.moves[at("chenFaen")].next.pilot.chenAudit;a.faOffers.push(a.faOffers[0]);});
      reject(i,"Chen missing active audit",x=>delete x.moves[at("chenTarget")].next.pilot.chenAudit);
    }
    if(key===caoXiuKey){
      const offer=r.moves.findIndex(e=>e.next.pilot.tag==="qingxiOffer");
      const pay=r.moves.findIndex(e=>e.next.pilot.tag==="qingxiPay"&&e.next.pilot.caoXiuAudit.bill.candidates.length);
      const confirm=r.moves.findIndex((e,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="qingxiPay"&&
        r.moves[j-1].next.pilot.caoXiuAudit.bill.selected.length>0&&r.moves[j-1].next.count===2&&e.action.choice===0&&e.next.pilot.tag!=="qingxiPay");
      const boost=r.moves.findIndex((e,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="qingxiPay"&&e.action.choice+1===r.moves[j-1].next.count);
      const src=r.moves.findIndex(e=>e.next.pilot.caoXiuAudit?.plays.some(p=>p.materials.length===2));
      assert.ok(offer>=4&&pay>=4&&confirm>=4&&boost>=4&&src>=4);
      const b=x=>x.moves[offer].next.pilot.caoXiuAudit.bill;
      reject(i,"Cao Xiu wrong source",x=>b(x).source=(b(x).source+1)%4);
      reject(i,"Cao Xiu wrong target",x=>b(x).target=b(x).source);
      reject(i,"Cao Xiu wrong physical slash",x=>b(x).card=(b(x).card+1)%162);
      reject(i,"Cao Xiu wrong physical weapon",x=>b(x).weapon=(b(x).weapon+1)%162);
      reject(i,"Cao Xiu fabricated damage",x=>b(x).damage++);
      reject(i,"Cao Xiu wrong nature",x=>b(x).nature="thunder");
      reject(i,"Cao Xiu forged armor exemption",x=>b(x).ignoreArmor=!b(x).ignoreArmor);
      reject(i,"Cao Xiu missing converted material",x=>x.moves[src].next.pilot.caoXiuAudit.plays.find(p=>p.materials.length===2).materials.pop());
      reject(i,"Cao Xiu forged private payment",x=>x.moves[pay].next.pilot.caoXiuAudit.bill.candidates[0]=(x.moves[pay].next.pilot.caoXiuAudit.bill.candidates[0]+1)%162);
      reject(i,"Cao Xiu confirm replaced by boost",x=>x.moves[confirm].action.choice=1);
      reject(i,"Cao Xiu boost with altered damage",x=>{
        const t=x.moves[boost].next,b=x.moves[boost-1].next.pilot.caoXiuAudit.bill;
        t.people[b.target].changes.find(h=>h.kind===0).amount++;
      });
      const other=additional.find(x=>x.game.ranked.versionKey===caoXiuKey&&x.game.ranked.seed===82);
      const borrow=other.moves.findIndex(e=>e.next.pilot.caoXiuAudit?.borrowTarget!==undefined);
      assert.ok(borrow>=4);
      const forged=structuredClone(other);forged.moves[borrow].next.pilot.caoXiuAudit.borrowTarget=(forged.moves[borrow].next.pilot.caoXiuAudit.borrowTarget+1)%4;
      bad.add("Cao Xiu wrong borrowed-slash target",forged);runs[i].negatives.push("Cao Xiu wrong borrowed-slash target");
      reject(i,"Cao Xiu missing active audit",x=>delete x.moves[offer].next.pilot.caoXiuAudit);
    }
    if(key===sunLiuKey){
      const spade=r.moves.findIndex(e=>e.next.people.some(p=>p.edits.some(x=>x.kind===9)));
      const target=r.moves.findIndex(e=>e.next.pilot.tag==="sunLiuTarget");
      const pay=r.moves.findIndex(e=>e.next.pilot.tag==="sunLiuPay");
      const gui=r.moves.findIndex(e=>e.next.pilot.tag==="sunLiuGui");
      const pending=r.moves.findIndex(e=>e.next.pilot.sunLiuAudit?.pending);
      const stop=r.moves.findIndex((e,j)=>j>=4&&e.next.flags.includes("jiyu/stop")&&!r.moves[j-1].next.flags.includes("jiyu/stop"));
      assert.ok(spade>=4&&target>=4&&pay>=4&&gui>=4&&pending>=4&&stop>=4);
      const src=r.moves[spade].next.people.findIndex(p=>p.edits.some(e=>e.kind===9)),victim=r.moves[spade].action.actor;
      const edit=x=>x.moves[spade].next.people[src].edits.find(e=>e.kind===9);
      for(let code=0;code<9;code++)reject(i,"Sun Liu wrong status code "+code,x=>edit(x).kind=code);
      reject(i,"Sun Liu wrong physical status card",x=>edit(x).value=(edit(x).value+1)%162);
      reject(i,"Sun Liu wrong status owner",x=>{
        const list=x.moves[spade].next.people[src].edits;
        x.moves[spade].next.people[(src+1)%4].edits.push(list.splice(list.findIndex(e=>e.kind===9),1)[0]);
      });
      reject(i,"Sun Liu missing status edit",x=>x.moves[spade].next.people[src].edits=x.moves[spade].next.people[src].edits.filter(e=>e.kind!==9));
      reject(i,"Sun Liu missing physical hp loss",x=>x.moves[spade].next.people[victim].changes=x.moves[spade].next.people[victim].changes.filter(e=>e.kind!==1));
      reject(i,"Sun Liu missing target menu",x=>x.moves[target].next.pilot.sunLiuAudit.targets.pop());
      reject(i,"Sun Liu forged payment menu",x=>x.moves[pay].next.pilot.sunLiuAudit.cards[0]=(x.moves[pay].next.pilot.sunLiuAudit.cards[0]+1)%162);
      reject(i,"Sun Liu forged distinct discard",x=>x.moves[gui].next.pilot.sunLiuAudit.scraps.push(x.moves[gui].next.pilot.sunLiuAudit.scraps[0]));
      reject(i,"Sun Liu missing deferred budget",x=>x.moves[pending].next.pilot.sunLiuAudit.pending=false);
      reject(i,"Sun Liu forged repeat budget",x=>x.moves[stop].next.flags=x.moves[stop].next.flags.filter(f=>f!=="jiyu/stop"));
      reject(i,"Sun Liu missing active audit",x=>delete x.moves[gui].next.pilot.sunLiuAudit);
    }
    if(key===guohuaiKey){
      const skill=guohuaiKey+"/sk-2847", prefix=skill+"/";
      const used=r.moves.findIndex((e,j)=>j>=4&&e.next.flags.some(f=>f.startsWith(prefix))&&!r.moves[j-1].next.flags.some(f=>f.startsWith(prefix)));
      const offer=r.moves.findIndex(e=>e.next.pilot.tag==="jingce2846");
      const opt=r.moves.findIndex((e,j)=>j>offer&&r.moves[j-1].next.pilot.tag==="jingce2846"&&e.action.choice===0);
      const decline=additional.find(x=>x.game.ranked.versionKey===guohuaiKey&&x.game.ranked.seed===4);
      assert.ok(used>=4&&offer>used&&opt>offer&&decline);
      reject(i,"Guo Huai missing actual use",x=>x.moves[used].next.flags=x.moves[used].next.flags.filter(f=>!f.startsWith(prefix)));
      reject(i,"Guo Huai fabricated additional use",x=>x.moves[used].next.flags.push(prefix+"999999"));
      reject(i,"Guo Huai duplicated use sequence",x=>x.moves[used].next.flags.push(x.moves[used].next.flags.find(f=>f.startsWith(prefix))));
      reject(i,"Guo Huai lost eligible offer",x=>x.moves[offer].next.pilot.tag="");
      reject(i,"Guo Huai wrong offer owner",x=>x.moves[offer].next.actor=(x.moves[offer].next.actor+1)%4);
      reject(i,"Guo Huai accept falsified as decline",x=>x.moves[opt].action.choice=1);
      reject(i,"Guo Huai consumed before choice",x=>x.moves[offer].next.flags.push(skill));
      const draw=decline.moves.findIndex((e,j)=>j>=4&&decline.moves[j-1].next.pilot.tag==="jingce2846"&&e.action.choice===1);
      assert.ok(draw>=4);
      const badDecline=structuredClone(decline);badDecline.moves[draw].action.choice=0;
      runs[i].negatives.push("Guo Huai decline falsified as accepted");bad.add("Guo Huai decline falsified as accepted",badDecline);
    }
    if(key===xiKey){
      const choose=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="xiChoose");
      const judge=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="xiJudge");
      const envy=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="xiEnvy");
      const red=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="xiRed");
      const black=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="xiBlack");
      const mirror=r.moves.findIndex(e=>e.next.pilot.xiAudit?.xiMirrored?.length);
      const pending=r.moves.findIndex(e=>e.next.pilot.xiAudit?.xiPending?.length);
      const death=r.moves.findIndex((e,j)=>j>=4&&r.moves[j-1].next.pilot.xiAudit?.xiTarget!==undefined&&
        e.next.people[r.moves[j-1].next.pilot.xiAudit.xiTarget].life===2&&r.moves[j-1].next.people[r.moves[j-1].next.pilot.xiAudit.xiTarget].life!==2);
      assert.ok(choose>=4&&judge>choose&&envy>judge&&red>envy&&black>red&&mirror>=4&&pending>=4&&death>=4);
      reject(i,"Xi Zhicai wrong initial aid target",r=>r.moves[choose].action.choice++);
      reject(i,"Xi Zhicai changed permanent aid target",r=>r.moves[judge].next.pilot.xiAudit.xiTarget=r.moves[judge].action.actor);
      reject(i,"Xi Zhicai lost pending mirror",r=>r.moves[pending].next.pilot.xiAudit.xiPending=[]);
      reject(i,"Xi Zhicai forged mirror source",r=>r.moves[mirror].next.pilot.xiAudit.xiMirrored[0].source++);
      reject(i,"Xi Zhicai forged damage source for plan",r=>r.moves[judge-1].next.pilot.xiAudit.xiJudgeSeq++);
      reject(i,"Xi Zhicai wrong effective judgment card",r=>r.moves[envy-1].next.pilot.xiAudit.xiJudgeCard++);
      reject(i,"Xi Zhicai wrong red recipient",r=>r.moves[red].action.choice++);
      reject(i,"Xi Zhicai wrong black physical payment",r=>r.moves[black].action.choice++);
      reject(i,"Xi Zhicai mirror after aid death",r=>{
        const p=r.moves[death].next.pilot.xiAudit,source=p.xiPending[0];
        assert.notEqual(source,undefined);p.xiMirrored=[{source,seq:p.xiSeq}];p.xiPending=[];
      });
      const extra=additional.find(x=>x.game.ranked.versionKey===xiKey&&x.game.ranked.seed===58);
      assert.ok(extra);
      for(const [label,mutate] of [
        ["Xi Zhicai omitted second point offer",x=>{
          const j=x.moves.findIndex(e=>e.next.pilot.xiAudit?.xiOffers?.length===2);assert.ok(j>=4);
          x.moves[j].next.pilot.xiAudit.xiOffers.pop();
        }],
        ["Xi Zhicai mirror damage amount fabricated",x=>{
          const j=x.moves.findIndex(e=>e.next.pilot.xiAudit?.xiMirrored?.length);assert.ok(j>=4);
          const p=x.moves[j].next.pilot.xiAudit,e=p.xiHealth.find(h=>h.seq>p.xiMirrored[0].seq&&h.kind===0);
          assert.ok(e);e.amount++;
        }],
        ["Xi Zhicai doubled draw to wrong target",x=>{
          const j=x.moves.findIndex((_,k)=>k>=4&&x.moves[k-1].next.pilot.tag==="xiRed");assert.ok(j>=4);
          x.moves[j].action.choice++;
        }],
      ]){const wrong=structuredClone(extra);mutate(wrong);bad.add(label,wrong);runs[i].negatives.push(label);}
    }
    if(key===duKey){
      const post=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="duPost");
      const claim=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="duClaim");
      const prevent=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="duAnswer");
      const recover=r.moves.findIndex((e,j)=>j>=4&&r.moves[j-1].next.pilot.duHolder!==undefined&&
        e.next.people[r.moves[j-1].next.pilot.duHolder].life===2);
      assert.ok(post>=4&&claim>post&&prevent>=4&&recover>claim);
      reject(i,"Du Ji wrong post holder",r=>r.moves[post].action.choice++);
      reject(i,"Du Ji forged bounty holder",r=>{
        const x=r.moves[post].next,y=r.game.steps[post].next;
        x.pilot.duHolder=(x.pilot.duHolder+1)%4;y.duHolder=x.pilot.duHolder;
      });
      reject(i,"Du Ji cross-seat attachment detour",r=>{
        const j=r.moves[post].next.transfers.findIndex(m=>m.dst>=43);
        r.moves[post].next.transfers[j].dst++;r.game.steps[post].moves[j].dst++;
      });
      reject(i,"Du Ji wrong reward choice",r=>r.moves[claim].action.choice++);
      reject(i,"Du Ji wrong claimant",r=>r.moves[claim-1].next.pilot.duSource=(r.moves[claim].action.actor+1)%4);
      reject(i,"Du Ji wrong death recovery recipient",r=>{
        const j=r.moves[recover].next.transfers.findIndex(m=>m.src===2&&m.dst===3+4*r.moves[recover-1].next.pilot.duOwner&&
          r.moves[recover-1].next.pilot.duCards.includes(m.id));
        assert.ok(j>=0);r.moves[recover].next.transfers[j].dst+=4;r.game.steps[recover].moves[j].dst+=4;
      });
      reject(i,"Du Ji prevention executes inspection",r=>r.moves[prevent].action.choice=0);
      for(const [seed,label,mutate] of [
        [38,"Du Ji omitted inspected heart",x=>{
          const j=x.moves.findIndex((e,k)=>k>=4&&x.moves[k-1].next.pilot.tag==="duInspect"&&e.next.transfers.some(m=>
            m.src===3+4*x.moves[k-1].next.pilot.duSource&&m.dst===3+4*x.moves[k-1].next.pilot.duTarget));
          assert.ok(j>=4);
          const k=x.moves[j].next.transfers.findIndex(m=>m.src===3+4*x.moves[j-1].next.pilot.duSource&&m.dst===3+4*x.moves[j-1].next.pilot.duTarget);
          x.moves[j].next.transfers.splice(k,1);x.game.steps[j].moves.splice(k,1);
        }],
        [27,"Du Ji protected heart discarded",x=>{
          const j=x.moves.findIndex((e,k)=>k>=4&&x.moves[k-1].next.prompt===4&&x.moves[k-1].next.flags.includes("andong/"+e.action.actor));
          assert.ok(j>=4);const s=x.moves[j-1].next,heart=s.people[s.actor].hand.find(id=>rankedPairs(duKey).cards[id].suit==="♥");
          assert.notEqual(heart,undefined);x.moves[j].action.costs=[heart];
        }],
      ]){
        const extra=additional.find(x=>x.game.ranked.versionKey===duKey&&x.game.ranked.seed===seed);
        assert.ok(extra);const wrong=structuredClone(extra);mutate(wrong);bad.add(label,wrong);runs[i].negatives.push(label);
      }
    }
    if(key===zhongKey){
      const offer=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="zhongOffer");
      const store=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="zhongStore");
      const wake=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="zhongWake");
      const expel=r.moves.findIndex((_,j)=>j>=4&&r.moves[j-1].next.pilot.tag==="zhongExpel");
      assert.ok(offer>=4&&store>offer&&wake>store&&expel>wake);
      reject(i,"Zhong Hui unearned store window",r=>r.moves[offer-1].next.pilot.tag="zhongStore");
      reject(i,"Zhong Hui unearned expel window",r=>r.moves[offer-1].next.pilot.tag="zhongExpel");
      reject(i,"Zhong Hui fabricated damage point",r=>r.moves[offer-1].next.pilot.zhongPoint=9);
      reject(i,"Zhong Hui wrong stored physical card",r=>r.moves[store].action.choice++);
      reject(i,"Zhong Hui forged early awakening",r=>r.moves[offer].next.people[r.moves[offer].action.actor].awakened=true);
      reject(i,"Zhong Hui wrong awakening branch",r=>r.moves[wake].action.choice=0);
      reject(i,"Zhong Hui wrong expel target",r=>r.moves[expel].action.choice++);
      reject(i,"Zhong Hui missing expel cost",r=>r.moves[expel].next.transfers=r.moves[expel].next.transfers.slice(1));
      reject(i,"Zhong Hui unearned derived activation",r=>r.moves[expel-1].action.name="msgs-263-classic/sk-265");
    }
    if(key===brothersKey){
      const j=r.moves.findIndex(e=>e.action.choice===2469),wake=r.moves.findIndex(e=>e.next.pilot.longyuan);
      const single=r.moves.findIndex(e=>e.action.choice===2469&&e.action.costs.length===1);
      assert.ok(j>=4&&wake>j&&single>wake);
      reject(i,"Brothers erased conversion source",r=>r.moves[j].action.choice=0);
      reject(i,"Brothers duplicate material",r=>r.moves[j].action.costs=[r.moves[j].action.costs[0],r.moves[j].action.costs[0]]);
      reject(i,"Brothers early awakening",r=>r.moves[j].next.pilot.longyuan=true);
      reject(i,"Brothers forged count",r=>r.moves[j].next.pilot.yizan+=1);
      reject(i,"Brothers missing awakening",r=>r.moves[wake].next.pilot.longyuan=false);
      reject(i,"Brothers two materials after wake",r=>r.moves[single].action.costs.push(r.moves[j].action.costs[1]));
    }
    if(key===dengKey){
      const pact=r.moves.findIndex((_,i)=>i>=4&&r.moves[i-1].next.pilot.tag==="dengPact");
      const gift=r.moves.findIndex((_,i)=>i>=4&&r.moves[i-1].next.pilot.tag==="dengReturn");
      const give=r.moves.findIndex((_,i)=>i>=4&&r.moves[i-1].next.pilot.tag==="dengGive");
      assert.ok(pact>=4&&gift>=4&&give>=4);
      reject(i,"Deng Zhi wrong acquisition target",r=>r.moves[pact].action.choice++);
      reject(i,"Deng Zhi wrong mandatory return recipient",r=>r.moves[gift-1].next.pilot.dengTarget=r.moves[gift].action.actor);
      reject(i,"Deng Zhi wrong physical return card",r=>r.moves[gift].action.choice++);
      reject(i,"Deng Zhi wrong private donor card",r=>r.moves[give].action.choice++);
      reject(i,"Deng Zhi skips recomputed discard",r=>r.moves[give].next.count--);
    }
    if(s12Runs.has(key)){
      reject(i,"wrong season pool",r=>r.game.ranked.pool[0][0]="msgs-3833-classic");
      reject(i,"wrong season version",r=>r.game.ranked.scenario+="-old");
      reject(i,"invalid menu index",r=>r.moves.find((e,j)=>j>=4 && e.action.kind===0).action.choice=999);
      continue;
    }
    const k=r.moves.findIndex(e=>e.action.kind===1 && e.action.name.startsWith("msgs-"));
    assert.ok(k>=4);
    reject(i,"unowned activation",r=>r.moves[k].action.name="msgs-16322-classic/sk-16327");
    reject(i,"invalid menu index",r=>r.moves[k+1].action.choice=99);
  }
  const cheng=index("msgs-3998-classic");
  const trapStep=r=>r.game.steps.findIndex(s=>s.moves.some(m=>m.dst===43));
  reject(cheng,"missing trap",r=>r.moves[trapStep(r)].next.people[0].fields=[]);
  reject(cheng,"cross-seat trap detour",r=>{
    const j=trapStep(r);
    for(const moves of [r.game.steps[j].moves,r.moves[j].next.transfers]){
      const i=moves.findIndex(m=>m.dst===43),m=moves[i];
      moves.splice(i,0,{...m,dst:44},{...m,src:44,dst:2});
    }
  });
  const cai=index("msgs-3807-classic");
  reject(cai,"missing SP Cai witness",r=>delete r.cai);
  reject(cai,"wrong first recall",r=>r.cai[35].faces[0]="桃");
  reject(cai,"reuse first recall",r=>r.cai[37].branch="first");
  reject(cai,"wrong patient",r=>r.cai[45].patient=2);
  reject(cai,"foreign discard",r=>r.cai[47].cards[0]=999);
  reject(cai,"deny four suits",r=>r.cai[49].branch="discard");
  reject(cai,"false peach",r=>r.cai[64].branch="peach");
  reject(index("msgs-12409-classic"),"forged raid reduction",r=>r.moves.find(e=>e.next.pilot.range>0).next.pilot.range++);
  reject(index("msgs-17464-classic"),"false return",r=>r.moves.find(e=>e.next.pilot.tag==="guoReturn").next.pilot.returns[0]=999);
  reject(atlas,"forged rank history",r=>r.moves[4].next.atlasRank=13);
  reject(index("msgs-13237-classic"),"fabricated order result",r=>r.moves.find(e=>e.next.rongBranch).next.rongBranch="skip");
  reject(index("msgs-3670-classic"),"muster reused",r=>r.moves[5].next.pilot.spent=false);
  reject(index("msgs-4743-classic"),"missing fleet use",r=>r.moves.find(e=>e.next.flags.some(f=>f.startsWith("msgs-4743"))).next.flags=[]);
  rejectRen(reject,index(renKey));
  rejectSun(reject,index(sun));
  console.log("Lean rejected",bad.finish(),"ranked counterexamples.");
  const dir=fileURLToPath(new URL("../docs/tasks/hero-bundles/ranked/",import.meta.url));
  const reports=resolve(work,"../ci/reports/ranked");
  mkdirSync(reports,{recursive:true});
  for(const [i,{versionKey}] of rankedEntries.entries()){
    const report=evidence(rankedPairs(versionKey).ranked,runs[i]);
    const body=JSON.stringify(report,null,2)+"\n";
    const name=versionKey+".json";
    const candidateCommit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
    const deliverySha256=sha(readFileSync(fileURLToPath(new URL("../"+report.source,import.meta.url))));
    // Never publish the replay, private hands, or sealed orders in CI reports.
    const traceBytes=JSON.stringify(records[i])+"\n";
    const privatePath=versionKey+".ndjson";
    writeFileSync(resolve(work,privatePath),traceBytes);
    const run=runs[i];
    const ci={...report,candidateCommit,deliverySha256,acceptance:"pending",
      ranked:{kind:"actual-game",versionKey,candidateCommit,mode:"ranked",selectedVersionKey:versionKey,
        displayedName:report.name,terminal:true,result:run.winner,moves:run.moves,
        trace:{path:privatePath,sha256:sha(traceBytes)},restore:run.restore,
        lean:{moves:run.moves,command:"rules ranked",accepted:true},rejections:run.rejections,
        ...(run.additional?{additional:run.additional.map(p=>({seed:p.seed,moves:p.moves,result:p.winner,
          trace:p.trace,lifecycle:p.lifecycle,restore:p.restore,rejections:p.rejections,lean:{moves:p.moves,command:"rules ranked",accepted:true}}))}:{}),
        lifecycle:run.lifecycle,
        prefixes:run.prefixes.map(p=>({lifecycle:p.lifecycle,moves:p.moves,restore:p.restore,rejections:p.rejections})),
        applicationEvidence:"pending",playback:"pending",independentReview:"pending"}};
    writeFileSync(resolve(reports,name),JSON.stringify(ci,null,2)+"\n");
    if(import.meta.main && process.argv.includes("--write-evidence")){
      mkdirSync(dir,{recursive:true});
      writeFileSync(resolve(dir,name),body);
    }else if([liKey,miKey,wuVersion,maoKey,dengKey,brothersKey,zhongKey,duKey,xiKey,guohuaiKey,sunLiuKey,caoXiuKey,chenKey].includes(versionKey) && !existsSync(resolve(dir,name))){
      // Candidate still needs its first independently inspected stable receipt.
      // Actual complete/prefix/negative Lean checks above are mandatory.
      console.log(versionKey,"new draft receipt generated under CI reports; no committed acceptance receipt yet");
    }else assert.equal(readFileSync(resolve(dir,name),"utf8"),body,versionKey+" ranked evidence drift");
  }
}

if(import.meta.main){
  const root=fileURLToPath(new URL("../",import.meta.url));
  verifyRanked(resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules"),resolve(root,".nsh/verify"));
}
