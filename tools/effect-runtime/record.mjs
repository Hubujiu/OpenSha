// Capture from the reducer's real arguments and return values. The
// expected post-state comes from the observed physical array. It does not
// use a second implementation of push/replace/filter or of LIFO delivery.
import assert from "node:assert/strict";
import {addresses,contextOf} from "./addresses.mjs";
import {observing} from "./observe.mjs";

export function recorder(host,contractFor,identify){
  let current=null,ticket=0;
  const ids=new WeakMap(),kinds=new Set(),mutations=new Map(),side=new Map(),paths=[];
  const counts={push:0,insert:0,replace:0,erase:0,retain:0,pop:0,peek:0,immediate:0,nested:0};
  const description=(g,e)=>{
    const parsed=addresses(e,contractFor),{job,ports,nested}=parsed;
    // A job nested inside a payload needs independent admission under the
    // same context, even if that continuation is cancelled before delivery.
    kinds.add(job.kind);
    for(const n of nested){
      counts.nested++;
      kinds.add(n.kind);
      audit(g,n);
    }
    // Mutate each distinct address role once on an isolated copy at its
    // real publication point. Avoid retaining the rest of the game graph.
    for(const p of [...ports,...(contractFor(e.kind).scope!=="any"?[{type:"scope",path:[]}]:[])]){
      const label=[e.kind,e.stage??"",p.type,...p.path.map(k=>typeof k==="number"?"*":k)].join("/");
      if(mutations.has(label))continue;
      const j=structuredClone(e);
      const table={players:g.players.map(({seat})=>({seat})),scenario:g.scenario,
        contest:g.contest,rules:g.rules,stack:[]};
      // An address probe is only valid when its exact baseline succeeds.
      host.original.enqueueEffects(table,j);
      assert.equal(table.stack.length,1);
      const altered=structuredClone(e);
      if(p.type==="scope"){
        table.scenario={...table.scenario,identity:undefined,training:undefined,contest:undefined};
        table.contest=undefined;
      }else{
        const parent=p.path.slice(0,-1).reduce((x,n)=>x[n],altered);
        parent[p.path.at(-1)]=p.type==="seats"?g.players.length:p.type==="cards"?g.scenario.cards.length:-1;
      }
      const expected=p.type==="scope"?/effect scope/:p.type==="program"?/effect program/:
        p.type==="seats"?/seat authority/:/card authority/;
      const ok={kind:"draw",actor:0,count:1};
      // Only check atomicity of a real multi-job publication, preserving
      // a previously admitted, unrelated frame across the failure.
      table.stack=[ok];
      assert.throws(()=>host.original.enqueueEffects(table,ok,altered),expected,label);
      assert.deepEqual(table.stack,[ok],label);
      assert.equal(table.stack[0],ok,label);
      const bad=addresses(altered,contractFor);
      const good=addresses(ok,contractFor).job;
      mutations.set(label,{domain:"stack",label,input:{
        context:contextOf(table),pending:[{ticket:1,job:good}],
        edits:[{push:{jobs:[good,bad.job,...bad.nested].map((job,i)=>({ticket:2+i,job}))}}],
      },expected:{accepted:false,pending:[1],delivered:[]}});
    }
    return job;
  };
  function audit(g,job){
    const context=contextOf(g);
    const key=JSON.stringify([context,job]);
    if(!side.has(key))side.set(key,{domain:"stack",label:"admission "+key,input:{context,
      pending:[],edits:[{push:{jobs:[{ticket:1,job}]}}]},expected:{accepted:true,pending:[1],delivered:[]}});
  }
  function publish(g,e){
    const frame={ticket:++ticket,job:description(g,e)};
    ids.set(e,frame);
    return frame;
  }
  const ref=e=>{
    const f=ids.get(e);
    assert.ok(f,"Unobserved stack producer "+e?.kind);
    return f;
  };
  function begin(g){
    // Literal identity matters: two structurally equal jobs may return in
    // the opposite order. Fail rather than guess if aliases overlap.
    assert.equal(new Set(g.stack).size,g.stack.length,"Shared pending job identity");
    const pending=g.stack.map(e=>publish(g,e));
    current={game:g,context:contextOf(g),pending,steps:[],initial:pending.map(f=>f.ticket)};
  }
  function flush(){
    if(current?.steps.length){
      const {context,pending,steps,initial,game}=current;
      assert.deepEqual(game.stack.map(e=>ref(e).ticket),steps.at(-1).expected.pending,
        "Mutation after last observed edit");
      paths.push({context,pending,steps,initial,revision:game.revision});
    }
    current=null;
  }
  function observe(api,method,args){
    const [g,...rest]=args;
    if(method==="requireImmediate"){
      const ret=api[method](...args);
      audit(g,description(g,rest[1]));
      counts.immediate++;
      return ret;
    }
    if(method==="peekEffect"){
      const before=g.stack.slice(),ret=api[method](...args);
      assert.equal(ret,before.at(-1));
      assert.ok(before.length===g.stack.length&&before.every((e,i)=>e===g.stack[i]));
      if(ret)audit(g,description(g,ret));
      counts.peek++;
      return ret;
    }
    if(!current||current.game!==g||current.steps.length===48){flush();begin(g)}
    const prior=current.steps.at(-1)?.expected.pending??current.initial;
    assert.deepEqual(g.stack.map(e=>ref(e).ticket),prior,"Mutation outside observed steps");
    let edit;
    const post=e=>{
      assert(!g.stack.includes(e),"Duplicate pending object requires disambiguation");
      return publish(g,e);
    };
    switch(method){
      case "enqueueEffects":edit={push:{jobs:rest.map(post)}};break;
      case "insertEffects":edit={insert:{index:rest[0],jobs:rest.slice(1).map(post)}};break;
      case "replaceEffect":edit={replace:{index:rest[0],job:post(rest[1])}};break;
      case "removeEffect":edit={erase:{index:rest[0]}};break;
      case "retainEffects":{
        const keep=[];
        const predicate=rest[0];
        args=[g,function(...callbackArgs){
          assert.equal(callbackArgs[1],keep.length);
          const value=Reflect.apply(predicate,this,callbackArgs);
          keep.push(Boolean(value));
          return value;
        }];
        edit={retain:{keep}};
        break;
      }
      case "popEffect":edit="pop";break;
      default:assert.fail("Unexpected method "+method);
    }
    const result=api[method](...args);
    if(edit==="pop"){
      assert.ok(result,"Reducer popped an empty stack");
      // The payload of a pending use can gain targets before resumption.
      // Check the stable projection again with the values seen at dispatch.
      audit(g,description(g,result));
    }
    assert.equal(new Set(g.stack).size,g.stack.length,"Duplicate pending job identity");
    const expected={accepted:true,pending:g.stack.map(e=>ref(e).ticket),
      delivered:edit==="pop"?[ref(result).ticket]:[]};
    counts[edit==="pop"?"pop":Object.keys(edit)[0]]++;
    // The terminal unwinder also pops, but does not run the pending job.
    // Record metadata separately from the Lean input and expected answer.
    const unwind=edit==="pop"&&g.result!==null;
    const delivered=identify&&edit==="pop"&&!unwind?identify(result):undefined;
    current.steps.push({edit,expected,unwind,delivered});
    return result;
  }
  return {
    play:run=>{try{return observing(observe,run)}finally{flush()}},
    report:()=>({paths,counts,kinds:[...kinds].sort(),admissions:[...side.values()],mutations:[...mutations.values()]}),
  };
}
