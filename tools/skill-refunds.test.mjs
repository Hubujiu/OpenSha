import assert from "node:assert/strict";
import {test} from "node:test";
import {skillRefunds} from "../content/skill-refunds.ts";
import {compileRefunds,refundOperations,recipientAllowed,refundAvailable,
  returnDebt,rewardsDraw,singleBatch} from "../engine/skill-dsl/refunds.ts";
import {refundPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {discardRefund,refundView} from "../engine/atomic/refunds.ts";
import {project,checkOpening} from "../engine/kernel.ts";
import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const [a]=refundPrograms,mode=pilotIdentity(5,a.versionKey);
test("single-discard program validates fixed costs, effects and canonical identity",()=>{
  const input=structuredClone(skillRefunds),book=compileRefunds(input);
  assert.deepEqual(book,refundPrograms);
  input[0].settle[1][2]=3;
  assert.equal(book[0].settle[1][2],1);
  assert(Object.isFrozen(book[0].offer)&&Object.isFrozen(book[0].settle[0]));
  for(const name of refundOperations(a))assert(atomicCapabilities.some(d=>d.operation===name),name);
  for(const change of [b=>b.batch[0]="use",b=>b.batch[1]="deck",b=>b.batch[2]=2,
    b=>b.limit[0]="turn",b=>b.limit[1]="owner",b=>b.limit[2]=0,b=>b.limit[3]="decline",
    b=>b.settle.reverse(),b=>b.settle.shift(),b=>b.settle=[],b=>b.settle.push(b.settle[1]),
    b=>b.settle[0][2]="anotherCard",b=>b.settle[1][1]="recipient",b=>b.settle[1][2]=2,
    b=>b.scope="all",b=>b.offer[1]=b.offer[2],b=>b.offer[3]="bad id",b=>b.offer.pop(),
    b=>b.refundRule="beforeDiscard",b=>b.id=2700000,b=>b.id=2800000,b=>b.id=2700001.1,
    b=>b.key="msgs-112-classic/sk-123",b=>b.callback="run",b=>b.execute=()=>{}]){
    const edited=structuredClone(a);change(edited);assert.throws(()=>compileRefunds([edited]),/Invalid skill DSL/);
  }
  assert.throws(()=>compileRefunds([a,{...a,key:a.key+"1",id:a.id+1}]));
  const payload=JSON.parse(catalogSource);
  const foreign=payload.heroes.find(h=>h.versionKey==="msgs-14393-classic");
  const forged={...a,versionKey:foreign.versionKey,key:foreign.skills[0].key};
  assert.doesNotThrow(()=>compileRefunds([forged]));
  foreign.skills[0].programs=[{kind:"refund",data:forged}];
  assert.throws(()=>admitCatalog(JSON.stringify(payload)),/altered version/);
  const own=JSON.parse(catalogSource),program=own.heroes.find(h=>h.versionKey===a.versionKey)
    .skills.find(s=>s.key===a.key).programs[0];
  program.data.scope="other";
  assert.doesNotThrow(()=>compileRefunds([program.data]));
  assert.throws(()=>admitCatalog(JSON.stringify(own)),/altered version/);
});
test("batch completion, recipient scope, credit and bonus depend on compiled data",()=>{
  for(const scope of ["any","owner","other"])for(const reward of [true,false]){
    const [b]=compileRefunds([{...a,scope,settle:a.settle.slice(0,reward?2:1)}]);
    assert.equal(rewardsDraw(b),reward);
    assert.equal(refundOperations(b).includes("draw"),reward);
    for(const j of [0,1]){
      const eligible=scope==="any"||scope===(j===0?"owner":"other");
      assert.equal(recipientAllowed(b,0,j),eligible);
      assert.equal(refundAvailable(b,0,j,[1-j]),eligible);
      assert(!refundAvailable(b,0,j,[j]));
      assert.equal(returnDebt(b,j===0,true),reward&&j===0?2:1);
      assert.equal(returnDebt(b,j===0,false),1);
    }
    for(const [width,paid,debt] of [[1,1,0],[1,0,1],[2,2,0],[2,1,0],[0,0,0],[1,2,0],[1,1,1]])
      assert.equal(singleBatch(b,width,paid,debt),width===1&&paid===1&&!debt);
  }
});
test("a real private return cannot be replayed, retargeted or detached from its batch",()=>{
  let m=newMatch(mode,8);
  const s=project(m.state);checkOpening(s);
  s.refund.program=a.id;
  assert.throws(()=>checkOpening(s));
  while(m.state.prompt&&!m.state.discardBatch?.pending){
    const g=m.state,v=perspective(g,g.prompt.actor);
    const k=g.prompt.kind==="draft"?v.candidates.findIndex(c=>c.versionKey===a.versionKey):-1;
    m=submit(m,k<0?chooseBotAction(v):v.actions[k]);
  }
  const g=structuredClone(m.state),q=g.prompt;
  assert(g.discardBatch.pending);
  const action=q.options[0].steps[0];
  assert.equal(refundView(g).card,action.card+1);
  assert.throws(()=>discardRefund(g,action),/Expired/);
  for(const field of ["round","anchor","turn","owner","card","recipient","program"]){
    const changed=structuredClone(g);
    changed.prompt.options[0].steps[0][field]++;
    assert.throws(()=>refundView(changed),/Invalid return ballot/);
    changed.revision++;
    assert.throws(()=>discardRefund(changed,changed.prompt.options[0].steps[0]),/Expired/);
  }
  g.revision++;
  const absent=structuredClone(g);absent.discardPile=absent.discardPile.filter(x=>x!==action.card);
  assert.throws(()=>discardRefund(absent,action),/Expired/);
  const detached=structuredClone(g);delete detached.discardBatch;
  assert.throws(()=>refundView(detached),/Detached/);
  g.prompt=null;g.transfers=[];
  discardRefund(g,action);
  assert(g.players[action.recipient].hand.includes(action.card));
  assert.throws(()=>discardRefund(g,action),/Expired/);
});
