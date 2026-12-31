import assert from "node:assert/strict";
import test from "node:test";
import {loadObservedHost} from "./effect-runtime/observe.mjs";
import {recorder} from "./effect-runtime/record.mjs";
import {decode,samples} from "./effect-runtime/samples.mjs";
import {addresses} from "./effect-runtime/addresses.mjs";
import {deliveries,joinCoverage,requireLiveShapes,shapeReader} from "./effect-runtime/coverage.mjs";

const host=await loadObservedHost();
const {effectContract}=await import("../engine/atomic/effect-contracts.ts");
const table=()=>({players:[{seat:0},{seat:1}],stack:[],
  scenario:{identity:true,cards:Array(10).fill({})},rules:{rules:[]}});
const draw=()=>({kind:"draw",actor:1,count:1});

test("real delivery requires an active pop of the same ticket in the attributed game",()=>{
  const one={required:["kind","actor","count"],optional:[],literalFields:{kind:["draw"]},id:"draw-fixture"};
  const many={...one,required:[...one.required,"extra"],id:"draw-other"};
  const effects=[{kind:"draw",shapes:[one,many]}];
  const read=shapeReader(effects),run=recorder(host,effectContract,read);
  const g={...table(),result:null,revision:4};
  run.play(()=>{
    host.port.enqueueEffects(g,draw(),draw(),draw());
    host.port.peekEffect(g);
    host.port.removeEffect(g,0);
    host.port.popEffect(g);
    g.result=0;
    host.port.popEffect(g);
  });
  const data={...run.report(),games:[{first:0,paths:1,moves:4}]};
  const probes=[one,many].map((s,i)=>({kind:"draw",label:"draw/"+i,shape:s.id}));
  const map=joinCoverage({effects},data,probes);
  assert.deepEqual([map.runtime.live,map.runtime.terminal,map.runtime.probeShapes],[1,1,2]);
  assert.equal(map.effects[0].liveShapes,1);
  assert.deepEqual(map.effects[0].shapes[0].delivery.first,{game:0,revision:4,segment:0,offset:2});
  assert.equal(map.effects[0].shapes[1].delivery,undefined);
  assert.throws(()=>requireLiveShapes(map),/Missing live delivery draw-other/);
  const single=joinCoverage({effects:[{kind:"draw",shapes:[one]}]},data,[probes[0]]);
  assert.doesNotThrow(()=>requireLiveShapes(single));
  assert.throws(()=>joinCoverage({effects},data,probes.slice(1)),/Missing shape probe/);
  assert.throws(()=>joinCoverage({effects},data,[probes[1],probes[1]]),/Duplicate shape probe/);
  assert.throws(()=>deliveries({...data,games:[]}));
  const wrong=structuredClone(data);
  wrong.paths[0].steps[2].expected.delivered=[99];
  assert.throws(()=>deliveries(wrong),/Missing delivered ticket/);
  const cancelled=structuredClone(data);
  cancelled.paths[0].steps.at(-1).unwind=false;
  assert.throws(()=>deliveries(cancelled),/Missing live delivery/);
  assert.throws(()=>shapeReader([{kind:"draw",shapes:[one,one]}])(draw()),/unique checked/);
  assert.throws(()=>read({...draw(),forged:1}),/unique checked/);
});

test("identical commands have separate occurrence tickets and the real callback runs just once per entry",()=>{
  const run=recorder(host,effectContract),g=table(),visits=[];
  const a=draw(),b=draw(),c=draw(),d=draw();
  run.play(()=>{
    const p=host.port;
    p.enqueueEffects(g,a,b);
    p.insertEffects(g,1,c);
    p.replaceEffect(g,1,d);
    p.retainEffects(g,(e,i,array)=>{
      assert.equal(array,g.stack);
      visits.push(e);
      return i!==1;
    });
    assert.equal(p.peekEffect(g),b);
    assert.equal(p.popEffect(g),b);
    p.removeEffect(g,0);
  });
  assert.equal(visits.length,3);
  assert.equal(visits[0],a);assert.equal(visits[1],d);assert.equal(visits[2],b);
  const {paths,counts}=run.report();
  assert.equal(paths.length,1);
  const {steps}=paths[0];
  assert.deepEqual(steps.map(s=>s.expected.pending),[[1,2],[1,3,2],[1,4,2],[1,2],[1],[]]);
  assert.deepEqual(steps.flatMap(s=>s.expected.delivered),[2]);
  assert.deepEqual(steps.map(s=>decode(s.edit).op),["push","insert","replace","retain","pop","erase"]);
  assert.deepEqual(decode(steps[3].edit).keep,[true,false,true]);
  assert.equal(counts.peek,1);
  assert.equal(g.stack.length,0);
});

test("a failed host call cannot leak observation into a new game",()=>{
  const run=recorder(host,effectContract),g=table();
  assert.throws(()=>run.play(()=>host.port.removeEffect(g,0)),/Invalid effect stack index/);
  const past=draw();
  host.port.enqueueEffects(g,past);
  assert.deepEqual(run.report().paths,[]);
  run.play(()=>assert.equal(host.port.popEffect(g),past));
  assert.deepEqual(run.report().paths[0].initial,[1]);
  assert.deepEqual(run.report().paths[0].steps[0].expected.delivered,[1]);
});

test("an aliased pending object is ambiguous and cannot be reported as two observed identities",()=>{
  const run=recorder(host,effectContract),g=table(),e=draw();
  g.stack.push(e,e);
  assert.throws(()=>run.play(()=>host.port.popEffect(g)),/Shared pending job identity/);
});

test("the same seed and bench ID retain distinct formations in the TLC sample",()=>{
  const run=recorder(host,effectContract);
  const games=[0,1].map(game=>{
    const g={...table(),result:null,revision:1};
    run.play(()=>{
      const p=host.port;
      p.enqueueEffects(g,draw(),draw());
      p.insertEffects(g,1,draw());
      p.replaceEffect(g,1,draw());
      p.retainEffects(g,()=>true);
      p.removeEffect(g,0);
      p.popEffect(g);
    });
    return {game,domain:"laboratory",scenario:"skill-bench-1",seed:5,
      formation:{captain:game,seats:["A","B"]},first:game,paths:1};
  });
  const {byGame}=samples({...run.report(),games});
  assert.deepEqual(byGame,games.map(({first,paths,...record})=>({...record,segments:1})));
});

test("address extraction distinguishes a reserved target, a seat prefix and a physical card",()=>{
  const offer={kind:"offer",id:900006,actor:0,stage:"confirm",target:-1,cards:[1,2]};
  const selected=addresses(offer,effectContract);
  assert.deepEqual(selected.job,{kind:"offer",program:900006,seats:[0,1,2],cards:[]});
  const premature=addresses({...offer,stage:"show"},effectContract);
  assert.deepEqual(premature.job.seats,[0,-1]);
  assert.deepEqual(premature.job.cards,[1,2]);
  const cost=addresses({kind:"payment",actor:0,cards:[9],after:[draw()]},effectContract);
  assert.deepEqual(cost.job.cards,[9]);
  assert.deepEqual(cost.nested,[{kind:"draw",program:null,seats:[1],cards:[]}]);
  assert(cost.ports.some(p=>p.path.join(".")==="after.0.actor"));
  assert.deepEqual(addresses({kind:"damageResponse",stage:"pay",value:164},effectContract).job.cards,[0]);
});

test("unobserved mutation at the end of a command cannot be hidden by starting a new checkpoint",()=>{
  const run=recorder(host,effectContract),g=table();
  assert.throws(()=>run.play(()=>{
    host.port.enqueueEffects(g,draw());
    g.stack.pop();
  }),/Mutation after last observed edit/);
});

test("a long command splits into checkpoints and still drains its final two pending jobs",()=>{
  const run=recorder(host,effectContract),g=table();
  run.play(()=>{
    for(let i=0;i<25;i++)host.port.enqueueEffects(g,draw());
    for(let i=0;i<25;i++)host.port.popEffect(g);
  });
  const [a,b]=run.report().paths;
  assert.equal(a.steps.length,48);
  assert.equal(b.steps.length,2);
  assert.equal(b.pending.length,2);
  assert.deepEqual(a.steps.at(-1).expected.pending,[1,2]);
  assert.deepEqual(b.initial,[1,2]);
  assert.deepEqual(b.steps.at(-1).expected.pending,[]);
});

// Mirror game.fork's new array with shared immutable jobs. An empty
// decision still advances the revision even though it emits no trace row.
function fork(state){
  return {...state,stack:[...state.stack],revision:state.revision+1};
}
function suspended(...jobs){
  const capture=recorder(host,effectContract),session=capture.session();
  const state={...table(),result:null,revision:0};
  session.run(()=>{
    host.port.enqueueEffects(state,...jobs);
    return {state};
  });
  return {session,state,paths:capture.report().paths};
}

test("tickets bridge a silent decision, a restored interruption and a reissued job",()=>{
  const {session,state,paths}=suspended(draw(),draw());
  const paused=session.run(()=>({state:fork(state)}));
  assert.throws(()=>session.finish(),/Undrained match stack/);
  const copy=structuredClone(paused);
  session.restore(copy);
  const next=fork(copy.state);
  session.run(()=>{
    const child=host.port.popEffect(next);
    host.port.enqueueEffects(next,child);
    return {state:next};
  });
  const end=fork(next);
  session.run(()=>{
    host.port.popEffect(end);
    host.port.popEffect(end);
    return {state:end};
  });
  assert.deepEqual(paths.map(p=>[p.revision,p.initial]),[[0,[]],[2,[1,2]],[3,[1,3]]]);
  assert.deepEqual(paths.flatMap(p=>p.steps.flatMap(s=>s.expected.delivered)),[2,3,1]);
  assert.deepEqual(session.finish(),{commands:3,noEdits:1,carried:6,restores:1,restoredJobs:2});
  paths.at(-1).pending.reverse();
  assert.throws(()=>session.finish(),/Wrong checkpoint labels/);
  paths.at(-1).initial.reverse();
  assert.throws(()=>session.finish(),/Gap in the stack trace/);
});

test("a new segment cannot hide edits before the port, on a quiet command or on another board",()=>{
  const {session,state}=suspended(draw(),draw());
  const step=mutate=>session.run(()=>{
    const next=fork(state);
    mutate(next);
    return {state:next};
  });
  assert.throws(()=>step(g=>{g.stack.push(draw());host.port.popEffect(g)}),/before first edit/);
  assert.throws(()=>step(g=>{host.port.peekEffect(g);g.stack.reverse();host.port.popEffect(g)}),/before first edit/);
  assert.throws(()=>step(g=>g.stack.pop()),/without an edit/);
  assert.throws(()=>step(g=>{g.stack[0]=draw()}),/without an edit/);
  assert.throws(()=>step(g=>{host.port.peekEffect(g);g.stack.pop()}),/without an edit/);
  assert.throws(()=>step(g=>host.port.popEffect({...g,stack:g.stack.slice()})),/different board/);
  assert.throws(()=>step(g=>{host.port.popEffect(g);g.stack.pop()}),/after last observed edit/);
  assert.throws(()=>session.run(()=>({state:{...state,revision:1}})),/reused the previous stack/);
});

test("a previous snapshot must survive both successful and rejected calls",()=>{
  const changed=suspended(draw());
  assert.throws(()=>changed.session.run(()=>{
    const next=fork(changed.state);
    next.stack[0].count++;
    try{host.port.popEffect(next)}finally{changed.state.stack[0].count--}
    return {state:next};
  }),/Previous stack payload changed/);
  const {session,state}=suspended({...draw(),statusDraw:{owner:1,seq:3}});
  assert.throws(()=>session.run(()=>{
    const next=fork(state);
    host.port.popEffect(next).statusDraw.seq++;
    return {state:next};
  }),/Previous stack payload changed/);
  const other=suspended(draw(),draw());
  assert.throws(()=>other.session.run(()=>{
    other.state.stack.reverse();
    throw Error("Rejected");
  }),/Previous stack order changed/);
  const injected=suspended(draw());
  injected.state.stack.push(draw());
  assert.throws(()=>injected.session.run(()=>({state:fork(injected.state)})),/Previous stack order changed/);
});

test("restoration requires a fresh stack at the same revision with every original occurrence",()=>{
  const {session,state}=suspended(draw(),draw());
  assert.throws(()=>session.restore({state}),/cold stack/);
  assert.throws(()=>session.restore({state:fork(state)}),/Wrong restored revision/);
  const copy=structuredClone({state});
  copy.state.stack[1].count++;
  assert.throws(()=>session.restore(copy),/Wrong restored stack/);
  copy.state.stack[1]=copy.state.stack[0];
  assert.throws(()=>session.restore(copy),/Shared pending job identity/);
});
