import assert from "node:assert/strict";
import {test} from "node:test";
import {skillSuits} from "../content/skill-suits.ts";
import {compileSuits,suitOperations} from "../engine/skill-dsl/suits.ts";
import {suitPrograms} from "../engine/skill-dsl/installed.ts";
import {benefits,distinctSuits,unusedTarget,penalizeSuit,pickedSeat,blockedSuit,stopped,playableHand} from "../engine/skill-dsl/suit-book.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {runSuit,paymentTargets,suitForbidden} from "../engine/atomic/suits.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {suitMatches} from "../engine/atomic/suit-check.ts";
import {newMatch,submit,perspective,encode,restore,chooseBotAction} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const [r,p]=suitPrograms;
test("suit rules compile as frozen data and canonical production clauses cannot be replaced",()=>{
  const rows=structuredClone(skillSuits),compiled=compileSuits(rows);
  assert.deepEqual(compiled,suitPrograms);
  rows[0].count[2]=4;
  assert.equal(compiled[0].count[2],2);
  for(const a of compiled){
    for(const op of suitOperations(a))assert(atomicCapabilities.some(d=>d.operation===op),op);
    assert(Object.isFrozen(a)&&Object.isFrozen(a.options?.[0]??a.when));
    const payload=JSON.parse(catalogSource);
    const skill=payload.heroes.flatMap(h=>h.skills).find(row=>row.key===a.key);
    const b=skill.programs.find(d=>d.kind==="suit").data;
    if(b.suitRule==="distinct")b.options.reverse();
    else b.when[1]=3;
    assert.doesNotThrow(()=>compileSuits([b]));
    assert.throws(()=>admitCatalog(JSON.stringify(payload)),/altered version/);
  }
  for(const edit of [a=>a[0].options.pop()&&a[0].options.pop(),a=>a[0].options[0][1]=0,
    a=>a[0].options[0][0]="heal",a=>a[0].options[0][3]="heal",a=>a[0].count[2]=5,
    a=>a[1].pay[0]="owner",a=>a[1].pay[1]="equipment",a=>a[1].prohibit[2]="discard",
    a=>a[1].prohibit[3]="phase",a=>a[1].select[2]="repeat",a=>a[1].when[1]=4,
    a=>a[1].when[4]=0,a=>a[1].when[5]="lock",a=>a[1].again[0]="hasHand",
    a=>a[1].versionKey="msgs-8-classic",a=>a[1].id=a[0].id,a=>a[0].at="play",a=>a[0].native=true,
    a=>a.push({...a[1],key:p.versionKey+"/sk-42",id:p.id+1})]){
    const input=structuredClone(skillSuits);edit(input);assert.throws(()=>compileSuits(input));
  }
});
test("the printed minimum, benefit order, eligible seats and exact penalty are data driven",()=>{
  const rows=structuredClone(skillSuits);
  rows[0].count[2]=3;rows[0].options.reverse();
  rows[1].when[1]=2;rows[1].when[4]=3;rows[1].select[1]="other";
  const [a,b]=compileSuits(rows);
  assert(distinctSuits(r,[1,2]));assert(!distinctSuits(a,[1,2]));
  assert(distinctSuits(a,[1,2,0]));assert(!distinctSuits(a,[1,2,0,1]));
  assert.deepEqual(benefits(a,2,3),[0,1]);assert.deepEqual(benefits(a,3,3),[1]);
  assert(!unusedTarget(b,[],1,1));assert(unusedTarget(p,[],1,1));
  assert(unusedTarget(b,[pickedSeat(b,2)],1,2));
  assert(!unusedTarget(b,[b.key,pickedSeat(b,2)],1,2));
  assert(unusedTarget(b,[b.key,pickedSeat(b,1)],1,2));
  assert.equal(penalizeSuit(b,0),0);assert.equal(penalizeSuit(b,2),3);
  assert.notEqual(blockedSuit(b,0,1),blockedSuit(b,1,1));
  assert.deepEqual(playableHand([3,4,1],[4,2,3,3]),[3,4]);
});
function firstPayment(){
  const mode=pilotIdentity(5,p.versionKey);
  let match=newMatch(mode,2);
  for(let step=0;step<100;step++){
    const g=match.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===p.versionKey);
    if(g.prompt.kind==="pick"&&g.prompt.title.endsWith(p.pay[3]))return {match,mode};
    const a=g.draft&&i>=0?v.actions[i]:g.prompt.kind==="pick"&&g.prompt.title.startsWith(p.title)?
      v.actions[0]:v.actions.find(a=>a.type==="activate"&&a.name===p.key)??chooseBotAction(v);
    match=submit(match,a);
  }
  throw Error("Missing suit payment");
}
test("only the selected hand owner can pay, and the next use requires a real legal play",()=>{
  const {match,mode}=firstPayment(),g=match.state,s=project(g),q=g.prompt,owner=g.turn.seat;
  const a=perspective(g,q.actor).actions[0],next=submit(match,a),t=project(next.state),c=command(a);
  assert.deepEqual(restore(mode,encode(next)).state,next.state);
  assert.equal(t.pilot.suitWindow.note.target,s.actor);
  assert.equal(t.pilot.suitWindow.note.card,g.players[q.actor].hand[0]);
  assert(suitForbidden(next.state,next.state.players[owner],t.pilot.suitWindow.note.card));
  const players=paymentTargets(next.state,next.state.players[owner]);
  assert(!players.some(x=>x.seat===q.actor));
  assert.equal(t.flags.includes(stopped(p)),!t.pilot.suitWindow.note.playable.length);
  assert(suitMatches(s,t,c));
  for(const edit of [x=>x.note=null,x=>x.note.branch="unused",x=>x.note.actor++,
    x=>x.note.card++,x=>x.note.target++,x=>x.note.playable.push(999),x=>x.menu.push(0)]){
    const bad=structuredClone(t);edit(bad.pilot.suitWindow);
    assert(!suitMatches(s,bad,c));
    assert.throws(()=>certify(s,bad,c));
  }
  const copy=structuredClone(g),step=copy.prompt.options[0].steps[0];
  copy.prompt=null;
  for(const patch of [{actor:(owner+1)%5},{program:r.id},{target:(q.actor+1)%5},{card:999}]){
    const unchanged=structuredClone(copy);
    assert.throws(()=>runSuit(copy,{...step,...patch}));assert.deepEqual(copy,unchanged);
  }
  const bad=structuredClone(g);
  bad.prompt.options[0].steps[0].program=r.id;
  assert.throws(()=>project(bad));
});
