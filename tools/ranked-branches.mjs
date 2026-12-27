import {decide as decideH4} from "../tests/h4.ts";
import {decide07} from "../tests/h207.ts";
import {windowDecision} from "../tests/window-pilot.ts";
// Additional real pairs prefixes. The main ranked replay already reaches
// 镇压/反抗 and 矢志 during play. Exercise the other ballots and responses.
import assert from "node:assert/strict";
import {newMatch,submit,checkState,encode,restore} from "../engine/index.ts";
import {zhangNi} from "../engine/abilities/rong-binding.ts";
import {rongDecision} from "../tests/rong-pilot.ts";

import {guoDecision} from "../tests/guo-pilot.ts";
import {rankedDecision} from "../tests/ranked-pilot.ts";

export function branchRuns(scenario){
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-2153-classic"){
    return [[42,"decline"],[46,"decline"],[46,"equal"]].map(([at,policy])=>{
      const seed=5,key=scenario.ranked.versionKey;
      let m=newMatch(scenario,seed);
      while(m.state.revision<at)m=submit(m,decideH4(m.state,key,0));
      const before=m.state,q=before.prompt;
      assert.ok(q.kind==="pick"&&q.actor===0);
      const index=policy==="equal"?q.options.findIndex(o=>o.target===2):q.options.length-1;
      assert.ok(index>=0);
      m=submit(restore(scenario,encode(m)),{type:"choose",actor:q.actor,at,index});
      const events=m.state.events.filter(e=>e.seq>before.sequence&&e.origin?.versionKey===key);
      if(policy==="equal"){
        assert.deepEqual(events.map(e=>e.origin.branchId),["draw"]);
        assert.equal(m.state.players[2].hand.length,m.state.players[2].maxHp);
      }else assert.deepEqual(events,[]);
      return {seed,inputs:m.moves};
    });
  }
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-1065-classic"){
    const seed=37,key=scenario.ranked.versionKey;
    let m=newMatch(scenario,seed);
    while(m.state.revision<38)m=submit(m,decideH4(m.state,key,0));
    const before=m.state,q=before.prompt;
    assert.ok(q.kind==="pick"&&q.title==="强袭");
    m=submit(restore(scenario,encode(m)),{type:"choose",actor:q.actor,at:38,index:q.options.length-1});
    assert.equal(m.state.players[0].hp,before.players[0].hp);
    assert.equal(m.state.events.some(e=>e.seq>before.sequence&&e.origin?.versionKey===key),false);
    return [{seed,inputs:m.moves}];
  }
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-2048-classic"){
    return [24,25,34,75].map(at=>{
      const seed=0,key=scenario.ranked.versionKey;
      let m=newMatch(scenario,seed);
      while(m.state.revision<at)m=submit(m,decideH4(m.state,key,0));
      const before=m.state,q=before.prompt;
      assert.ok(q.kind==="pick"&&q.actor===0);
      const tag=q.options[0].steps[0];
      assert.ok(tag.kind==="h4");
      const index=q.options.length-1;
      m=submit(restore(scenario,encode(m)),{type:"choose",actor:q.actor,at,index});
      assert.ok(!m.state.events.some(e=>e.seq>before.sequence&&e.origin?.versionKey===key));
      if(at===75)assert.ok(!m.state.transfers.some(x=>x.src===2&&x.dst===3&&x.id===tag.card));
      if(at===34)assert.ok(!m.state.transfers.some(x=>x.src===0&&x.dst===3));
      if(at===24||at===25)assert.ok(!m.state.transfers.some(x=>x.src===3&&(x.dst===7||x.dst===11||x.dst===15)));
      return {seed,inputs:m.moves};
    });
  }
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-3521-classic"){
    return [0,1].map(defense=>{
      const seed=5;
      let m=newMatch(scenario,seed);
      while(m.state.revision<12+defense)m=submit(m,decide07(m.state,scenario.ranked.versionKey,0,defense));
      assert.equal(m.state.events.find(e=>e.origin).origin.branchId,defense?"raid":"blocked");
      return {seed,inputs:m.moves};
    });
  }
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-2973-classic"){
    return [0,2].map(policy=>{
      const seed=5;
      let m=newMatch(scenario,seed);
      while(m.state.revision<50)m=submit(m,windowDecision(m.state,policy));
      assert.equal(m.state.events.at(-1).origin.branchId,policy?"gift":"take");
      return {seed,inputs:m.moves};
    });
  }
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-17464-classic"){
    const seed=17;
    let m=newMatch(scenario,seed);
    while(m.state.revision<20)m=submit(m,guoDecision(m.state));
    const before=m.state;
    const {actor,card}=before.guo.use;
    assert.ok(before.players[actor].hand.includes(card));
    m=submit(m,guoDecision(before));
    const play=m.state.events.find(e=>e.seq>before.sequence && e.type==="play");
    assert.equal(play.actor,actor);
    assert.equal(play.card,card);
    return [{seed,inputs:m.moves}];
  }
  if(scenario.contest==="pairs" && scenario.ranked?.versionKey==="msgs-3670-classic"){
    const seed=16;
    let m=newMatch(scenario,seed);
    while(m.state.revision<47)m=submit(m,rankedDecision(m.state));
    const before=m.state;
    m=submit(m,rankedDecision(before));
    const win=m.state;
    assert.deepEqual(win.events.filter(e=>e.seq>before.sequence && e.origin).map(e=>e.origin.branchId),
      ["duel","boost","won"]);
    assert.equal(win.commandHero.restricted,undefined);
    assert.equal(win.prompt.title,"明伐 · 获得牌");
    m=submit(m,rankedDecision(win));
    assert.equal(m.state.players[1].hand.length,win.players[1].hand.length+2);
    const reward=m.state.players[1].hand.at(-1);
    assert.equal(scenario.cards[reward].rank,scenario.cards[before.commandHero.shown.card].rank-1);
    return [{seed,inputs:m.moves}];
  }
  if(scenario.contest!=="pairs" || scenario.ranked?.versionKey!==zhangNi)return [];
  function prefix(seed,orders,length,expected){
    let m=newMatch(scenario,seed);
    const observed=[];
    let skipped;
    while(m.state.revision<length){
      const g=m.state;
      const a=rongDecision(g,orders);
      m=submit(m,a);
      checkState(m.state);
      const t=m.state;
      for(const e of t.events){
        if(e.seq<=g.sequence)continue;
        if(e.type==="skill" && e.origin?.versionKey===zhangNi){
          if(e.origin.skillId==="sk-13241"){
            assert.equal(a.type,"respond");
            assert.equal(g.players[a.actor].hp,1);
            assert.equal(scenario.cards[a.card].name,"闪");
            assert.equal(a.as,"杀");
            observed.push("respond");
          }else{
            assert.equal(e.origin.skillId,"sk-13244");
            assert.equal(e.origin.branchId,t.rongResult.branch);
            observed.push(e.origin.branchId);
            if(e.origin.branchId==="skip"){
              skipped=t.rongResult.target;
              assert.ok(t.rongSkips.includes(skipped));
            }
          }
        }
        if(e.type==="skip" && e.phase==="draw" && e.actor===skipped){
          assert.ok(!t.rongSkips.includes(skipped));
          observed.push("skipDraw");
        }
      }
    }
    assert.deepEqual(observed,expected);
    assert.deepEqual(restore(scenario,encode(m)).state,m.state);
    return {seed,inputs:m.moves};
  }
  return [
    prefix(101,1,24,["wound","respond","respond"]),
    prefix(5,2,11,["exchange"]), // Include both payments after the blind take.
    prefix(5,3,48,["tribute","skip","skipDraw"]),
  ];
}
