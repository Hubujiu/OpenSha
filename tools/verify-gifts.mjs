import {checkReactionChoices} from "./choice-controls.mjs";
import {archivedGift} from "./legacy-replay.mjs";
import {checkGiftRecord,checkGiftBallots} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

mkdirSync(".nsh/verify",{recursive:true});
function verify(key,traces,negative=false){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative)assert.match(r.stderr,/rejected after revision|invalid pilot continuation/);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
import {giftDecision} from "../tests/gifts.ts";
function play(id,seed,policy=0){
  const key="msgs-"+id+"-classic",mode=pilotIdentity(5,key);
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]},seen=[];
  const record=trackPilot(trace,mode,seed,policy);
  let resumed=false,anchor=-1;
  while(m.state.prompt && trace.moves.length<5000){
    const g=m.state,a=giftDecision(g,key,policy);
    if(id===2828 && anchor<0 && g.prompt?.kind==="pick" && g.prompt.title.startsWith("秉清"))anchor=g.revision;
    if(anchor<0 && a.type==="activate" && a.name.startsWith(key+"/"))anchor=g.revision;
    if(id===2828 && g.revision===14){
      const view=perspective(g,0),other=perspective(g,4);
      assert.deepEqual(other.prompt.options,[]);
      assert.deepEqual(other.actions,[]);
      assert.ok(!("hand" in view.players[4]));
      const options=view.prompt.options.filter(o=>o.target===4);
      assert.deepEqual(options.map(o=>o.label),[view.players[4].general.name+" · 随机手牌"]);
      assert.ok(!("card" in options[0]) && !("steps" in options[0]));
      const loaded=restore(mode,encode(m));
      assert.deepEqual(loaded.state,g);
      assert.deepEqual(submit(m,a).state,submit(loaded,a).state);
      m=loaded;
    }
    m=submit(m,a);
    record(m,g.sequence);
    checkState(m.state);
    const t=m.state;
    for(const e of t.events)if(e.seq>g.sequence && e.type==="skill" && e.origin)
      seen.push([g.revision,e.origin.skillId,e.origin.branchId]);
    const credit=g.giftMarks?.find(x=>a.type==="play" && a.actor===x.target && a.card===x.id && !a.as);
    if(credit){
      assert.ok(t.transfers.some(x=>x.src===0 && x.dst===3+4*credit.owner));
      seen.push([g.revision,"reward"]);
    }
    if(id===2828 && g.revision===14){
      if(policy===2){
        assert.deepEqual(t.transfers,[]);
        assert.equal(t.sequence,g.sequence);
        assert.equal(t.seed,g.seed);
        assert.deepEqual(t.suitTrack.pending,[]);
      }else{
        assert.equal(t.transfers.length,1);
        const x=t.transfers[0];
        assert.ok(x.src===19 && x.dst===1 && g.players[4].hand.includes(x.id));
        assert.ok(!t.players[4].hand.includes(x.id));
        assert.ok(t.events.some(e=>e.seq>g.sequence && e.type==="take" && e.target===4 && e.card===x.id && !e.obtain));
      }
    }
    if(id===2828 && policy===2 && [89,112].includes(g.revision)){
      const x=t.transfers[0];
      assert.ok(x.src===3 && x.dst===1 && x.id===g.players[0].hand[0]);
      assert.ok(t.events.some(e=>e.seq>g.sequence && e.type==="discard" && e.card===x.id && e.actor===0));
    }
    if(id===3986 && [11,155,295,231,250].includes(g.revision)){
      const gift=g.giftMarks.find(x=>x.target===a.actor);
      assert.ok(gift);
      assert.ok(!t.giftMarks.some(x=>x.id===gift.id));
      if(a.type==="end"){
        assert.ok(t.turn.number>g.turn.number && t.players[a.actor].hand.includes(gift.id));
      }else{
        assert.equal(a.type,g.revision===295?"discard":"respond");
        assert.equal(a.card,gift.id);
        assert.ok(!t.transfers.some(x=>x.src===0 && x.dst===3));
      }
    }
    if(id===2762 && policy && g.revision===18){
      const payment=t.transfers.filter(x=>x.dst===7);
      assert.deepEqual(payment.map(x=>x.src),[3,3,3,4]);
      const ids=payment.map(x=>x.id);
      assert.equal(ids[3],g.players[0].equipment.armor);
      assert.equal(t.players[0].equipment.armor,undefined);
      assert.equal(ids.length,4);
      assert.equal(ids.reduce((n,i)=>n+g.scenario.cards[i].rank,0),13);
      assert.equal(g.players[1].hp,2);
      assert.equal(t.players[1].hp,3);
      assert.ok(t.events.some(e=>e.seq>g.sequence && e.type==="heal" && e.actor===1 && e.amount===1));
    }
    if(!resumed && seen.length && !t.result){
      m=restore(mode,encode(m));
      assert.deepEqual(m.state,t);
      resumed=true;
    }
    trace.moves.push({action:command(a),next:project(t)});
  }
  assert.ok(m.state.result && resumed);
  assert.equal(m.state.players[0].general.versionKey,key);
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  console.log(key,seed,m.state.result,trace.moves.length,JSON.stringify(seen),anchor);
  if(id===2828&&policy===2)checkReactionChoices(trace,key,[
    [11,"resolve"],[14,"resolve"],[18,"resolve"],[89,"resolve"],[112,"resolve"]]);
  if(id===3986){
    const rewards=seen.filter(x=>x[1]==="reward");
    assert.equal(rewards.length,5);
    const first=rewards[0][0];
    checkGiftRecord(trace,"absent",7,p=>delete p.gifts);
    checkGiftRecord(trace,"expiry",11,(p,b)=>p.gifts=b.gifts);
    checkGiftRecord(trace,"discard",295,(p,b)=>p.gifts=b.gifts);
    checkGiftRecord(trace,"reply",155,(p,b)=>p.gifts=b.gifts);
    checkGiftRecord(trace,"missing",first,p=>delete p.giftRewards);
    checkGiftRecord(trace,"recipient",first,p=>p.giftRewards[0].owner=1);
    checkGiftRecord(trace,"origin",first,p=>p.giftRewards[0].id++);
    checkGiftRecord(trace,"draw",first,p=>p.giftRewards[0].stop--);
  }
  const wrong=structuredClone(trace);
  if(id===2828)wrong.moves[anchor].action.choice=wrong.moves[anchor-1].next.count;
  else wrong.moves[anchor].action.name="msgs-0-classic/sk-0";
  verify(key,[wrong],true);
  if(id===2828){
    const swapped=structuredClone(trace);
    swapped.moves[14].action.actor=4;
    verify(key,[swapped],true);
  }
  if(id===2762 || id===3986){
    const at=id===3986?7:policy?18:9;
    const reject=mutate=>{
      const bad=structuredClone(trace);
      mutate(bad.moves);
      verify(key,[bad],true);
    };
    checkGiftBallots([trace],".nsh/verify",["cards","target"]);
    const old=archivedGift(trace,id===3986?"939dcb28e6c658bbacafa4319ab2eff7d07a6a9400189ec1828f552b8291e893":
      policy?"4b0b1e9854c2b53c81383fb7177f67c4a3d96415cd6a9e0b557bd92608ac5c85":
        "f5678e8d9dffcd6fd3be96157b517f7eda1033a0da989724ac88dba15b40b722");
    assert(!old.moves.some(e=>e.next.pilot.giftChoice));
    verify(key+".legacy",[old]);
    reject(ms=>delete ms[anchor].next.pilot.giftChoice);
    reject(ms=>ms[at-1].next.pilot.giftChoice.paid.pop());
    reject(ms=>ms[at-1].next.pilot.giftChoice.menu.reverse());
    // Still in range, but the selected target does not own the receipt.
    assert.ok(trace.moves[at-1].next.count>2);
    reject(ms=>ms[at].action.choice=1);
    reject(ms=>ms[at].next.flags=[]);
    if(id===2762){
      assert.ok(trace.moves[anchor].next.count>2);
      reject(ms=>ms[anchor+1].action.choice=1);
      if(policy)reject(ms=>ms[at].next.people[1].hp=2);
    }
  }
  verify(key,[trace]);
  return trace;
}
reportPilot(pilotIdentity(5,"msgs-3986-classic"),[play(3986,1)]);
reportPilot(pilotIdentity(5,"msgs-2762-classic"),[play(2762,1),play(2762,1,1)]);
reportPilot(pilotIdentity(5,"msgs-2828-classic"),[play(2828,1),play(2828,1,2)]);
