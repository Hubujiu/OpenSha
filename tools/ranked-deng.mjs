// Exact historic Deng Zhi host witness. Public summaries only.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,encode,restore,trySubmit,checkState} from "../engine/index.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {decide07} from "../tests/h207.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {basePack} from "../engine/generated.ts";
export const dengKey="msgs-2797-classic";
export const decideDeng=g=>{
  const v=perspective(g,g.prompt.actor);
  return v.prompt.kind==="pick"&&/^(急盟|率言)/.test(v.prompt.title)?v.actions[0]:decide07(g,dengKey);
};
const zone=(i,n=0)=>3+4*i+n;
function owners(p){return [...p.hand,...Object.values(p.equipment)]}
export function checkDeng(g,t,a){
  if(g.prompt?.kind!=="pick"||!/^(急盟|率言)/.test(g.prompt.title))return;
  const owner=g.turn.seat,actor=g.prompt.actor,step=g.prompt.options[a.index]?.steps[0];
  assert.equal(a.type,"choose");
  assert.equal(a.actor,actor);
  const before=rankedFrame(g),after=rankedFrame(t);
  assert.deepEqual(before.book,basePack.rules);assert.deepEqual(after.book,basePack.rules);
  const skill=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===dengKey);
  if(!step){
    assert.ok(g.prompt.title==="急盟"||g.prompt.title==="率言");
    assert.deepEqual(skill,[]);assert.deepEqual(t.transfers,[]);
    if(g.prompt.title==="率言"){
      const owed=Math.max(0,g.players[owner].hand.length-g.players[owner].hp);
      if(owed)assert.ok(t.prompt.kind==="discard"&&t.prompt.actor===owner&&t.prompt.count===owed);
    }
    return "cancel";
  }
  assert.equal(step.kind,"deng");
  if(step.stage==="pact"){
    assert.equal(before.pilot.tag,"dengPact");
    const p=g.players[step.target],seats=g.players.filter(p=>p.life==="alive"&&p.seat!==owner),opts=seats.flatMap(p=>
      [...(p.hand.length?[{target:p.seat,card:null}]:[]),...Object.values(p.equipment).map(card=>({target:p.seat,card}))]);
    assert.deepEqual(g.prompt.options.slice(0,-1).map(o=>({target:o.steps[0].target,card:o.steps[0].card})),opts);
    assert.equal(skill.length,1);assert.equal(skill[0].origin.skillId,"sk-2833");
    const received=t.transfers.filter(m=>m.dst===zone(owner)&&[zone(p.seat),zone(p.seat,1)].includes(m.src));
    assert.equal(received.length,1);
    if(step.card===null)assert.ok(received[0].src===zone(p.seat)&&p.hand.includes(received[0].id));
    else assert.ok(received[0].src===zone(p.seat,1)&&received[0].id===step.card&&Object.values(p.equipment).includes(step.card));
    const count=Math.min(t.players[owner].hp,owners(t.players[owner]).length);
    assert.equal(after.pilot.tag,"dengReturn");assert.equal(after.pilot.dengTarget,p.seat);
    assert.equal(after.pilot.dengCount,count);assert.deepEqual(after.pilot.dengSelected,[]);
    return step.card===null?"blind":"gear";
  }
  if(step.stage==="return"){
    assert.equal(before.pilot.tag,"dengReturn");
    const q=g.h108b.pending,p=g.players[actor],selected=step.ids;
    assert.equal(actor,owner);assert.equal(q.count,Math.min(p.hp,owners(p).length));
    assert.equal(before.pilot.dengTarget,q.target);assert.equal(before.pilot.dengCount,q.count);
    assert.deepEqual(before.pilot.dengSelected,selected.slice(0,-1));
    assert.deepEqual(g.prompt.options.map(o=>o.card),owners(p).filter(id=>!selected.slice(0,-1).includes(id)));
    assert.deepEqual(skill,[]);
    if(selected.length<q.count){
      assert.deepEqual(t.transfers,[]);
      assert.deepEqual(after.pilot.dengSelected,selected);assert.equal(after.pilot.dengTarget,q.target);
    }else{
      const paid=t.transfers.filter(m=>m.dst===zone(q.target)&&[zone(actor),zone(actor,1)].includes(m.src));
      assert.deepEqual(paid.map(m=>m.id),selected);
      assert.ok(paid.every(m=>m.src===(p.hand.includes(m.id)?zone(actor):zone(actor,1))));
      assert.notEqual(after.pilot.tag,"dengReturn");
      return "return-"+q.count;
    }
    return;
  }
  if(step.stage==="reveal"){
    assert.equal(before.pilot.tag,"dengOffer");assert.equal(after.pilot.tag,"dengGive");
    assert.equal(skill.length,1);assert.equal(skill[0].origin.skillId,"sk-2834");
    assert.deepEqual(t.events.filter(e=>e.seq>g.sequence&&e.type==="reveal"&&e.actor===owner).map(e=>e.card),g.players[owner].hand);
    assert.deepEqual(t.transfers,[]);assert.equal(t.prompt.actor,step.target);
    return "reveal";
  }
  assert.equal(step.stage,"give");
  assert.equal(before.pilot.tag,"dengGive");
  const q=g.h108b.pending,id=step.ids[0],donor=g.players[actor];
  assert.equal(q.count,1);assert.equal(q.target,owner);
  assert.ok(t.transfers.some(m=>m.id===id&&m.src===(donor.hand.includes(id)?zone(actor):zone(actor,1))&&m.dst===zone(owner)));
  assert.deepEqual(skill,[]);
  const owed=Math.max(0,t.players[owner].hand.length-t.players[owner].hp);
  if(owed)assert.ok(t.prompt?.kind==="discard"&&t.prompt.actor===owner&&t.prompt.count===owed);
  else assert.ok(t.turn.number>g.turn.number||t.turn.phase!=="discard");
  return "give";
}
function at(scenario,seed,rev){
  let m=newMatch(scenario,seed);
  while(m.state.revision<rev)m=submit(m,decideDeng(m.state));
  return m;
}
export function dengPrefixRuns(scenario){
  const prefixes=[];
  for(const [seed,revision,title] of [[1,57,"急盟"],[9,18,"率言"]]){
    const m=at(scenario,seed,revision),g=m.state;assert.equal(g.prompt.title,title);
    const v=perspective(g,g.prompt.actor),a=v.actions.at(-1);
    assert.equal(v.prompt.options.at(-1).label,"放弃");
    const other=perspective(g,(g.prompt.actor+1)%4);
    assert.deepEqual(other.prompt.options,[]);assert.deepEqual(other.actions,[]);
    const saved=encode(m),loaded=restore(scenario,saved);
    assert.deepEqual(loaded.state,g);
    for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:g.prompt.options.length}]){
      assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
    }
    const t=submit(loaded,a);checkState(t.state);assert.equal(checkDeng(g,t.state,a),"cancel");
    prefixes.push({seed,inputs:t.moves});
  }
  return prefixes;
}
export function verifyDengHost(scenario=rankedPairs(dengKey)){
  const result=[];
  for(const seed of [9,1,4]){
    let m=newMatch(scenario,seed),skills=[],cases=[],restores=0;
    const trace=createHash("sha256");trace.update(JSON.stringify(rankedFrame(m.state))+"\n");
    while(m.state.prompt&&m.state.revision<1000){
      const g=m.state,a=decideDeng(g);
      if(g.prompt.kind==="pick"&&/^(急盟|率言)/.test(g.prompt.title)){
        const v=perspective(g,g.prompt.actor),other=perspective(g,(g.prompt.actor+1)%4),saved=encode(m);
        assert.deepEqual(other.prompt.options,[]);assert.deepEqual(other.actions,[]);
        const loaded=restore(scenario,saved);assert.deepEqual(loaded.state,g);restores++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:v.actions.length}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);
      const observed=checkDeng(g,m.state,a);if(observed)cases.push(observed);
      trace.update(JSON.stringify({action:command(a),next:rankedFrame(m.state)})+"\n");
      for(const e of m.state.events)if(e.seq>g.sequence&&e.origin?.versionKey===dengKey)skills.push(e.origin.skillId);
    }
    assert.notEqual(m.state.result,null);
    const seat=m.state.players.findIndex(p=>p.general?.versionKey===dengKey);
    assert.deepEqual(new Set(skills),new Set(["sk-2833","sk-2834"]));
    assert.deepEqual(restore(scenario,encode(m)).state,m.state);
    result.push({seed,seat,winner:m.state.result,outcome:m.state.winners.includes(seat)?"win":"loss",moves:m.state.revision,skills,cases,restores,death:m.state.players[seat].life==="dead",hostProjectionSha256:trace.digest("hex")});
  }
  assert.deepEqual(result.map(r=>[r.outcome,r.moves]),[["win",81],["loss",138],["loss",112]]);
  const covered=new Set(result.flatMap(r=>r.cases));
  for(const c of ["blind","gear","return-1","return-2","return-3","reveal","give"])assert.ok(covered.has(c),c);
  const prefixes=dengPrefixRuns(scenario);
  return {complete:result,prefixes:prefixes.map(p=>({seed:p.seed,moves:p.inputs.length})),note:"Host only; no Lean or media claim"};
}
if(import.meta.main)console.log(JSON.stringify(verifyDengHost(),null,2));
