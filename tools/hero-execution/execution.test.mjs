import test from "node:test";
import assert from "node:assert/strict";
import {poolKeys} from "../../content/installed-pool.ts";
import {installedIdentity} from "../../standard/unified-identity.ts";
import {newMatch,submit} from "../../engine/match.ts";
import {command,project} from "../../engine/kernel.ts";
import {chooseBotAction} from "../../engine/bot.ts";
import {perspective} from "../../engine/view.ts";
import {deck,hand,table,gear} from "../../engine/movement.ts";
import {otherFixtures} from "../effect-runtime/fixtures.mjs";
import {observations,executionCoverage,supplements} from "./index.mjs";

function ordinary(i){
  const keys=Array.from({length:5},(_,slot)=>poolKeys[(i+slot)%poolKeys.length]);
  return {scenario:installedIdentity(keys),seed:41000+i,keys};
}
function* stream({scenario,seed,choose=chooseBotAction},stop){
  let match=newMatch(scenario,seed),prior=project(match.state);
  while(match.state.revision<=stop){
    const before=match.state,view=perspective(before,before.prompt.actor),action=choose(view);
    const nextMatch=submit(match,action),after=nextMatch.state,next=project(after);
    yield {before,after,action,view,prior,next,cmd:command(action)};
    match=nextMatch;
    prior=next;
  }
}
function step(fixture,stamp){
  return [...stream(fixture,stamp)].at(-1);
}
const row=(x,id)=>observations(x).find(r=>r.id===id);
const moves=(x,transfers)=>({...x,after:{...x.after,transfers},next:{...x.next,transfers}});
const rewrite=(x,edit)=>({...x,after:{...x.after,events:x.after.events.map(e=>e.seq>x.before.sequence?edit(e):e)}});

test("a permission requires a changed legal menu and the actual committed card",()=>{
  const states=[...stream(ordinary(5),7)],x=states[6],y=states[7];
  const use=row(x,100005);
  assert.equal(use.kind,"conversion");
  assert.equal(use.facts.card,116);
  assert.equal(use.facts.as,"闪");
  assert.equal(row(y,9).kind,"permission");
  assert.equal(row(moves(x,[]),100005),undefined);
  assert.equal(row(rewrite(x,e=>e.type==="respond"?{...e,as:"杀"}:e),100005),undefined);
  assert.equal(row(moves(y,[]),9),undefined);
  assert.equal(row(moves(y,y.next.transfers.map(t=>t.dst===table?{...t,src:gear(y.action.actor)}:t)),9),undefined);
  assert.equal(row(rewrite(y,e=>e.type==="play"?{...e,target:y.action.actor}:e),9),undefined);
  assert.equal(row({...y,before:{...y.before,rules:{...y.before.rules,
    rules:y.before.rules.rules.filter(r=>r.id!==9)}}},9),undefined);
  assert.throws(()=>observations({...x,cmd:{...x.cmd,stamp:0}}));
  assert.throws(()=>observations({...x,view:{...x.view,actions:[]}}),/public menu/);
  assert.throws(()=>observations({...x,after:{...x.after,revision:x.after.revision+1}}));
  assert.throws(()=>observations({...x,after:{...x.after,events:[]}}));
  assert.throws(()=>observations({...x,next:{...x.next,transfers:[]}}));
});

test("a printed event needs an active grant before the action",()=>{
  const x=step(ordinary(5),10),id=300001,r=row(x,id);
  assert.equal(r.kind,"event-judgment");
  for(const patch of [{withheld:"洛神"},{mountedSilence:true}]){
    const players=x.before.players.map((p,i)=>i===r.owner?{...p,...patch}:p);
    assert.equal(row({...x,before:{...x.before,players}},id),undefined);
  }
});

test("draft benefits need the installed edition and a real completed opening",()=>{
  for(const [i,id,kind] of [[25,1100002,"deal-bonus"],[75,600002,"distance-credit"]]){
    const fixture=ordinary(i),x=step(fixture,4),r=row(x,id);
    assert.equal(r.kind,kind);
    assert.equal(row({...x,after:{...x.after,draft:x.before.draft}},id),undefined);
    const people=x.next.people.slice();
    people[r.owner]={...people[r.owner],general:"foreign-version"};
    assert.throws(()=>observations({...x,next:{...x.next,people}}));
    if(kind==="deal-bonus"){
      const paid=x.next.transfers.filter(t=>t.src===deck&&t.dst===hand(r.owner));
      assert.equal(paid.length,x.before.scenario.initialHand+r.facts.count);
      // Keep every ordinary opening card, erase just the skill bonus.
      const missing=paid.slice(-r.facts.count);
      assert.equal(row(moves(x,x.next.transfers.filter(t=>!missing.includes(t))),id),undefined);
      assert.equal(row(rewrite(x,e=>e.seq===r.facts.seq+1?{...e,actor:(r.owner+1)%5}:e),id),undefined);
    }
  }
});

test("effective rescue, assistance and draw receipts require a real ledger",()=>{
  const [,,join,recover]=supplements();
  for(const [fixture,i,id,kind] of [[join,7,100015,"assistance"],[recover,64,100013,"recovery"],
    [ordinary(15),26,7,"drawCount"]]){
    const x=step(fixture,i);
    assert.equal(row(x,id).kind,kind);
    assert.equal(row(moves(x,[]),id),undefined);
    if(kind==="drawCount"){
      assert.equal(row({...x,next:{...x.next,journal:[]}},id),undefined);
      assert.equal(row(rewrite(x,e=>e.type==="draw"?{...e,amount:2}:e),id),undefined);
      assert.equal(row(x,id).facts.without,2);
    }
  }
});

test("the report keeps no hypothetical plays or private draws",()=>{
  const x=step([...supplements()][2],43),p=row(x,100010);
  assert.equal(p.kind,"excluded");
  assert.deepEqual(p.facts,{target:p.owner,hand:2});
  const y=step(ordinary(20),19),d=row(y,1);
  assert.equal(d.kind,"draw");
  assert.deepEqual(d.facts,{count:1});
});

test("a retrial binds the selected source and retains no private option",()=>{
  const x=step(otherFixtures().next().value,62),id=100017,r=row(x,id);
  assert.equal(r.kind,"retrial");
  assert.deepEqual(r.facts,{count:1});
  for(const patch of [{actor:(r.owner+1)%5},{queryId:id+1},{obtain:true}]){
    const prompt=structuredClone(x.before.prompt);
    Object.assign(prompt.options[x.action.index].steps[0],patch);
    assert.equal(row({...x,before:{...x.before,prompt}},id),undefined);
  }
  assert.equal(row(rewrite(x,e=>e.type==="skill"?{...e,origin:{sourceId:"derived"}}:e),id),undefined);
});

test("a partial fixture or an empty campaign can never certify the catalog",()=>{
  const proof=executionCoverage(),f=ordinary(5);
  assert.throws(()=>proof.report(),/Unwitnessed programs/);
  proof.start(f);
  for(const x of stream(f,7))proof.step(x);
  assert.throws(()=>proof.finish({result:null,revision:8},6));
  assert.throws(()=>proof.report(),/Unverified skill fixture/);
  assert.throws(()=>proof.start(f),/Unverified skill fixture/);
});
