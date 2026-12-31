import assert from "node:assert/strict";
import {test} from "node:test";
import {skillJudgments} from "../content/skill-judgments.ts";
import {compileJudgments,judgmentOperations} from "../engine/skill-dsl/judgments.ts";
import {judgmentPrograms} from "../engine/skill-dsl/installed.ts";
import {drawJudgment,finalColor,woundedSeat,excludeSeat,familyMark,unusedFamily,
  orientationEvent,statusGrant,remainingTickets} from "../engine/skill-dsl/judgment-book.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {judgmentMatches} from "../engine/atomic/judgment-check.ts";
import {reserveStatus,consumeStatus} from "../engine/atomic/judgment-ledger.ts";
import {answerStatus} from "../engine/atomic/judgments.ts";
import {applyDraw} from "../engine/atomic/apply.ts";
import {atom} from "../engine/atomic/commands.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {newMatch,submit,perspective,encode,restore,chooseBotAction} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {installedIdentity} from "../standard/unified-identity.ts";

const [p,r]=judgmentPrograms;
test("a self-rescue records the effective family before healing only for a current, enabled listener",()=>{
  const mode=installedIdentity();
  let match=newMatch(mode,475);
  const action=()=>chooseBotAction(perspective(match.state,match.state.prompt.actor));
  while(match.state.revision<62)match=submit(match,action());
  const s=project(match.state),reply=action(),c=command(reply);
  assert.deepEqual([s.demand,s.actor,s.owner,s.patient,s.people[s.owner].life,c.kind,c.costs],[4,2,2,2,1,6,[69]]);
  const after=submit(match,reply),t=project(after.state),key=familyMark(p,"基本");
  assert(!s.flags.includes(key)&&t.flags.includes(key));
  assert.equal(t.people[s.owner].life,0);
  assert.deepEqual(restore(mode,encode(after)).state,after.state);
  const bare={...t,flags:t.flags.filter(x=>x!==key)};
  assert(judgmentMatches(s,t,c));
  assert(!judgmentMatches(s,bare,c));
  // Isolate the eligibility predicate. Full byte-level archive replay
  // and equipment silencing transitions are checked separately.
  for(const before of [{...s,ruleEdition:undefined},{...s,pilot:{...s.pilot,silenced:[s.owner]}}]){
    assert(judgmentMatches(before,bare,c));
    assert(!judgmentMatches(before,t,c));
    assert(!judgmentMatches(before,{...bare,flags:[]},c));
  }
});

test("paid judgments and orientation grants are closed, immutable and recompiled at admission",()=>{
  const rows=structuredClone(skillJudgments),compiled=compileJudgments(rows);
  assert.deepEqual(compiled,judgmentPrograms);
  rows[0].reward[2]=3;
  assert.equal(compiled[0].reward[2],"lostHP");
  for(const a of compiled){
    for(const op of judgmentOperations(a))assert(atomicCapabilities.some(d=>d.operation===op),op);
    assert(Object.isFrozen(a)&&Object.isFrozen(a.listen?.[0]??a.choose));
    const payload=JSON.parse(catalogSource);
    const skill=payload.heroes.flatMap(h=>h.skills).find(row=>row.key===a.key);
    const b=skill.programs.find(d=>d.kind==="judgment").data;
    if(b.judgmentRule==="paid")b.reward[0]="red";
    else b.grant[3]=2;
    assert.doesNotThrow(()=>compileJudgments([b]));
    assert.throws(()=>admitCatalog(JSON.stringify(payload)),/altered version/);
  }
  for(const edit of [a=>a[0].at="afterStatus",a=>a[0].observe.pop(),a=>a[0].price[1]="anyFamily",
    a=>a[0].choose[1]="any",a=>a[0].judge[2]="raw",a=>a[0].reward[0]="none",
    a=>a[0].reward[2]=0,a=>a[0].reward[2]=10,a=>a[0].reward[4]=a[0].fallback[1],
    a=>a[0].fallback[0]="flipTarget",a=>a[1].listen[0][1]="all",a=>a[1].listen=[],
    a=>a[1].listen[1][0]="flip",a=>a[1].listen.reverse()&&a[1].listen[0].push("extra"),
    a=>a[1].grant[0]="required",a=>a[1].grant[1]="owner",a=>a[1].grant[3]=1.2,
    a=>a[1].grant[3]=10,a=>a[1].key="msgs-1-classic/sk-2",a=>a[1].id=a[0].id,
    a=>a[1].key=a[0].key,a=>a[1].handler="callback",a=>a.push({...a[0],id:2300022,key:a[0].key+"2"})]){
    const x=structuredClone(skillJudgments);edit(x);assert.throws(()=>compileJudgments(x),/Invalid skill DSL/);
  }
});
test("color, price, exclusions, listener directions and grant quantities are program data",()=>{
  const [trial,listener]=compileJudgments([{...p,choose:["wounded","other","目标"],
    reward:["red","drawTarget",2,"excludeTurn","pass"]},{...r,listen:[["link","off","release"]],
    grant:["optional","eventSeat","draw",3,"摸牌"]}]);
  assert.equal(finalColor(p,true),true);
  assert.equal(finalColor(trial,true),false);
  assert.equal(drawJudgment(trial,2,5),2);
  assert.equal(drawJudgment(p,2,5),3);
  assert.equal(woundedSeat(trial,[],1,1,1,2),false);
  assert.equal(woundedSeat(trial,[],1,3,1,2),true);
  assert.equal(woundedSeat(trial,[excludeSeat(trial,3)],1,3,1,2),false);
  assert.equal(unusedFamily(trial,[familyMark(trial,"延时")],"锦囊"),false);
  assert.equal(orientationEvent(listener,"link",false),"release");
  assert.equal(orientationEvent(listener,"link",true),undefined);
  assert.equal(orientationEvent(listener,"flip",true),undefined);
  assert.equal(statusGrant(listener,true),3);
  assert.equal(statusGrant(listener,false),0);
});
test("two observers can independently consume a shared event without disturbing another turn",()=>{
  const state={edits:[[{kind:2,value:0}]],transfers:[]};
  const event={actor:0,type:"flip",seq:33,turn:2,active:false};
  const first=reserveStatus(state,r,1,event);
  assert.throws(()=>reserveStatus(state,r,1,event),/Duplicate/);
  const second=reserveStatus(state,r,2,event),later=reserveStatus(state,r,1,{...event,seq:37,turn:3});
  const before=state.statusTickets;
  consumeStatus(state,1,33,"decline");
  assert.deepEqual(state.statusTickets,[second,later]);
  assert.deepEqual(before,[first,second,later]);
  assert.throws(()=>consumeStatus(state,1,33,"decline"),/Unknown/);
  assert.deepEqual(remainingTickets(state.statusTickets,2,33),[later]);
});
test("a real status prompt binds its observer, original edits, target, decision and exact draw",()=>{
  const mode=pilotIdentity(5,p.versionKey);
  let match=newMatch(mode,1);
  while(match.state.prompt&&match.moves.length<500){
    const g=match.state,q=g.prompt,v=perspective(g,q.actor),s=project(g);
    if(s.pilot.tag==="judgmentStatus"){
      assert.deepEqual(restore(mode,encode(match)).state,g);
      const {waiting,current}=s.pilot.judgment;
      const ticket=waiting.find(x=>x.seq===current&&x.owner===q.actor);
      assert(ticket&&ticket.program===r.id);
      // A waiting offer is not payment. Even after acceptance, the
      // orientation reward cannot be redirected or used twice.
      const reward=atom.draw(ticket.actor,statusGrant(r,true),["status",q.actor,current]);
      function reject(state,draw=reward){
        const before=structuredClone(state);
        assert.throws(()=>applyDraw(state,draw),/Invalid orientation draw receipt/);
        assert.deepEqual(state,before);
      }
      const paid=structuredClone(g);
      reject(paid);
      assert(answerStatus(paid,q.actor,current,true));
      assert.deepEqual(paid.stack.at(-1),reward);
      reject(paid,{...reward,count:reward.count+1});
      reject(paid,{...reward,actor:(ticket.actor+1)%5});
      reject(paid,{...reward,statusDraw:{owner:q.actor,seq:current+1}});
      for(const patch of [{turn:ticket.turn+1},{program:p.id},{kind:"link",active:false}]){
        const bad=structuredClone(paid);
        Object.assign(bad.statusTickets.find(t=>t.owner===q.actor&&t.seq===current),patch);
        reject(bad);
      }
      applyDraw(paid,reward);
      reject(paid);
      for(const action of v.actions){
        const c=command(action),next=submit(match,action),t=project(next.state);
        const {answered,waiting:after}=t.pilot.judgment;
        const x=answered.find(y=>y.seq===current&&y.owner===q.actor);
        assert.equal(x.result,c.choice?"decline":"accept");
        assert.equal(x.stop,c.choice?0:1);
        assert(!after.some(y=>y.seq===current&&y.owner===q.actor));
        if(!c.choice)assert.equal(t.transfers[0].dst,3+4*ticket.actor);
        assert(judgmentMatches(s,t,c));
        const other={...c,choice:1-c.choice};
        assert.equal(judgmentMatches(s,t,other),false);
        assert.throws(()=>certify(s,t,other));
      }
      for(const patch of [{actor:5},{program:p.id},{accept:false},{seq:current+1}]){
        const bad=structuredClone(g);
        Object.assign(bad.prompt.options[0].steps[0],patch);
        assert.throws(()=>project(bad));
      }
      return;
    }
    const selected=v.candidates.findIndex(h=>h.versionKey===p.versionKey);
    const a=g.draft&&selected>=0?v.actions[selected]:v.prompt?.kind==="pick"&&v.prompt.title.startsWith(p.title)?
      v.actions[0]:v.actions.find(x=>x.type==="play"&&v.scenario.cards[x.card].name==="铁索连环")??
        v.actions.find(x=>x.type==="activate"&&x.name===p.key)??chooseBotAction(v);
    match=submit(match,a);
  }
  assert.fail("No orientation prompt reached");
});
