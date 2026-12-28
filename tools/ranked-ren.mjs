import assert from "node:assert/strict";
import {newMatch,submit,perspective,encode,restore,trySubmit} from "../engine/index.ts";
import {renHero,renSkill} from "../engine/abilities/h4b-ren.ts";
import {renDecision} from "../tests/h4b-ren-policy.ts";

export const renKey=renHero.versionKey,renSeeds=[0,18];
export {renDecision};
const offer=g=>g.prompt?.title==="据守 · 摸三张并翻面";

export function checkRen(g,t,action){
  const fresh=t.events.filter(e=>e.seq>g.sequence);
  const skills=fresh.filter(e=>e.origin);
  const active=offer(g)&&action.index===0;
  assert.equal(skills.length,active?1:0);
  if(offer(g)){
    const a=g.prompt.actor,p=g.players[a],q=t.players[a];
    assert.equal(g.turn.phase,"end");
    assert.equal(g.turn.seat,a);
    assert.equal(p.general.versionKey,renKey);
    assert.equal(p.faceDown,false);
    for(const {seat} of g.players)if(seat!==a){
      const v=perspective(g,seat);
      assert.equal(v.prompt.title,"选择中");
      assert.deepEqual(v.prompt.options,[]);
      assert.deepEqual(v.actions,[]);
    }
    assert.equal(q.hand.length-p.hand.length,active?3:0);
    assert.equal(q.faceDown,active);
    assert.deepEqual(t.edits[a].filter(m=>m.kind===4),active?[{kind:4,value:0}]:[]);
    if(active){
      assert.equal(skills[0].actor,a);
      assert.deepEqual(skills[0].origin,{versionKey:renKey,skillId:renSkill.id,sourceId:"printed",branchId:"base"});
      const flip=fresh.find(e=>e.type==="flip"&&e.actor===a);
      assert.ok(flip.active && flip.seq>skills[0].seq);
      assert.deepEqual(t.transfers.slice(0,3).map(m=>m.id),q.hand.slice(-3));
    }
  }
  for(const {seat,faceDown} of g.players)if(faceDown&&t.ticks.some(x=>x.kind===0&&x.value===seat)){
    assert.equal(t.players[seat].faceDown,false);
    assert.deepEqual(t.edits[seat].filter(m=>m.kind===2),[{kind:2,value:0}]);
    assert.notEqual(t.turn.seat,seat);
  }
}

export function renPrefixes(scenario){
  let m=newMatch(scenario,0);
  while(m.state.revision<57)m=submit(m,renDecision(m.state));
  assert.ok(offer(m.state));
  const a=renDecision(m.state,false),save=encode(m);
  for(const change of [{actor:1},{at:56},{index:2}]){
    const r=trySubmit(m,{...a,...change});
    assert.equal(r.accepted,false);
    assert.equal(r.match,m);
    assert.equal(encode(m),save);
  }
  const pass=submit(restore(scenario,save),a);
  assert.deepEqual(pass.state,submit(m,a).state);
  return [{seed:0,inputs:pass.moves}];
}

export function rejectRen(reject,i){
  const alter=(label,rev,change)=>reject(i,"Cao Ren "+label,r=>change(r.moves[rev-1]));
  alter("erased offer",14,m=>m.next.pilot.tag="");
  alter("foreign owner",14,m=>m.next.owner=1);
  alter("decline still draws",15,m=>m.action.choice=1);
  alter("no flip",15,m=>m.next.people[0].edits=[]);
  alter("wrong flip owner",15,m=>m.next.people[1].edits.push(m.next.people[0].edits.pop()));
  alter("forged face up",15,m=>m.next.people[0].status.faceDown=false);
  alter("wrong deck order",14,m=>m.next.draw.reverse());
  alter("wrong drawn hand order",15,m=>m.next.people[0].hand.reverse());
  alter("wrong flip parameter",15,m=>m.next.people[0].edits[0].value=1);
  alter("missing face up",44,m=>m.next.people[0].edits=[]);
  alter("skip truncated",44,m=>m.next.ticks.splice(4,1));
}
