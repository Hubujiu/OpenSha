import {test} from "node:test";
import assert from "node:assert/strict";
import {skillSequences} from "../content/skill-sequences.ts";
import {compileSequences,sequenceOperations} from "../engine/skill-dsl/sequences.ts";
import {sequencePrograms} from "../engine/skill-dsl/installed.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {interventionFor,repeatFor,helpers,roundAvailable,paymentSize,completeSuits,canRescue,
  remember,atPosition,resumes} from "../engine/skill-dsl/sequence-book.ts";
import {runSequence,recordName,offerIntervention} from "../engine/atomic/sequences.ts";
import {command,project,authorize,certify} from "../engine/kernel.ts";
import {legalActions,perspective,submit,restore,encode} from "../engine/index.ts";
import {caiAt,caiMode} from "../tests/cai-pilot.ts";

const version="msgs-3807-classic",a=interventionFor(version),b=repeatFor(version);
test("declarations and interventions compile as immutable programs with closed costs and distinct cues",()=>{
  assert.deepEqual(compileSequences(structuredClone(skillSequences)),sequencePrograms);
  for(const p of sequencePrograms){
    assert(Object.isFrozen(p)&&Object.isFrozen(p.declare??p.price));
    for(const op of sequenceOperations(p))assert(atomicCapabilities.some(r=>r.operation===op),op);
    const source=JSON.parse(catalogSource);
    const card=source.heroes.flatMap(h=>h.skills).find(s=>s.key===p.key);
    const data=card.programs.find(d=>d.kind==="sequence").data;
    if(data.cues)data.cues.reverse();
    else data.price[3]--;
    assert.doesNotThrow(()=>compileSequences([data]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    p=>p.push(p[0]),([x,y])=>x.id=y.id,([x])=>x.id--,([x])=>x.versionKey+="0",([x])=>x.key="do",
    ([x])=>x.title="",([x])=>x.at="play",([x])=>x.limit="match",([x])=>x.helper[0]="all",
    ([x])=>x.helper[1]="owner",([x])=>x.helper[3]=x.helper[2],([x])=>x.grant[1]=21,
    ([x])=>x.grant[1]=0,([x])=>x.price[3]=5,([x])=>x.price[3]=0,([x])=>x.price[3]=2.1,
    ([x])=>x.price[2]="any",([x])=>x.rescue[2]="酒",([x])=>x.rescue[3]=x.price[5],
    ([x])=>x.callback=()=>0,([x])=>x.handler="native",([,y])=>y.at="start",
    ([,y])=>y.record[0]="others",([,y])=>y.record[2]=["延时"],([,y])=>y.record[2]=["基本","基本"],
    ([,y])=>y.record[2]=[],([,y])=>y.declare[0]="equipment",([,y])=>y.declare.pop(),
    ([,y])=>y.declare[2]="required",([,y])=>y.declare[3]="free",([,y])=>y.cues=[],
    ([,y])=>y.cues.fill("same"),([,y])=>y.cues.push(""),([,y])=>y.cues.push("a","b","c","d","e")
  ]){
    const input=structuredClone(skillSequences);mutate(input);
    assert.throws(()=>compileSequences(input),undefined,String(mutate));
  }
});
test("helper exclusion, round, suit and order limits follow the installed data",()=>{
  assert.deepEqual(helpers([0,2,3,4],2,3),[0,4]);
  assert.deepEqual(helpers([0,2,3,4],2,2),[0,3,4]);
  assert(!roundAvailable(2,8,2,7));assert(!roundAvailable(2,8,1,8));
  assert(roundAvailable(2,8,1,7));
  assert.equal(paymentSize(a,2),2);
  assert.equal(paymentSize(a,9),4);
  assert(!completeSuits(4,[1,2,3]));
  assert(!completeSuits(4,[1,2,3,2]));
  assert(completeSuits(4,[2,0,1,3]));
  for(let i=0;i<16;i++)assert.equal(canRescue(!!(i&1),!!(i&2),!!(i&4),!!(i&8)),i===15);
  const prior=remember(b,["杀"],"杀","基本");
  assert.deepEqual(prior,["杀","杀"]);
  assert.equal(remember(b,prior,"桃","基本"),prior);
  assert.equal(atPosition(b,prior,1),"杀");
  for(const i of [-1,1.5,2])assert.equal(atPosition(b,prior,i),undefined);
  assert.equal(atPosition(b,["酒","酒","酒"],0),undefined);
  assert(resumes(undefined,1)&&resumes(1,1)&&!resumes(1,2));
  const [short,narrow]=structuredClone(skillSequences);
  short.price[3]=2;narrow.cues=["only"];narrow.record[2]=["锦囊"];
  const [x,y]=compileSequences([short,narrow]);
  assert.equal(paymentSize(x,9),2);
  assert.deepEqual(remember(y,[],"杀","基本"),[]);
  assert.deepEqual(remember(y,["决斗"],"南蛮入侵","锦囊"),["决斗"]);
});
test("repeating a name binds each material and target separately, preserving quota and fresh targets",()=>{
  const m=caiAt(1,17),s=project(m.state);
  assert.deepEqual(s.series.menu.choices,[53,53,46,46]);
  assert.deepEqual(s.series.menu.targets,[[1],[4],[1],[4]]);
  assert.deepEqual(s.pilot.declaration.prior,["杀","南蛮入侵"]);
  assert.deepEqual(perspective(m.state,2).prompt.options,[]);
  for(const act of legalActions(m.state)){
    const c=command(act);
    authorize(s,c);
    const done=submit(m,act),next=project(done.state),r=next.series.notice;
    certify(s,next,c);
    if(act.index===4){
      assert(!r);assert(!next.pilot.declaration);
      continue;
    }
    assert.equal(r.branch,"first");
    assert.deepEqual(r.cards,[s.series.menu.choices[act.index]]);
    assert.deepEqual(r.targets,s.series.menu.targets[act.index]);
    assert.equal(done.state.turn.attacks,m.state.turn.attacks);
    if(act.index!==0)continue;
    assert.equal(next.pilot.declaration.name,"南蛮入侵");
    assert.equal(next.pilot.declaration.position,1);
    assert.deepEqual(next.pilot.declaration.cards,[46]);
    assert.deepEqual(restore(caiMode,encode(done)).state,done.state);
    const second=submit(done,legalActions(done.state)[0]);
    assert.equal(project(second.state).series.notice.branch,"second");
    assert.equal(second.state.turn.attacks,m.state.turn.attacks);
  }
});
test("a declined rescue consumes only its event. A granted rescue consumes the round before private payment",()=>{
  const m=caiAt(1,19),g=m.state,s=project(g),options=legalActions(g);
  assert.deepEqual(s.series.menu.choices,[3,4,5,0]);
  const declined=submit(m,options.at(-1)),r=declined.state.series.find(w=>w.id===a.id);
  assert.equal(r.declined,s.series.menu.event);assert.equal(r.spent,undefined);
  const duplicate=structuredClone(g);delete duplicate.prompt;
  duplicate.series=structuredClone(declined.state.series);
  offerIntervention(duplicate);assert(!duplicate.prompt);
  for(const opt of options.slice(0,-1)){
    let done=submit(m,opt);
    const payer=s.series.menu.choices[opt.index]-1;
    assert.equal(done.state.series.find(w=>w.id===a.id).spent,g.turn.round);
    assert.equal(done.state.players[payer].hand.length,g.players[payer].hand.length+4);
    assert.deepEqual(perspective(done.state,s.actor).prompt.options,[]);
    for(let i=0;i<4;i++){
      const v=project(done.state).series.menu;
      assert.equal(v.helper,payer);assert.equal(v.selected.length,i);
      assert(!v.choices.some(k=>v.selected.includes(k)));
      assert.deepEqual(restore(caiMode,encode(done)).state,done.state);
      done=submit(done,legalActions(done.state)[0]);
    }
    const out=project(done.state).series.notice;
    assert.equal(out.cards.length,4);assert.equal(new Set(out.cards).size,4);
    assert(!done.state.series.some(w=>w.due));
  }
});
test("expired events, tampered prompt provenance and detached actions fail before reuse",()=>{
  const g=structuredClone(caiAt(1,19).state),e=g.prompt.options[0].steps[0];
  delete g.prompt;
  for(const change of [{id:0},{seq:e.seq-1},{helper:0},{helper:e.patient},{stage:"recall"}]){
    const snapshot=structuredClone(g);
    assert.throws(()=>runSequence(g,{...e,...change}));
    assert.deepEqual(g,snapshot);
  }
  const paid=structuredClone(caiAt(1,21).state);
  paid.prompt.options[1].steps[0].cards[0]++;
  assert.throws(()=>project(paid),/Unbound sequence option/);
  const repeat=structuredClone(caiAt(1,18).state);
  repeat.seriesNotice.targets=[];
  assert.throws(()=>project(repeat),/Detached declared card/);
  const end=structuredClone(caiAt(1,18).state),before=structuredClone(end.series);
  recordName(end,0);assert.deepEqual(end.series,before);
});
