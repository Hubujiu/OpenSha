import {test} from "node:test";
import assert from "node:assert/strict";
import {skillStrikes} from "../content/skill-strikes.ts";
import {compileStrikes,strikeOperations} from "../engine/skill-dsl/strikes.ts";
import {strikePrograms} from "../engine/skill-dsl/installed.ts";
import {strikeById,strikeFor,permittedTarget,normalizeStrike,refused,revealCount,resolvePlan,matchBonus} from "../engine/skill-dsl/strike-book.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {denySuit,resolveStrikeChoice,strikeTiming} from "../engine/atomic/strikes.ts";
import {project,authorize,command,certify} from "../engine/kernel.ts";
import {useTimings} from "../engine/model.ts";
import {encode,restore,submit,trySubmit,perspective,legalActions} from "../engine/index.ts";
import {ma,huang,at07,decide07} from "../tests/h207.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

test("attack clauses require exact scopes, distinct private choices and a registered canonical version",()=>{
  assert.deepEqual(compileStrikes(structuredClone(skillStrikes)),strikePrograms);
  for(const a of strikePrograms){
    assert.equal(strikeById(a.id),strikeFor(a.versionKey));
    assert(Object.isFrozen(a)&&Object.isFrozen(a.plans??a.reveal));
    for(const op of strikeOperations(a))assert(atomicCapabilities.some(entry=>entry.operation===op),op);
    const source=JSON.parse(catalogSource);
    const sk=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const row=sk.programs.find(p=>p.kind==="strike").data;
    if(row.strike==="eachTarget")row.plans.reverse();
    else row.reveal[4]++;
    assert.doesNotThrow(()=>compileStrikes([row]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const change of [
    a=>a[0].id=a[1].id,a=>a[0].versionKey=a[1].versionKey,a=>a[0].key=a[1].key,a=>a[0].at="use",
    a=>a[0].plans.pop(),a=>a[0].plans[1].label=a[0].plans[0].label,a=>a[0].contest[3]=a[0].plans[0].cue,
    a=>a[0].plans[0].reward[1]="all",a=>a[0].plans[1].reward[1]=21,a=>a[0].plans[0].reward[0]="callback",
    a=>a[0].apply.pop(),a=>a[0].contest[0]="public",a=>a[1].record[1]="response",
    a=>a[1].deny[2]="allUses",a=>a[1].reveal[2]=4,a=>a[1].reveal[4]=0,a=>a[1].expire="turn",
    a=>a[1].filter[1]="all",a=>a[1].handler=()=>{},a=>a[1].record.push("derived"),
  ]){
    const changed=structuredClone(skillStrikes);change(changed);
    assert.throws(()=>compileStrikes(changed),/Invalid skill DSL/,String(change));
  }
});

test("the compiled plan list, target guard, reveal penalty and damage scale drive execution",()=>{
  const data=structuredClone(skillStrikes);
  data[0].plans.push({label:"丙",cue:"third",reward:["draw",3]});
  data[1].reveal[2]=2;
  data[1].reveal[4]=3;
  const [choice,marks]=compileStrikes(data);
  assert(permittedTarget(choice,[1,2],2));
  assert(!permittedTarget(marks,[1,2],2));
  assert(!permittedTarget(choice,[1,2],3));
  assert.equal(resolvePlan(choice,2,2),undefined);
  assert.deepEqual(resolvePlan(choice,2,1).reward,["draw",3]);
  assert.equal(revealCount(marks,4),2);
  assert.equal(matchBonus(marks,[0,1],[1,1,2]),6);
  assert.equal(normalizeStrike(true,false,"雷杀"),"杀");
  assert.equal(normalizeStrike(false,false,"雷杀"),"雷杀");
  assert.equal(normalizeStrike(true,true,"火杀"),"火杀");
});

test("counter menu hides the committed plan, cold recovery and stale choices retain the seal",()=>{
  const m=at07(ma,8),actions=legalActions(m.state);
  const [left,right]=actions.map(a=>submit(m,a));
  assert.deepEqual(perspective(left.state,1),perspective(right.state,1));
  assert.equal(project(left.state).pilot.strike.menu.plan,1);
  assert.equal(project(right.state).pilot.strike.menu.plan,2);
  for(const answered of [left,right]){
    const archive=encode(answered);
    assert.deepEqual(restore(pilotIdentity(5,ma),archive).state,answered.state);
    for(const action of actions){
      const bad=trySubmit(answered,action);
      assert(!bad.accepted);assert.equal(encode(bad.match),archive);
    }
    assert.throws(()=>resolveStrikeChoice(answered.state,m.state.prompt.options[0].steps[0]),/Expired sealed/);
    assert(!answered.state.events.some(e=>e.type==="skill"&&e.origin?.versionKey===ma));
  }
  const block=submit(left,legalActions(left.state)[0]),draw=submit(right,legalActions(right.state)[0]);
  assert.equal(draw.state.players[0].hand.length,block.state.players[0].hand.length+2);
  assert.equal(draw.state.players[1].hp,block.state.players[1].hp);
  assert(block.state.players[1].mountedSilence);
});

test("suit denial binds a single effective material to one target and one use, including raw commands",()=>{
  const m=at07(huang,8),g=m.state,s=project(g);
  const id=s.pilot.strike.evading;
  assert(id>0);
  assert(denySuit(g,id,1,{card:61}));
  assert(!denySuit(g,id+1,1,{card:61}));
  assert(!denySuit(g,id,2,{card:61}));
  assert(!denySuit(g,id,1,{card:61,materials:[61,85]}));
  assert(!refused([2,3],[]));
  assert.throws(()=>authorize(s,command({type:"respond",actor:1,at:8,card:61})));
  assert.doesNotThrow(()=>authorize(s,command(decide07(g,huang))));
  const next=project(submit(m,decide07(g,huang)).state);
  assert.deepEqual(next.pilot.strike.locks,[]);
  assert.deepEqual(next.pilot.strike.banks,[]);
  assert.deepEqual(s.pilot.strike.locks[0].suits,[2,3]);
});

test("suppression prevents offers and recording, declining retains marks and a multi-target use cannot activate",()=>{
  for(const key of [ma,huang]){
    const m=at07(key,7),g=m.state;
    const e=g.prompt.options[0].steps[0],u=e.use;
    g.prompt=null;
    g.players[0].mountedSilence=true;
    const before=structuredClone(g.strikes);
    strikeTiming(g,u,useTimings[4]);
    assert.equal(g.prompt,null);
    assert.throws(()=>resolveStrikeChoice(g,e),/Inactive/);
    assert.deepEqual(g.strikes,before);
    delete g.players[0].mountedSilence;
    if(key===huang){
      strikeTiming(g,{...u,chosen:[u.target,2]},useTimings[4]);
      assert.equal(g.prompt,null);
      resolveStrikeChoice(g,{...e,accept:false});
      strikeTiming(g,u,useTimings[11]);
      assert.deepEqual(g.strikes.listeners[0].marks,["♣","♦"]);
    }
  }
});

test("a reveal across refill reserves every physical card once before settling",()=>{
  const m=at07(huang,7),g=m.state;
  const listener=g.strikes.listeners[0];
  listener.marks=["♠","♥","♣","♦"];
  g.drawPile=[g.drawPile.at(-1)];
  g.discardPile=[1,7];
  g.transfers=[];
  const action=g.prompt.options[0].steps[0];
  g.prompt=null;
  resolveStrikeChoice(g,action);
  const note=g.strikeRecords.find(n=>n.kind==="publish");
  assert.equal(note.shown.length,3);
  assert.equal(new Set(note.shown).size,3);
  assert.equal(note.bonus,3);
  assert.deepEqual(g.transfers.filter(x=>x.src!==1).map(x=>[x.src,x.dst]),
    [[0,2],[0,2],[0,2],[2,1],[2,1],[2,1]]);
  const pending=g.stack.find(e=>e.kind==="target"&&e.use.strikeId===note.serial);
  assert.equal(pending.use.bonus,(action.use.bonus??0)+3);
});

test("a genuine declaration and its frozen history reject inconsistent revealed groups or cues",()=>{
  const m=at07(huang,7),a=decide07(m.state,huang),s=project(m.state),n=project(submit(m,a).state);
  certify(s,n,command(a));
  for(const change of [
    w=>w.notes[0].cue+="-x",w=>w.notes[0].serial++,w=>w.notes[0].shown.push(w.notes[0].shown[0]),
    w=>w.locks[0].suits.reverse(),w=>w.banks[0].suits.pop(),w=>w.evading++,w=>w.evading=0,
  ]){
    const t=structuredClone(n);change(t.pilot.strike);
    assert.throws(()=>certify(s,t,command(a)),/targeted strike receipt/);
  }
});
