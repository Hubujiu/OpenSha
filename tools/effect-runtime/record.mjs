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
  function publish(g,e,number=++ticket){
    const frame={ticket:number,job:description(g,e)};
    ids.set(e,frame);
    return frame;
  }
  const ref=e=>{
    const f=ids.get(e);
    assert.ok(f,"Unobserved stack producer "+e?.kind);
    return f;
  };
  function begin(g,carried){
    // Literal identity matters: two structurally equal jobs may return in
    // the opposite order. Fail rather than guess if aliases overlap.
    assert.equal(new Set(g.stack).size,g.stack.length,"Shared pending job identity");
    if(carried)assert.equal(carried.length,g.stack.length,"Wrong initial ticket count");
    const pending=g.stack.map((e,i)=>publish(g,e,carried?.[i]));
    current={game:g,context:contextOf(g),pending,steps:[],initial:pending.map(f=>f.ticket)};
  }
  function flush(){
    const path=current;
    current=null;
    if(path?.steps.length){
      const {context,pending,steps,initial,game}=path;
      assert.deepEqual(game.stack.map(e=>ref(e).ticket),steps.at(-1).expected.pending,
        "Mutation after last observed edit");
      paths.push({context,pending,steps,initial,revision:game.revision});
    }
  }
  function observe(api,method,args,carried){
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
    if(!current||current.game!==g||current.steps.length===48){
      const tickets=current?.game===g?current.steps.at(-1).expected.pending:carried;
      flush();
      begin(g,tickets);
    }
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
  // Match transitions use game.fork, a new array containing the very
  // same suspended occurrences. Equal-looking jobs cannot swap places.
  // Retain a separate value snapshot too, since a shared subobject could
  // otherwise mutate both sides of that reference comparison.
  function session(){
    const first=paths.length;
    const totals={commands:0,noEdits:0,carried:0,restores:0,restoredJobs:0};
    let saved;
    const sameOrder=(stack,refs,message)=>{
      assert(stack.length===refs.length&&refs.every((e,i)=>stack[i]===e),message);
    };
    function checkpoint(state,tickets){
      const {stack,revision}=state,refs=stack.slice(),snapshot=structuredClone(stack);
      assert.equal(new Set(stack).size,stack.length,"Shared pending job identity");
      function unchanged(){
        assert.equal(state.revision,revision,"Previous revision changed");
        assert.equal(state.stack,stack,"Previous stack replaced");
        sameOrder(stack,refs,"Previous stack order changed");
        assert.deepEqual(stack,snapshot,"Previous stack payload changed");
      }
      return {state,refs,tickets,revision,unchanged};
    }
    function run(submit){
      saved?.unchanged();
      const {refs=[],tickets=[],revision=-1}=saved??{};
      let candidate,match,pending;
      const inspect=(api,method,args)=>{
        const [g]=args;
        candidate??=g;
        assert.equal(candidate,g,"Multiple boards in one submission");
        if(!current){
          sameOrder(g.stack,refs,"Stack changed before first edit");
          saved?.unchanged();
        }
        return observe(api,method,args,tickets);
      };
      try{
        match=observing(inspect,submit);
        pending=current?.steps.at(-1)?.expected.pending;
      }finally{
        try{flush()}finally{saved?.unchanged()}
      }
      const {state}=match;
      assert.equal(state.revision,revision+1,"Skipped match revision");
      assert.notEqual(state.stack,saved?.state.stack,"Submission reused the previous stack");
      if(candidate)assert.equal(candidate,state,"Returned a different board");
      if(!pending)sameOrder(state.stack,refs,"Stack changed without an edit");
      if(saved){
        totals.commands++;
        if(!pending)totals.noEdits++;
        totals.carried+=tickets.length;
      }
      saved=checkpoint(state,pending??tickets);
      return match;
    }
    function restore(copy){
      // The caller has independently replayed and compared the complete
      // state and bytes. Rebind occurrence numbers by the verified order.
      saved.unchanged();
      assert.notEqual(copy.state.stack,saved.state.stack,"Expected a cold stack");
      assert.equal(copy.state.revision,saved.revision,"Wrong restored revision");
      assert.deepEqual(copy.state.stack,saved.state.stack,"Wrong restored stack");
      saved=checkpoint(copy.state,saved.tickets);
      totals.restores++;
      totals.restoredJobs+=saved.tickets.length;
    }
    function finish(){
      saved.unchanged();
      let tickets=[];
      for(let i=first;i<paths.length;i++){
        const {initial,pending,steps}=paths[i];
        assert.deepEqual(initial,tickets,"Gap in the stack trace");
        assert.deepEqual(pending.map(f=>f.ticket),tickets,"Wrong checkpoint labels");
        tickets=steps.at(-1).expected.pending;
      }
      assert.equal(tickets.length,0,"Undrained match stack");
      return {...totals};
    }
    return {run,restore,finish};
  }
  return {
    session,
    play:run=>{try{return observing(observe,run)}finally{flush()}},
    report:()=>({paths,counts,kinds:[...kinds].sort(),admissions:[...side.values()],mutations:[...mutations.values()]}),
  };
}
