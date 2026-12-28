import {test} from "node:test";
import assert from "node:assert/strict";
import {skillClaims} from "../content/skill-claims.ts";
import {claimPrograms} from "../engine/skill-dsl/installed.ts";
import {compileClaims,linkClaims,claimOperations} from "../engine/skill-dsl/claims.ts";
import {reclaimFor,contrastFor,redirectFor,drawInterval,debitMeter,creditMeter,resolvingCards,
  priceSuits,paymentCards,comparePaid,roundOpen,factionDelegate} from "../engine/skill-dsl/claim-book.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {runClaim,issueTicket} from "../engine/atomic/claims.ts";
import {appliedView} from "../engine/impact.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {newMatch,submit,perspective} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {mouCao} from "../tests/h4b-mou-cao-data.ts";
import {mouCaoDecision} from "../tests/h4b-mou-cao-policy.ts";

const v=mouCao.versionKey,a=reclaimFor(v),b=contrastFor(v),d=redirectFor(v);
test("a payment meter binds its name, exact owner and upper bound to one declaration",()=>{
  assert.deepEqual(linkClaims(compileClaims(structuredClone(skillClaims))),claimPrograms);
  for(const p of claimPrograms){
    assert(Object.isFrozen(p)&&Object.isFrozen(p.select??p.meter));
    for(const op of claimOperations(p))assert(atomicCapabilities.some(r=>r.operation===op),op);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===p.key);
    const data=skill.programs.find(d=>d.kind==="claim").data;
    if(data.select)data.select[3]="吴";
    else if(data.pay)data.pay[2]=4;
    else data.debit[1]=2;
    assert.doesNotThrow(()=>compileClaims([data]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    p=>p.push(p[0]),p=>p.shift(),([x,y])=>x.id=y.id,([x])=>x.id--,([x])=>x.versionKey+="-other",
    ([x])=>x.key="do",([x])=>x.title="",([x])=>x.at="play",([x])=>x.claimKind="import",
    ([x])=>x.initial[0]="everyTurn",([x])=>x.initial[2]="remove",([x])=>x.meter[1]=0,
    ([x])=>x.meter[1]=5,([x])=>x.debit[1]=3,([x])=>x.debit[1]=1.1,([x])=>x.take[1]="hand",
    ([x])=>x.take[2]="some",([x])=>x.draw[1]="any",([x])=>x.draw[2]="infinite",
    ([,y])=>y.meter[1]=1,([,y])=>y.meter[0]="other",([,y])=>y.pay[2]=2,([,y])=>y.pay[2]=5,
    ([,y])=>y.pay[1]="anySuit",([,y])=>y.inspect[3]="public",([,y])=>y.when[2]=0,
    ([,y])=>y.when[0]="more",([,y])=>y.credit[1]=0,([,y])=>y.credit[2]="base",
    ([,,z])=>z.require[0]="any",([,,z])=>z.require[1]="perTurn",([,,z])=>z.select[1]="self",
    ([,,z])=>z.select[3]="all",([,,z])=>z.resume[0]="giveSource",([,,z])=>z.resume[1]="repeat",
    ([,,z])=>z.fn=()=>null,([,,z])=>z.resume[2]="a/b",([,,z])=>z.resume.push("damage")
  ]){
    const data=structuredClone(skillClaims);mutate(data);
    assert.throws(()=>linkClaims(compileClaims(data)),undefined,String(mutate));
  }
});

test("changing meter, price, delegation and damage clauses changes each operation",()=>{
  const input=structuredClone(skillClaims);
  input[0].meter[1]=3;input[0].debit[1]=2;input[1].meter[1]=3;input[1].credit[1]=2;
  input[1].pay[2]=4;input[1].when[2]=2;input[2].select[3]="吴";
  const [x,y,z]=linkClaims(compileClaims(input));
  assert.equal(debitMeter(x,1),undefined);assert.equal(debitMeter(a,1),0);
  assert.equal(creditMeter(y,1),3);assert.equal(creditMeter(b,1),2);
  assert.equal(creditMeter(y,2),undefined);
  const cards=[23,0,4,5,3],suits=[0,0,3,1,3];
  assert.deepEqual(priceSuits(y,1,suits),[11]);
  assert.deepEqual(priceSuits(b,1,suits),[3,9,10]);
  assert.deepEqual(paymentCards(cards,suits,9),[23,0,4,3]);
  assert.equal(comparePaid(y,4,4),0);assert.equal(comparePaid(y,4,3),2);
  assert.deepEqual(factionDelegate(z,0,[0,1,2],["吴","魏","吴","吴"]),[2]);
  assert.deepEqual(factionDelegate(d,0,[0,1,2],["吴","魏","吴","吴"]),[1]);
  assert(roundOpen(1,2)&&!roundOpen(2,2)&&!roundOpen(2,1));
  assert.deepEqual(resolvingCards([24,6,11],[11,24,5]),[24,11]);
  assert.deepEqual(drawInterval(0,0),[]);assert.deepEqual(drawInterval(0,2),[0]);
  assert.deepEqual(drawInterval(3,0),[1,2,3]);
});

const mode=pilotIdentity(5,v);
function reach(stage,seed,initial){
  let m=newMatch(mode,seed);
  while(m.state.prompt&&project(m.state).pilot.claimLedger?.window?.stage!==stage)
    m=submit(m,mouCaoDecision(m.state,initial,true,true));
  assert.equal(project(m.state).pilot.claimLedger.window.stage,stage);
  return m;
}
test("a declined or accepted ticket is single-use and cannot recover a partial group",()=>{
  const m=reach("reclaim",0,0),g=m.state,actor=g.prompt.actor;
  const e=g.prompt.options[0].steps[0],pass=g.prompt.options.at(-1).steps[0];
  assert(e.cards.length);
  for(const patch of [{ticket:e.ticket+1},{id:b.id},{cards:[]},{draw:1},{actor:(actor+1)%5}])
    assert.throws(()=>runClaim(structuredClone(g),{...e,...patch}),undefined,JSON.stringify(patch));
  const copy=structuredClone(g);
  runClaim(copy,pass);
  assert.throws(()=>runClaim(copy,pass),/Unknown damage ticket/);
  assert.throws(()=>runClaim(copy,e),/Unknown damage ticket/);
  assert.throws(()=>issueTicket(copy,{target:actor},1024,1),/damage index/);
  const action=mouCaoDecision(g,0,true,true),before=project(g),next=project(submit(m,action).state);
  for(const mutate of [
    r=>r.consumed.push({...r.consumed[0]}),r=>r.consumed[0].owner=(actor+1)%5,
    r=>r.consumed[0].reason="decline",r=>r.pending.push(...before.pilot.claimLedger.pending),
    r=>r.consumed=[],r=>r.note.choice++
  ]){
    const f=structuredClone(next);mutate(f.pilot.claimLedger);
    assert.throws(()=>certify(before,f,command(action)),/damage claims/);
  }
  for(const viewer of g.players){
    const view=perspective(g,viewer.seat);
    assert(!("pendingTickets" in view)&&!("claimLedger" in view)&&!("applied" in view));
  }
});

test("a redirection can only resume against another living eligible seat once this round",()=>{
  const m=reach("redirect",1,2),g=m.state,actor=g.prompt.actor;
  const e=g.prompt.options[0].steps[0];
  assert.throws(()=>runClaim(structuredClone(g),{...e,target:actor}),/delegation/);
  assert.throws(()=>runClaim(structuredClone(g),{...e,hit:{...e.hit,target:e.target}}),/intercepted/);
  const dead=structuredClone(g);dead.players[e.target].life="dead";
  assert.throws(()=>runClaim(dead,e),/delegation/);
  const copy=structuredClone(g);runClaim(copy,e);
  const after=copy.stack.at(-1);
  assert.deepEqual(after,{kind:"applyDamage",hit:{...e.hit,target:e.target},after:"redirect"});
  assert.throws(()=>runClaim(copy,e),/delegation/);
  const next=structuredClone(submit(m,mouCaoDecision(g,2,true,true)).state);
  assert(next.applied.length);next.applied[0].amount++;
  assert.throws(()=>appliedView(next),/Detached applied damage/);
});
