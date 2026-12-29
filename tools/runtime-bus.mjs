// A two-rule v2 program whose decision boundaries correspond to
// UnifiedScheduler. All game effects run through the real ruleset reducer.
import assert from "node:assert/strict";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {definePack} from "../engine/ruleset/pack.ts";
import {newMatch,trySubmit,encode,restore} from "../engine/match.ts";
import {perspective} from "../engine/view.ts";
import {hand} from "../engine/movement.ts";
import {identity} from "../standard/identity.ts";

const base=950010;
const key=k=>{
  assert.ok(k.id===base+1||k.id===base+2);
  assert.equal(k.owner,k.id-base-1);
  return k.id-base;
};
const draw={draw:{who:"owner",n:1}},signal={signal:{name:"child"}};
const second={ask:{yes:"skip",no:"skip"}};
function rule(n){
  const id=base+n,point=n===1?"主动发动":"signal/child";
  const yes={batch:{items:[{act:{effect:{mark:{n:id}}}},{act:{effect:draw}}]}};
  // The child emits its own signal. Its active key must be excluded.
  const body=compileProgram({batch:{items:[{ask:{yes,no:"skip"}},{act:{effect:signal}},second]}},{id,point});
  return {id,point,title:"调度 "+n,bindTo:n===1?"current":{seat:{index:1}},body};
}
const actions=m=>perspective(m.state,m.state.prompt.actor).actions;
function accept(m,a){
  const result=trySubmit(m,a);
  assert.ok(result.accepted,result.reason);
  return result.match;
}
function open(nested){
  const scenario={...identity(5),rulePack:definePack(nested?[rule(1),rule(2)]:[rule(1)])};
  let m=newMatch(scenario,0);
  while(m.state.draft)m=accept(m,actions(m)[0]);
  const a=actions(m).find(a=>a.type==="activate"&&a.name==="rule#"+(base+1));
  const root=accept(m,a),[start,open,enter]=root.state.journal;
  assert.equal(root.state.journal.length,3);
  assert.equal(start.begin.event.point,"主动发动");
  assert.deepEqual(open.step.label.automatic.note.opened.keys.map(key),[1]);
  assert.equal(key(enter.step.label.automatic.note.entered.key),1);
  return root;
}

// A pending eval of signal followed by ask is the first decision (pc 0).
// An already parked second ask, or the top frame waiting for that answer,
// corresponds to pc 3. Read the actual stack, independent of the journal.
function observe(g,start){
  const frames=g.stack.filter(e=>e.kind==="bus").map(e=>e.frame);
  const stack=frames.flatMap((frame,i)=>{
    if(frame.op!=="return")return [];
    const next=frames[i+1],id=key(frame.key);
    if(next?.op==="eval"){
      assert.equal(key(next.key),id);
      if("seq" in next.body){
        assert.deepEqual(next.body.seq,{first:{act:{effect:signal}},rest:second});
        return [{key:id,pc:0}];
      }
      assert.deepEqual(next.body,second);
    }
    return [{key:id,pc:3}];
  });
  const p=g.prompt;
  if(p.kind==="pick"){
    assert.equal(p.options.length,2);
    for(const [i,option] of p.options.entries()){
      const f=option.steps[0].frame;
      assert.equal(f.op,"answer");assert.equal(f.yes,i===0);
      assert.equal(key(f.key),stack.at(-1).key);
    }
  }else{
    assert.equal(p.kind,"play");
    assert.deepEqual(frames,[]);
  }
  return {op:"observe",stack,actor:p.actor,done:p.kind==="play",stamp:g.revision-start,
    payments:g.ruleMarks.map(key).reverse()};
}

const proposal=(op,client,id,action,start)=>({op,client,key:id,seat:action.actor,
  stamp:action.at-start,answer:action.index===0});

// Only the reducer's output labels select the automatic model actions.
// The paired mark and draw constitute a single optional commitment.
function journal(g,request){
  const labels=g.journal.slice(),answer=labels.shift().step.label.answer;
  const id=key(answer.key);
  assert.equal(id,request.key);assert.equal(answer.yes,request.answer);
  const steps=[{...request,op:"reply"}];
  const automatic=()=>labels.shift().step.label.automatic.note;
  let note=automatic();
  if(note.execute&&"mark" in note.execute.effect){
    assert.equal(key(note.execute.key),id);
    assert.equal(note.execute.effect.mark.n,note.execute.key.id);
    assert.ok(labels.shift().output);
    const drawNote=automatic().execute;
    assert.equal(key(drawNote.key),id);assert.deepEqual(drawNote.effect,draw);
    assert.ok(labels.shift().output);
    assert.equal(g.transfers.length,1);
    const [move]=g.transfers;
    assert.deepEqual([move.src,move.dst,move.bottom],[0,hand(request.seat),false]);
    assert.ok(g.players[request.seat].hand.includes(move.id));
    steps.push({op:"pay",key:id});
    note=automatic();
  }else assert.deepEqual(g.transfers,[]);
  if(note.execute){
    assert.equal(key(note.execute.key),id);assert.deepEqual(note.execute.effect,signal);
    const {event,keys}=automatic().opened;
    assert.equal(event.point,"signal/child");assert.equal(event.actor,request.seat);
    assert.ok(keys.length<=1);
    const child=keys.length?key(keys[0]):0;
    if(child)assert.equal(key(automatic().entered.key),child);
    else assert.deepEqual(automatic().closed.event,event);
    steps.push({op:"signal",key:id,child});
  }else{
    assert.equal(key(note.returned.key),id);
    assert.equal(automatic().closed.event.point,id===1?"主动发动":"signal/child");
    if(id===1)assert.equal(labels.shift(),"finish");
    steps.push({op:"return",key:id});
  }
  assert.deepEqual(labels,[]);
  return steps;
}

function path(root,nested,mask){
  const start=root.state.revision,held=new Map(),steps=[observe(root.state,start)];
  let m=root;
  const decisions=nested?4:2;
  for(let i=0;i<decisions;i++){
    const current=steps.at(-1).stack.at(-1),id=current.key;
    const choices=actions(m),a=choices[(mask>>>i)&1];
    assert.deepEqual(choices.map(c=>[c.type,c.index]),[["choose",0],["choose",1]]);
    if(current.pc===0){
      const rival=choices[1-a.index];
      held.set(id,rival);
      steps.push(proposal("issue",1,id,rival,start));
      if(id===(nested?2:1)){
        // The competing proposal belongs to the caller and survives while
        // the reducer is reconstructed from the last committed prefix.
        const saved=encode(m),copy=restore(m.state.scenario,saved);
        assert.equal(encode(copy),saved);assert.deepEqual(copy.state,m.state);
        m=copy;
        steps.push({op:"crash"},{op:"recover"},observe(m.state,start));
      }
    }else{
      const late=held.get(id),saved=encode(m),before=structuredClone(m.state);
      assert.deepEqual({...late,at:m.state.revision},choices[late.index]);
      const result=trySubmit(m,late);
      assert.ok(!result.accepted);assert.equal(result.match,m);assert.equal(encode(m),saved);
      assert.deepEqual(m.state,before);
      steps.push(proposal("reject",1,id,late,start),observe(m.state,start));
      held.delete(id);
    }
    const sent=proposal("issue",0,id,a,start);
    m=accept(m,a);
    steps.push(sent,...journal(m.state,sent),observe(m.state,start));
  }
  assert.ok(steps.at(-1).done);assert.equal(held.size,0);
  return {nested,mask,steps:steps.map(s=>({...s,negative:[]}))};
}

export function runtimeBus(){
  const paths=[];
  for(const nested of [false,true]){
    const root=open(nested);
    for(let mask=0;mask<(nested?16:4);mask++)paths.push(path(root,nested,mask));
  }
  const trace=paths.find(p=>p.nested&&p.mask===0);
  function corrupt(name,select,edit){
    const {negative,...row}=trace.steps.find(select);
    const bad=structuredClone(row);
    edit(bad);assert.notDeepEqual(bad,row,name);
    negative.push({name,...bad});
  }
  // Client 1 may issue from either modeled seat. These fail only when
  // Issue itself checks the domains, including on direct label replay.
  const rival=t=>t.op==="issue"&&t.client===1;
  corrupt("foreign-client",rival,t=>t.client=2);
  corrupt("foreign-seat",rival,t=>t.seat=2);
  corrupt("nonboolean-answer",rival,t=>t.answer=2);
  corrupt("stale-client-wins",t=>t.op==="reject",t=>t.op="reply");
  corrupt("old-issued-stamp",t=>t.op==="reply"&&t.key===1&&t.stamp>0,t=>t.stamp=0);
  corrupt("reject-valid-answer",t=>t.op==="reply",t=>t.op="reject");
  corrupt("parent-returns-early",t=>t.op==="return"&&t.key===2,t=>t.key=1);
  corrupt("wrong-active-cursor",t=>t.op==="observe"&&t.stack.length===2,t=>t.stack[0].pc=0);
  corrupt("active-reentry",t=>t.op==="signal"&&t.key===2,t=>t.child=2);
  corrupt("missing-listener",t=>t.op==="signal"&&t.key===1,t=>t.child=0);
  corrupt("double-payment",t=>t.op==="signal",t=>t.op="pay");
  corrupt("lost-payment",t=>t.op==="observe"&&t.payments.length===2,t=>t.payments.pop());
  return paths;
}
