import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,restore,checkState} from "../engine/index.ts";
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
    m=submit(m,a);
    record(m,g.sequence);
    checkState(m.state);
    const t=m.state;
    for(const e of t.events)if(e.seq>g.sequence && e.type==="skill" && e.origin)
      seen.push([g.revision,e.origin.skillId,e.origin.branchId]);
    if(g.h109c?.gifts.some(x=>a.type==="play" && a.actor===x.target && a.card===x.id && !a.as)){
      assert.ok(t.transfers.some(x=>x.src===0 && x.dst===3+4*g.h109c.owner));
      seen.push([g.revision,"reward"]);
    }
    if(id===3986 && [11,155,295,231,250].includes(g.revision)){
      const gift=g.h109c.gifts.find(x=>x.target===a.actor);
      assert.ok(gift);
      assert.ok(!t.h109c.gifts.some(x=>x.id===gift.id));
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
  if(id===3986)assert.equal(seen.filter(x=>x[1]==="reward").length,5);
  const wrong=structuredClone(trace);
  if(id===2828)wrong.moves[anchor].action.choice=wrong.moves[anchor-1].next.count;
  else wrong.moves[anchor].action.name="msgs-0-classic/sk-0";
  verify(key,[wrong],true);
  if(id===2762 || id===3986){
    const at=id===3986?7:policy?18:9;
    const reject=mutate=>{
      const bad=structuredClone(trace);
      mutate(bad.moves);
      verify(key,[bad],true);
    };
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
reportPilot(pilotIdentity(5,"msgs-2828-classic"),[play(2828,1)]);
