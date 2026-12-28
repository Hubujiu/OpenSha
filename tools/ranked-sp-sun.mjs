import assert from "node:assert/strict";
import {newMatch,submit,perspective,encode,restore,trySubmit} from "../engine/index.ts";
import {sun,sunDecision} from "../tests/sun-pilot.ts";
import {has} from "../engine/abilities/loadout.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";

export const spSunSeeds=[5,18,7];

export function checkSun(g,t,action){
  if(!t.h108a)return;
  const {owner}=t.h108a;
  assert.equal(t.h108a.matchId,t.scenario.id);
  assert.equal(t.players[owner].general.versionKey,sun);
  const fresh=t.events.filter(e=>e.seq>g.sequence && e.origin);
  const skills=[];
  const offer=g.h108a?.offer;
  if(offer){
    assert.equal(action.actor,owner);
    const aid=offer==="aid";
    const target=aid && action.index===0?g.turn.seat:owner;
    const n=action.index===0?2:aid && action.index===1?1:0;
    if(n)skills.push(aid?"sk-3641":"sk-3007");
    assert.equal(t.transfers.filter(m=>m.src===0 && m.dst===3+4*target).length,n);
    const patients=[...g.h108a.patients];
    if(aid && action.index===0 && !patients.includes(target))patients.push(target);
    assert.deepEqual(t.h108a.patients,patients);
  }
  if(t.h108a.awake && !g.h108a?.awake){
    skills.push("sk-3642");
    assert.ok(g.h108a.patients.some(i=>g.players[i].life==="alive" && g.players[i].hp<g.players[i].maxHp));
    assert.ok(t.events.some(e=>e.seq>g.sequence && e.type==="phase" && e.phase==="prepare" && e.actor===owner));
    assert.deepEqual(t.changes[owner],[{kind:5,amount:1},{kind:2,amount:1}]);
    assert.equal(t.players[owner].maxHp,4);
    assert.equal(has(t.players[owner],sun+"/sk-3641"),false);
    assert.equal(has(t.players[owner],sun+"/sk-3007"),true);
  }
  if(t.h108a.offer==="loss"){
    assert.ok(g.h108a.awake);
    assert.ok(t.transfers.some(m=>m.src===4+4*owner && m.dst!==m.src));
  }
  if(t.h108a.offer)for(const p of t.players){
    const v=perspective(t,p.seat);
    assert.ok(!("h108a" in v));
    if(p.seat!==owner){
      assert.deepEqual(v.prompt.options,[]);
      assert.deepEqual(v.actions,[]);
    }
  }
  assert.deepEqual(fresh.map(e=>e.origin.skillId),skills);
  for(const e of fresh){
    assert.equal(e.actor,owner);
    assert.equal(e.origin.branchId,"base");
    if(e.origin.skillId!=="sk-3007")continue;
    const v=perspective(t,owner),speech=pilotSpeech();
    for(const invalid of [
      {...v,players:v.players.map(p=>p.seat===owner?{...p,spent:[]}:p),events:[e]},
      {...v,events:[{...e,origin:{...e.origin,sourceId:"printed"}}]},
    ]){
      speech.reset(t.scenario.id,g.sequence);
      assert.deepEqual(speech.observe(invalid,g.sequence),[]);
      assert.equal(speech.take(),undefined);
    }
  }
}

export function sunPrefixes(scenario){
  return [[42,1],[42,2],[83,1]].map(([at,index])=>{
    let m=newMatch(scenario,5);
    while(m.state.revision<at)m=submit(m,sunDecision(m.state));
    const g=m.state,save=encode(m),v=perspective(g,g.prompt.actor);
    assert.equal(v.prompt.title,at===42?"良助":"枭姬");
    const a=v.actions[index];
    for(const change of [{actor:2},{at:at-1},{index:9}]){
      const r=trySubmit(m,{...a,...change});
      assert.equal(r.accepted,false);
      assert.equal(r.match,m);
      assert.equal(encode(m),save);
    }
    const selected=submit(restore(scenario,save),a);
    assert.deepEqual(selected.state,submit(m,a).state);
    return {seed:5,inputs:selected.moves};
  });
}

export function rejectSun(reject,i){
  const alter=(label,rev,change)=>reject(i,"SP Sun "+label,r=>change(r.moves[rev-1],r.game.steps[rev-1]));
  alter("private offer erased",11,m=>m.next.people[1].aiding=false);
  alter("recipient omitted",43,m=>m.next.people[1].patients=[1]);
  alter("self draw with two cards",43,m=>m.action.choice=1);
  alter("decline still rewards",43,m=>m.action.choice=2);
  alter("awakening marker erased",52,m=>m.next.people[1].returned=false);
  alter("missing preparation",52,m=>m.next.ticks=m.next.ticks.filter(t=>t.kind!==2||t.value!==0));
  alter("wrong growth amount",52,(m,t)=>{m.next.people[1].changes[0].amount=2;t.next.seats[1].changes[0].amount=2});
  alter("lost equipment offer erased",83,m=>m.next.pilot.tag="");
  alter("derived decline still draws",84,m=>m.action.choice=1);
}
