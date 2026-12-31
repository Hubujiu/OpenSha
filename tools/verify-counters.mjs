// Full matches with different choices at the same public damage event.
// Derive corruptions only from accepted, restorable continuations.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {newMatch,submit,trySubmit,perspective,chooseBotAction,restore,encode} from "../engine/index.ts";
import {certify,project,command} from "../engine/kernel.ts";
import {counterMatches} from "../engine/atomic/counter-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {checkCounterChoices} from "./choice-controls.mjs";

const key="msgs-13676-classic",mode=pilotIdentity(5,key),dir=".nsh/verify/counter";
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
mkdirSync(dir,{recursive:true});
const runs=[],coverage=new Set(),observed=new Set();
let restores=0,stale=0,foreign=0;
for(const [seed,branch] of [[0,2],[1,2],[12,2],[0,1],[18,1],[0,0]]){
  let m=newMatch(mode,seed);
  const run={initial:project(m.state),moves:[]};
  while(m.state.prompt&&m.state.revision<1500){
    const g=m.state,s=project(g),w=s.counterWindow,p=g.prompt,v=perspective(g,p.actor);
    const q=w.pending[0];
    let index=p.kind==="draft"?v.candidates.findIndex(c=>c.versionKey===key):-1;
    if(q)coverage.add(q.stage);
    if(w.menu.length){
      assert.equal(q.owner,p.actor);
      assert.equal(perspective(g,(p.actor+1)%5).actions.length,0);
      index=q.stage==="choose"?w.menu.indexOf(branch):w.menu.findIndex(c=>c%163===0);
    }
    const a=index>=0?v.actions[index]:chooseBotAction(v);
    if(q){
      if(!observed.has(q.stage)){
        const cold=restore(mode,encode(m));
        assert.deepEqual(cold.state,g);
        observed.add(q.stage);restores++;
      }
      const before=JSON.stringify(g);
      assert.equal(trySubmit(m,{...a,at:a.at-1}).accepted,false);stale++;
      assert.equal(trySubmit(m,{...a,actor:(a.actor+1)%5}).accepted,false);foreign++;
      assert.equal(JSON.stringify(g),before);
    }
    m=submit(m,a);
    const t=project(m.state);
    for(const r of t.counterWindow.steps){
      coverage.add(r.op);
      if(r.op==="discard")coverage.add(r.value%163===0?"blind":Math.floor(r.value/163)===q.owner?"self":"gear");
    }
    run.moves.push({action:command(a),next:t});
  }
  assert(m.state.result);
  runs.push(run);
}
for(const name of ["open","discard","hit","pass","pay","stop","afterHit","afterPay","extra","bonus",
  "expire","blind","self","gear"])assert(coverage.has(name),name);
const {windows,count}=checkCounterChoices(runs,dir);
const verified=new Set();
function mutate(name,select,edit){
  assert(!verified.has(name));
  for(const run of runs){
    const i=run.moves.findIndex(({next},i)=>select(next.counterWindow,next,i?run.moves[i-1].next:run.initial));
    if(i===-1)continue;
    const s=i?run.moves[i-1].next:run.initial,entry=structuredClone(run.moves[i]),t=entry.next;
    edit(t.counterWindow,t,s);
    assert.equal(counterMatches(s,t,entry.action),false,name);
    assert.throws(()=>certify(s,t,entry.action),undefined,name);
    const moves=run.moves.slice();moves[i]=entry;
    const path=dir+"/rejected.ndjson";
    writeFileSync(path,JSON.stringify({initial:run.initial,moves})+"\n");
    const result=spawnSync(runner,["verify",path],{encoding:"utf8"});
    if(result.error)throw result.error;
    assert.equal(result.status,1,name+" "+result.stderr);
    assert.match(result.stderr+result.stdout,new RegExp("rejected after revision "+i+","),name);
    verified.add(name);return;
  }
  assert.fail("missing case "+name);
}
const menu=w=>w.pending[0]?.stage==="choose"&&w.menu.length===3;
for(const field of ["seq","program","index","turn","amount","owner","source"])
  mutate("ticket-"+field,menu,w=>w.pending[0][field]++);
for(const stage of ["choose","pay","extra"]){
  const at=w=>w.pending[0]?.stage===stage;
  mutate(stage+"-lost",at,w=>w.pending=[]);
  mutate(stage+"-tag",at,w=>w.pending[0].stage="wait");
  mutate(stage+"-menu",at,w=>w.menu[0]+=163);
  mutate(stage+"-duplicate",at,w=>w.pending.push({...w.pending[0]}));
}
const at=op=>w=>w.steps.some(r=>r.op===op);
const note=(w,op)=>w.steps.find(r=>r.op===op);
for(const op of ["issue","open","pay","pass","discard","hit","extra","bonus","stop","expire"]){
  mutate("omit-"+op,at(op),w=>w.steps.splice(w.steps.findIndex(r=>r.op===op),1));
  mutate("stale-"+op,at(op),w=>note(w,op).seq=0);
}
mutate("randomness-before-selection",at("pay"),w=>w.rng=(w.rng+1)>>>0);
mutate("cue-before-selection",at("pay"),w=>w.clock++);
mutate("fake-early-transfer",at("pay"),(_,t)=>t.transfers.push({id:5,src:3,dst:1,bottom:false}));
mutate("continuation-before-selection",at("pay"),(_,t)=>t.depth++);
const blind=w=>note(w,"discard")?.roll>0;
for(const key of ["roll","value","card","stamp","pos"])
  mutate("payment-"+key,blind,w=>note(w,"discard")[key]++);
mutate("take-card-from-elsewhere",blind,(_,t)=>t.transfers[0].src=2);
mutate("paid-to-hand",blind,(_,t)=>t.transfers[0].dst=3);
mutate("suppressed-retaliation",at("bonus"),w=>note(w,"bonus").op="stop");
mutate("skip-guard",at("extra"),w=>note(w,"extra").op="stop");
mutate("wrong-source",w=>at("hit")(w),(_,t)=>t.pilot.applied[0].source=null);
mutate("no-debit",at("issue"),(_,t)=>t.pilot.applied=[]);
mutate("lost-follow",w=>w.pending[0]?.stage==="afterHit",w=>w.pending=[]);
mutate("lost-bonus",w=>w.pending[0]?.stage==="afterPay",w=>w.pending=[]);
mutate("swapped-issue",w=>at("open")(w)&&at("issue")(w),w=>w.steps.reverse());
mutate("duplicate-debit",at("issue"),w=>w.steps.unshift({...note(w,"issue")}));
mutate("late-issue",at("issue"),w=>note(w,"issue").stamp=w.clock+1);
console.log("Damage responses",JSON.stringify({games:runs.length,steps:runs.reduce((n,r)=>n+r.moves.length,0),
  windows,count,restores,foreign,stale,mutations:verified.size}));
