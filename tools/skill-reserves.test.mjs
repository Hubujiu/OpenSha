import {test} from "node:test";
import assert from "node:assert/strict";
import {compileReserves,reserveOperations} from "../engine/skill-dsl/reserves.ts";
import {reservePrograms,stagedPrograms} from "../engine/skill-dsl/installed.ts";
import {balance,ranked,canAlternate,privateView,credit,suitExempt,escrowWindow} from "../engine/skill-dsl/reserve-book.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {skillReserves} from "../content/skill-reserves.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {runReserve,watchPossession} from "../engine/atomic/reserves.ts";
import {reserveMatches} from "../engine/atomic/reserve-check.ts";
import {hand,gear,table,trash} from "../engine/movement.ts";
import {command,project} from "../engine/kernel.ts";
import {encode,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {thirdAt,decideThird} from "../tests/h3-third.ts";
import {kuaiDecision} from "../tests/kuai.ts";

test("typed private and public deposits must recompile to their exact installed owner",()=>{
  assert.deepEqual(compileReserves(structuredClone(skillReserves)),reservePrograms);
  for(const a of reservePrograms){
    assert(Object.isFrozen(a)&&Object.isFrozen(a.cues));
    for(const name of reserveOperations(a))assert(atomicCapabilities.some(op=>op.operation===name),name);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const p=skill.programs.find(x=>x.kind==="reserve").data;
    if(p.trigger==="closing")p.consume[3]++;
    else if(p.trigger==="afterDamage")p.more[3]++;
    else if(p.trigger==="beforeHit")p.inspect[2]="♦";
    else if(p.trigger==="playStart")p.put[4]="♣";
    else if(p.trigger==="targeted")p.select[1]="max";
    else p.onDeath[2]++;
    assert.doesNotThrow(()=>compileReserves([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    a=>a[0].key=a[2].key,a=>a[1].id=a[0].id,a=>a[0].put[2]="public",a=>a[0].select.push("equipment"),
    a=>a[0].when[0]="any",a=>a[0].consume[1]="keep",a=>a[0].cues[1]=a[0].cues[0],a=>a[1].less[2]=0,a=>a[1].less[3]="turn",a=>a[1].less.pop(),
    a=>a[1].more[3]=-1,a=>a[1].more[1]="owned",a=>a[1].more[5]="other",a=>a[2].inspect[0]="public",
    a=>a[2].choice[2]="forced",a=>a[2].prevent[3]="forever",a=>a[2].prevent[4]="",a=>a[3].put[2]="private",
    a=>a[3].put[4]="red",a=>a[3].when[0]="damage",a=>a[3].close[2]="holder",a=>a[3].claim[0]="takeAll",
    a=>a[4].select[0]="owned",a=>a[4].give[1]=1.5,a=>a[5].select[2]="me",a=>a[5].delayed[0]="immediate",
    a=>a[5].give[2]="loseHp",a=>a[5].receive[1]="auto",a=>a[5].host=()=>true,a=>a[5].id=1300000,
  ]){
    const data=structuredClone(skillReserves);mutate(data);
    assert.throws(()=>compileReserves(data),/Invalid skill DSL/,String(mutate));
  }
});

test("ranks include the owner in comparisons, preserve all ties and skip dead seats",()=>{
  assert.deepEqual(ranked(["hand","max","other"],1,[4,5,4,-1]),[]);
  assert.deepEqual(ranked(["hand","max","other"],1,[5,5,5,-1]),[0,2]);
  assert.deepEqual(ranked(["hand","min","all"],0,[1,4,1,-1]),[0,2]);
  assert.equal(canAlternate(false,true,true),false);
  assert.equal(canAlternate(true,false,true),true);
  assert.equal(credit(5,6,true),false);
  assert.equal(credit(5,5,false),false);
  assert.equal(credit(5,5,true),true);
});

test("a staged hand price is silent until paid and never includes equipment",()=>{
  const a=reservePrograms.find(x=>x.trigger==="afterDamage");
  assert.equal(a.less[3],"batch");
  const total=compileReserves([{...a,less:["drawTo","sourceHand",5,"total"]}])[0];
  assert.deepEqual(balance(total,1,10,0),{draw:4,min:0});
  assert.equal(balance(total,5,10,5),undefined);
  for(let n=0;n<=16;n++)for(let source=0;source<=16;source++){
    const batch=balance(a,n,source,n), capped=balance(total,n,source,n);
    assert.equal(batch?.draw??0,Math.max(0,Math.min(5,source-n)));
    assert.equal(capped?.draw??0,Math.max(0,Math.min(5,source)-n));
    for(const result of [batch,capped])assert.equal(result?.min??0,n>source?source+1:0);
  }
  assert.deepEqual(balance(a,1,10,0),{draw:5,min:0});
  assert.deepEqual(balance(a,5,10,5),{draw:5,min:0});
  assert.deepEqual(balance(a,4,8,0),{draw:4,min:0});
  assert.equal(balance(a,4,3,3),undefined);
  assert.deepEqual(balance(a,4,3,4),{draw:0,min:4});
  const m=thirdAt(a.versionKey,1,110);
  const first=submit(m,decideThird(m.state,a.versionKey));
  const next=submit(first,decideThird(first.state,a.versionKey));
  assert.deepEqual(next.state.players[0].hand,m.state.players[0].hand);
  assert.deepEqual(project(next.state).pilot.reserve.selected,m.state.players[0].hand.slice(0,2));
  const restored=restore(m.state.scenario,encode(next));
  const chosen=decideThird(restored.state,a.versionKey);
  const saved=encode(restored);
  assert.equal(trySubmit(restored,{...chosen,actor:1}).accepted,false);
  assert.equal(encode(restored),saved);
  assert.deepEqual(submit(restored,chosen).state.transfers.slice(0,3).map(x=>x.id),m.state.players[0].hand);
});

test("a sealed name stays private and cancelling one use cannot drop outer targets or deferred cleanup",()=>{
  const a=reservePrograms.find(x=>x.trigger==="closing");
  const m=thirdAt(a.versionKey,1,25),g=m.state;
  const hidden=g.hiddenNames[0];
  assert.equal(perspective(g,1).players[hidden.actor].fields,undefined);
  assert.equal("hiddenNames" in perspective(g,hidden.actor),false);
  const choice=g.prompt.options[0].steps[0],use=choice.use;
  assert.equal(choice.stage,"cut");
  const plan=stagedPrograms.find(x=>x.flow==="extend");
  const staged={kind:"staged",id:plan.id,actor:use.actor};
  const outer={kind:"target",use:{...use}},deferred={...staged,stage:"aim",use,open:true};
  const settle={...staged,stage:"settle",seq:g.sequence};
  const nested={...deferred,use:{...use,card:use.card+1}};
  const cleanup=g.stack[choice.start];
  g.stack.unshift(outer);
  g.stack.push(settle,nested,deferred);
  g.prompt=null;
  runReserve(g,{...choice,start:choice.start+1});
  assert(g.stack.includes(outer)&&g.stack.includes(cleanup));
  assert(!g.stack.includes(deferred));
  assert(g.stack.includes(settle)&&g.stack.includes(nested));
  assert(!g.stack.slice(choice.start+1).some(s=>s.kind==="target"&&s.use.card===use.card));
  assert.equal(g.hiddenNames.length,0);
  assert(!g.players[choice.actor].fields.includes(hidden.card));
});

test("the attacker opts in to a private inspection or gets a scoped suit exception",()=>{
  const a=reservePrograms.find(x=>x.trigger==="beforeHit");
  const m=thirdAt(a.versionKey,1,49),g=m.state;
  const action=decideThird(g,a.versionKey);
  const inspected=submit(m,action).state;
  const {owner,target}=project(inspected).pilot.reserve;
  assert.equal(owner,inspected.prompt.actor);
  assert.equal(target,action.actor);
  assert.equal(privateView(owner,owner,false),false);
  assert.equal(privateView(owner,target,true),false);
  assert.equal(perspective(inspected,target).prompt.title,"选择中");
  assert.equal(perspective(inspected,owner).prompt.options.length,1);
  const prevented=submit(m,{...action,index:1}).state;
  assert(suitExempt(prevented.turn.flags,target,1));
  assert(!suitExempt(prevented.turn.flags,owner,1));
  assert(!suitExempt(prevented.turn.flags,target,3));
  assert(!suitExempt([],target,1));
  assert(!escrowWindow(1,2,true,1,true)&&!escrowWindow(1,1,true,0,true)&&!escrowWindow(1,1,false,1,true));
});

test("inspection requires a positive choice and a returned gift cannot regain continuous possession",()=>{
  const a=reservePrograms.find(x=>x.trigger==="alternate");
  const mode=pilotIdentity(5,a.versionKey);
  let m=newMatch(mode,1);
  while(m.state.revision<65)m=submit(m,kuaiDecision(m.state,1));
  const go=kuaiDecision(m.state,1);
  const inspect=restore(mode,encode(submit(m,go)));
  const s=project(m.state),t=project(inspect.state);
  assert.equal(t.pilot.reserve.stage,"return");
  assert.equal(reserveMatches(s,t,command(go)),true);
  assert.equal(reserveMatches(s,t,{...command(go),choice:1}),false);
  const g=submit(inspect,kuaiDecision(inspect.state,1)).state;
  const r=g.players[go.actor].pledges[0];
  watchPossession(g,r.card,hand(r.receiver),table);
  watchPossession(g,r.card,table,gear(r.receiver));
  assert.equal(g.players[go.actor].pledges[0].lost,false);
  watchPossession(g,r.card,gear(r.receiver),trash);
  watchPossession(g,r.card,trash,hand(r.receiver));
  assert.equal(g.players[go.actor].pledges[0].lost,true);
  for(const p of g.players)assert(!("pledges" in perspective(g,p.seat).players[go.actor]));
});
