import assert from "node:assert/strict";
import {test} from "node:test";
import {skillDelays} from "../content/skill-delays.ts";
import {compileDelays,delayOperations} from "../engine/skill-dsl/delays.ts";
import {delayPrograms} from "../engine/skill-dsl/installed.ts";
import {discardOrigin,delayKind,availableDelay,judgeOpening,rewardMiss,startMark} from "../engine/skill-dsl/delay-book.ts";
import {reserveDiscard,removeOffer} from "../engine/atomic/delay-ledger.ts";
import {delayConversion,clearDelay} from "../engine/atomic/delays.ts";
import {delayMatches} from "../engine/atomic/delay-check.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {project,command,checkOpening} from "../engine/kernel.ts";
import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const [reuse,clear]=delayPrograms;
test("both delayed-trick programs are closed data, immutably recompiled at admission",()=>{
  const rows=structuredClone(skillDelays),compiled=compileDelays(rows);
  assert.deepEqual(compiled,delayPrograms);
  rows[0].watch[2]="red";
  assert.equal(compiled[0].watch[2],"black");
  for(const a of compiled){
    assert(Object.isFrozen(a)&&Object.isFrozen(a.play)&&Object.isFrozen(a.choose));
    for(const op of delayOperations(a))assert(atomicCapabilities.some(d=>d.operation===op),op);
    const payload=JSON.parse(catalogSource);
    const skill=payload.heroes.flatMap(h=>h.skills).find(row=>row.key===a.key);
    const b=skill.programs.find(d=>d.kind==="delay").data;
    if(b.delayRule==="reuse")b.watch[2]="red";else b.after[2]=2;
    assert.doesNotThrow(()=>compileDelays([b]));
    assert.throws(()=>admitCatalog(JSON.stringify(payload)),/altered version/);
  }
  for(const change of [x=>x[0].watch[0]="table",x=>x[0].watch[1]="weapon",x=>x[0].watch[2]="any",
    x=>x[0].watch.pop(),x=>x[0].choose[0]="owner",x=>x[0].choose[1]="duplicate",x=>x[0].play[1]="杀",
    x=>x[1].after[0]="always",x=>x[1].after[1]="drawTarget",x=>x[1].after[2]=0,x=>x[1].after[2]=1.5,
    x=>x[1].after[2]=10,x=>x[1].after[3]=x[1].play[2],x=>x[1].at="discarded",x=>x[1].play[1]="决斗",
    x=>x[1].id=2500000,x=>x[1].id=x[0].id,x=>x[1].key=x[0].key,x=>x[0].key="msgs-1-classic/sk-44",
    x=>x.push({...x[0],key:x[0].key+"1",id:2400044}),x=>x[0].callback=()=>{},x=>x[0].hook="js"]){
    const bad=structuredClone(skillDelays);
    change(bad);
    assert.throws(()=>compileDelays(bad));
  }
});

test("print and payment constraints are executable data",()=>{
  const [r,c]=compileDelays([{...reuse,watch:["hand","trick","red","afterRequiredDiscards"],
    play:["sameCard","乐不思蜀","place"]},{...clear,play:["virtual","火杀","use"],
    after:["noDamage","drawOwner",3,"miss"]}]);
  assert.equal(delayKind(r),0);
  assert.equal(delayKind(reuse),1);
  assert(discardOrigin(r,1,1,1,3,true));
  assert(!discardOrigin(r,1,1,1,2,true));
  assert(!discardOrigin(r,1,2,1,3,true));
  assert(!discardOrigin(r,1,1,1,3,false));
  assert(!discardOrigin(r,1,1,0,3,true));
  assert(availableDelay(r,1,2,[1]));
  assert(!availableDelay(r,1,2,[0]));
  assert(!availableDelay(r,1,1,[]));
  assert(judgeOpening(c,1,2,[startMark(c,0)],1,false));
  assert(!judgeOpening(c,1,2,[startMark(c,1)],1,false));
  assert(!judgeOpening(c,1,2,[],1,true));
  assert.equal(rewardMiss(c,0),3);
  assert.equal(rewardMiss(c,1),0);
});

test("a card that leaves and returns needs a fresh discard event",()=>{
  const g={turn:{number:7,flags:[]},players:[{general:{versionKey:reuse.versionKey}}]};
  reserveDiscard(g,reuse,0,13,16,0);
  assert.throws(()=>reserveDiscard(g,reuse,0,13,17,1));
  assert.throws(()=>reserveDiscard(g,reuse,0,21,16,1));
  reserveDiscard(g,reuse,0,21,17,1);
  removeOffer(g,13);
  reserveDiscard(g,reuse,0,13,18,3);
  assert.deepEqual(g.discardOffers.map(r=>[r.card,r.seq]),[[21,17],[13,18]]);
  assert.deepEqual(g.newDiscards.map(r=>r.seq),[16,17,18]);
});

test("opening and both private menus reject forged sources, stale continuations and altered declarations",()=>{
  const mode=pilotIdentity(5,reuse.versionKey);
  let m=newMatch(mode,0);
  const initial=project(m.state);
  for(const k of ["judgment","suitWindow","delayWindow"]){
    const bad=structuredClone(initial);
    bad.pilot[k].program=reuse.id;
    assert.throws(()=>checkOpening(bad),/initial/);
  }
  let placed=false,cleared=false;
  while(m.state.prompt&&m.state.revision<300){
    const g=m.state,q=g.prompt,view=perspective(g,q.actor),s=project(g);
    assert(!Object.hasOwn(view.turn,"discardOffers"));
    const i=view.candidates.findIndex(h=>h.versionKey===reuse.versionKey);
    const active=s.pilot.delayWindow.program;
    const a=g.draft&&i>=0?view.actions[i]:active?view.actions[0]:chooseBotAction(view);
    if(active){
      const w=s.pilot.delayWindow;
      if(active===reuse.id){
        assert(!delayConversion(g,q.actor,w.current+1,w.menu[0],g.sequence));
        assert(!delayConversion(g,q.actor,w.current,w.menu[0],g.sequence-1));
      }else{
        assert(!clearDelay(g,q.actor,w.menu[0],g.sequence-1));
        cleared=true;
      }
      for(const patch of [{program:0},{actor:99},{seq:g.sequence-1},{card:999}]){
        const bad=structuredClone(g);
        Object.assign(bad.prompt.options[0].steps[0],patch);
        assert.throws(()=>project(bad));
      }
    }
    m=submit(m,a);
    if(active===reuse.id){
      const t=project(m.state),c=command(a),bad=structuredClone(m.state);
      assert(t.pilot.delayWindow.declared);
      assert(delayMatches(s,t,c));
      assert(!delayMatches(s,t,{...c,choice:s.count-1}));
      bad.delayDeclaration.target+=1;
      assert.throws(()=>project(bad),/declaration/);
      placed=true;
    }
    if(placed&&cleared)return;
  }
  assert.fail("Unreached declaration or attack");
});
