// Exact historic Mao Jie host witness, no private hands leave this module.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,encode,restore,trySubmit,checkState} from "../engine/index.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {giftDecision} from "../tests/gifts.ts";
import {rankedFrame,command} from "../engine/kernel.ts";
import {basePack} from "../engine/generated.ts";

export const maoKey="msgs-2828-classic";
export const decideMao=g=>giftDecision(g,maoKey,0);
export function checkMao(g,t,e,a){
  assert.equal(e.origin.skillId,"sk-2829");
  assert.equal(a.type,"choose");
  assert.equal(g.prompt?.kind,"pick");
  assert.equal(g.prompt.actor,e.actor);
  assert.equal(g.turn.seat,e.actor);
  const {choice}=g.prompt.options[a.index].steps[0],p=g.players[choice.target];
  const branch=e.origin.branchId;
  const expected={draw:2,discard:3,damage:4}[branch];
  assert.equal(g.mao.suits.length,expected);
  assert.equal(new Set(g.mao.suits).size,expected);
  if(branch==="draw"){
    assert.equal(t.transfers.filter(m=>m.src===0&&m.dst===3+4*p.seat).length,Math.min(2,g.drawPile.length+g.discardPile.length));
  }else if(branch==="damage"){
    assert.notEqual(p.seat,e.actor);
    assert.ok(t.changes[p.seat].some(d=>d.kind===0&&d.amount===1));
  }else{
    const removed=t.transfers.filter(m=>m.dst===1&&[3+4*p.seat,4+4*p.seat,5+4*p.seat].includes(m.src));
    assert.equal(removed.length,1);
    const m=removed[0];
    if(choice.card===null)assert.ok(p.seat!==e.actor&&m.src===3+4*p.seat&&p.hand.includes(m.id));
    else assert.equal(m.id,choice.card);
  }
}
// Compare the actual host frame against the precise contracts the Lean
// checker consumes; no substitute/mock runner or full proof build.
function checkProjected(g,t,a){
  const s=rankedFrame(g),u=rankedFrame(t),c=command(a);
  const seat=g.players.findIndex(p=>p.general?.versionKey===maoKey);
  assert.deepEqual(s.book,basePack.rules);assert.deepEqual(u.book,basePack.rules);
  if(g.prompt.kind==="pick"&&g.prompt.title.startsWith("秉清")){
    const tag=s.pilot.tag,options=[];
    assert.ok(["maoDraw","maoDiscard","maoDamage"].includes(tag));
    const n={maoDraw:2,maoDiscard:3,maoDamage:4}[tag];
    assert.equal(s.pilot.maoSuits.length,n);
    assert.equal(new Set(s.pilot.maoSuits).size,n);
    for(const [i,p] of s.people.entries())if(p.life===0){
      if(tag==="maoDamage"&&i===seat)continue;
      if(tag!=="maoDiscard")options.push({target:i});
      else{
        if(i===seat)for(const card of p.hand)options.push({target:i,card});
        else if(p.hand.length)options.push({target:i,card:null});
        for(const card of [...p.equipment,...p.delays])options.push({target:i,card});
      }
    }
    assert.deepEqual(g.prompt.options.slice(0,-1).map(o=>o.steps[0].choice),options);
    assert.equal(s.count,options.length+1);
  }
  if(seat>=0&&s.owner===seat&&s.actor===seat&&s.phase===3&&c.kind===2&&c.costs.length===1&&u.turn===s.turn&&u.phase===3){
    const last=u.pilot.maoSuits??[],old=s.pilot.maoSuits??[];
    assert.ok(old.every(x=>last.includes(x)));
    const suit=["♠","♥","♣","♦"].indexOf(g.scenario.cards[c.costs[0]].suit);
    assert.ok(last.includes(suit));assert.equal(last.length,new Set(last).size);
  }
}
export function maoPrefixRuns(scenario){
  const seed=5;
  let m=newMatch(scenario,seed);
  while(m.state.revision<60)m=submit(m,decideMao(m.state));
  const g=m.state,v=perspective(g,g.prompt.actor);
  assert.equal(g.prompt.title,"秉清 · 弃置一张牌");
  const other=perspective(g,(v.viewer+1)%4);
  assert.deepEqual(other.actions,[]);
  assert.deepEqual(other.prompt.options,[]);
  const options=g.prompt.options;
  const blind=options.findIndex(o=>o.steps[0]?.choice?.card===null);
  const self=options.findIndex(o=>o.steps[0]?.choice?.target===v.viewer&&g.players[v.viewer].hand.includes(o.steps[0]?.choice?.card));
  assert.ok(blind>=0&&self>=0);
  assert.ok(v.prompt.options[blind].label.endsWith(" · 随机手牌")&&!Object.hasOwn(v.prompt.options[blind],"card"));
  assert.ok(v.prompt.options[self].label.includes(" · 手牌 · "));
  const prefixes=[];
  for(const [name,index] of [["blind",blind],["self-hand",self],["cancel",options.length-1]]){
    const a=v.actions[index],before=encode(m);
    for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:options.length}]){
      assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),before);
    }
    const loaded=restore(scenario,before);assert.deepEqual(loaded.state,g);
    const t=submit(loaded,a);checkState(t.state);checkProjected(g,t.state,a);
    assert.deepEqual(t.state,submit(m,a).state);
    const events=t.state.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===maoKey);
    if(name==="cancel"){
      assert.equal(t.state.sequence,g.sequence);assert.deepEqual(t.state.transfers,[]);
      assert.deepEqual(events,[]);
    }else{
      assert.equal(events.length,1);checkMao(g,t.state,events[0],a);
    }
    prefixes.push({seed,inputs:t.moves});
  }
  return prefixes;
}
export function verifyMaoHost(scenario=rankedPairs(maoKey)){
  const result=[];
  for(const seed of [5,1]){
    let m=newMatch(scenario,seed),branches=[],restores=0;
    const trace=createHash("sha256");trace.update(JSON.stringify(rankedFrame(m.state))+"\n");
    while(m.state.prompt&&m.state.revision<1000){
      const g=m.state,a=decideMao(g);
      if(g.prompt.kind==="pick"&&g.prompt.title.startsWith("秉清")){
        const saved=encode(m),loaded=restore(scenario,saved);
        assert.deepEqual(loaded.state,g);restores++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:g.prompt.options.length}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);checkProjected(g,m.state,a);
      trace.update(JSON.stringify({action:command(a),next:rankedFrame(m.state)})+"\n");
      for(const e of m.state.events)if(e.seq>g.sequence&&e.origin?.versionKey===maoKey){
        checkMao(g,m.state,e,a);branches.push(e.origin.branchId);
      }
    }
    assert.notEqual(m.state.result,null);
    const seat=m.state.players.findIndex(p=>p.general?.versionKey===maoKey);
    assert.deepEqual(new Set(branches),new Set(["draw","discard","damage"]));
    assert.deepEqual(restore(scenario,encode(m)).state,m.state);
    result.push({seed,seat,winner:m.state.result,outcome:m.state.winners.includes(seat)?"win":"loss",moves:m.state.revision,branches,restores,death:m.state.players[seat].life==="dead",hostProjectionSha256:trace.digest("hex")});
  }
  assert.deepEqual(result.map(r=>[r.outcome,r.moves]),[["win",63],["loss",67]]);
  const prefixes=maoPrefixRuns(scenario);
  return {complete:result,prefixes:prefixes.map(p=>({seed:p.seed,moves:p.inputs.length})),note:"Host only; no Lean or media claim"};
}
if(import.meta.main)console.log(JSON.stringify(verifyMaoHost(),null,2));
