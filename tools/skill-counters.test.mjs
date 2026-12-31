import assert from "node:assert/strict";
import {test} from "node:test";
import {skillCounters} from "../content/skill-counters.ts";
import {compileCounters,counterOperations,paidColour,compareHands,reactionMenu,scoped,
  cardCode,decodeCard} from "../engine/skill-dsl/counters.ts";
import {counterPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {bindDamage,queueReaction,resumeReaction,discardOptions} from "../engine/atomic/counters.ts";
import {project,checkOpening} from "../engine/kernel.ts";
import {newMatch,perspective,submit,chooseBotAction} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const [a]=counterPrograms,mode=pilotIdentity(5,a.versionKey);
test("damage program closes over bounded instructions and rechecks official identity",()=>{
  const x=structuredClone(skillCounters),book=compileCounters(x);
  assert.deepEqual(book,counterPrograms);
  x[0].order.reverse();x[0].damage[1]=3;
  assert.equal(book[0].damage[1],1);
  assert(Object.isFrozen(book[0].follow[1]));
  for(const name of counterOperations(a))assert(atomicCapabilities.some(d=>d.operation===name),name);
  for(const change of [b=>b.order[1]="discard",b=>b.order.splice(1),b=>b.order.push("end"),
    b=>b.follow.push(b.follow[0]),b=>b.discard[0]="any",b=>b.discard[3]="known",b=>b.damage[1]=0,
    b=>b.damage[1]=10,b=>b.damage[1]=1.5,b=>b.damage[0]="self",b=>b.follow[0][1]="equalHands",
    b=>b.follow[0][2]="discard",b=>b.follow[0][3]=b.discard[6],b=>b.follow[1][3]="",
    b=>b.id=2599999,b=>b.id=2700000,b=>b.key="msgs-112-classic/sk-123",b=>b.counterRule="before",
    b=>b.callback="run",b=>b.execute=()=>{}]){
    const edited=structuredClone(a);change(edited);assert.throws(()=>compileCounters([edited]),/Invalid skill DSL/);
  }
  assert.throws(()=>compileCounters([a,{...a,key:a.key+"1",id:a.id+1}]));
  const payload=JSON.parse(catalogSource);
  const own=JSON.parse(catalogSource),program=own.heroes.find(h=>h.versionKey===a.versionKey)
    .skills.find(s=>s.key===a.key).programs[0];
  program.data.damage[1]=2;
  assert.doesNotThrow(()=>compileCounters([program.data]));
  assert.throws(()=>admitCatalog(JSON.stringify(own)),/altered version/);
  const foreign=payload.heroes.find(h=>h.versionKey==="msgs-14393-classic");
  const forged={...a,versionKey:foreign.versionKey,key:foreign.skills[0].key};
  assert.doesNotThrow(()=>compileCounters([forged]));
  foreign.skills[0].programs=[{kind:"counter",data:forged}];
  assert.throws(()=>admitCatalog(JSON.stringify(payload)),/altered version/);
});

test("order, personal scope, colour, comparison and absence of follow-ups come from data",()=>{
  const b=structuredClone(a);
  b.order.reverse();b.discard[0]="source";b.follow[0][1]="red";b.follow[1][1]="fewerHands";
  const [alt]=compileCounters([b]);
  assert.deepEqual(reactionMenu(alt,true,true),[2,1,0]);
  assert.deepEqual(reactionMenu(alt,false,false),[]);
  assert.deepEqual(reactionMenu(a,true,false),[1,0]);
  assert.deepEqual(reactionMenu(a,false,true),[2,0]);
  assert(!scoped(alt,1,0,1)&&scoped(alt,1,0,0)&&!scoped(alt,0,null,0));
  assert(scoped(a,3,null,3)&&!scoped(a,2,3,0));
  assert(paidColour(alt,false)&&!paidColour(alt,true));
  assert(compareHands(alt,1,2)&&!compareHands(alt,2,2));
  const [none]=compileCounters([{...b,follow:[]}]);
  assert(!paidColour(none,true)&&!paidColour(none,false)&&!compareHands(none,1,2));
  assert(!counterOperations(none).includes("followOnce"));
  for(let target=0;target<10;target++)for(let i=-1;i<162;i++){
    const card=i<0?null:i;
    assert.deepEqual(decodeCard(cardCode(target,card)),{target,card});
  }
});
function dealt(){
  let m=newMatch(mode,0);
  while(m.state.draft){
    const v=perspective(m.state,m.state.prompt.actor),k=v.candidates.findIndex(h=>h.versionKey===a.versionKey);
    m=submit(m,k<0?chooseBotAction(v):v.actions[k]);
  }
  const g=structuredClone(m.state),owner=g.players.findIndex(p=>p.general?.versionKey===a.versionKey);
  assert(owner>=0);
  return {g,owner};
}
test("nested debit binds a distinct ticket, conceals hands and blocks out-of-order replies",()=>{
  const {g,owner}=dealt(),source=(owner+1)%5;
  g.prompt=null;
  const issue=(from,index)=>{
    g.sequence++;
    g.applied=[{source:from,target:owner,amount:2,turn:g.turn.number,index}];
    return bindDamage(g);
  };
  const parent=issue(source,0),child=issue(owner,1);
  const [inner,outer]=g.counterPending;
  assert.equal(outer.seq,parent);assert.equal(inner.seq,child);
  assert.equal(outer.amount,2);
  const options=discardOptions(g,outer,a,"pay").filter(o=>o.target===source);
  assert.equal(options.filter(o=>o.card===undefined).length,1);
  assert(options.every(o=>!g.players[source].hand.includes(o.card)));
  const mine=discardOptions(g,inner,a,"pay");
  assert.deepEqual(mine.map(o=>o.card),[...g.players[owner].hand,...Object.values(g.players[owner].equipment)]);
  queueReaction(g,parent);
  const early=g.stack.pop();
  assert.throws(()=>resumeReaction(g,early),/Detached/);
  queueReaction(g,child);resumeReaction(g,g.stack.pop());
  const decline=g.prompt.options.at(-1).steps[0];
  assert.equal(decline.value,0);
  g.prompt=null;resumeReaction(g,decline);
  assert.deepEqual(g.counterPending,[outer]);
  assert.throws(()=>resumeReaction(g,decline),/Detached/);
  resumeReaction(g,early);
  assert.equal(g.prompt.actor,owner);
});
test("opening and private continuations reject unattached counter windows",()=>{
  const s=project(newMatch(mode,1).state);
  checkOpening(s);
  s.counterWindow.clock=1;
  assert.throws(()=>checkOpening(s));
  const {g,owner}=dealt();
  g.prompt=null;g.sequence++;
  g.applied=[{source:null,target:owner,amount:1,turn:g.turn.number,index:0}];
  queueReaction(g,bindDamage(g));resumeReaction(g,g.stack.pop());
  assert.deepEqual(g.prompt.options.map(o=>o.steps[0].value),[1,0]);
  g.prompt.options[1].steps[0].seq++;
  assert.throws(()=>project(g),/Mixed damage response/);
});
