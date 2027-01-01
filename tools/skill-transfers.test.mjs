import {test} from "node:test";
import assert from "node:assert/strict";
import {skillTransfers} from "../content/skill-transfers.ts";
import {compileTransfers,transferOperations} from "../engine/skill-dsl/transfers.ts";
import {transferPrograms} from "../engine/skill-dsl/installed.ts";
import {allocations,allocationMoves,transferById} from "../engine/skill-dsl/transfer-book.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {targetRadius} from "../engine/atomic/transfers.ts";
import {transferMatches} from "../engine/atomic/transfer-check.ts";
import {runAng} from "../tests/caoang-trial.ts";
import {runZhou} from "../tests/zhou-classic-trial.ts";

test("physical transfer programs bind explicit materials, roles and continuations",()=>{
  assert.deepEqual(compileTransfers(structuredClone(skillTransfers)),transferPrograms);
  for(const p of transferPrograms){
    assert(Object.isFrozen(p.branches[0].body[0]));
    for(const k of transferOperations(p))assert(atomicCapabilities.some(r=>r.operation===k),k);
    assert.equal(transferById(p.trigger,p.id),p);
  }
  assert.throws(()=>transferById("useEnd",700001));
  for(const mutate of [
    a=>a[0].trigger="unbound",a=>a[0].id=1,a=>a[0].id=a[1].id,a=>a[1].key=a[0].key,
    a=>a[0].on="demand",a=>a[1].reply="杀",a=>a[0].limit=1.1,a=>a[0].limit=-1,
    a=>a[0].branches=[],a=>a[0].native="callback",a=>a[0].execute=()=>{},
    a=>a.push({...a[0],id:700011,key:a[0].versionKey+"/sk-1111"}),
    (a,b)=>b.when="answered",(a,b)=>b.recipient="owner",(a,b)=>b.priority=9,
    (a,b)=>b.body[0][1]="bad cue",(a,b)=>b.body.push(b.body.shift()),
    (a,b)=>b.body[1][1]=0,(a,b)=>b.body[2][1]="discard",(a,b)=>b.body.splice(2,1),
    (a,b)=>b.body.splice(3,1),(a,b)=>b.body.push(["draw",1]),
    (a,b)=>b.body.push(["banGains","turn"]),(a,b)=>b.body.push(["native","callback"]),
    (a,b,c)=>c.body[0][1]="use",(a,b,c)=>c.body[0][2]="owner",
    (a,b,c)=>c.body[2][1]="responder",(a,b,c)=>c.body.splice(1,0,c.body.pop()),
    (a,b,c,d)=>d[0].body[0][1]="reply",(a,b,c,d)=>d[0].body.unshift(["boostNext",2]),
    (a,b,c,d)=>d[1].body[2][1]="keep",(a,b,c,d)=>d[1].body[1][1]="game",
    (a,b,c,d)=>d[2].body[1][1]="reply",(a,b,c,d)=>d[2].body[1][2]="owner",
    (a,b,c,d)=>d[3].body.push(["banGains","turn"]),(a,b,c,d)=>d[3].body[1][1]=0,
  ]){
    const data=structuredClone(skillTransfers);
    mutate(data,data[0].branches[0],data[1].branches[0],data[2].branches);
    assert.throws(()=>compileTransfers(data),/Invalid skill DSL/,String(mutate));
  }
  for(const [i,alter] of [[0,p=>p.limit=2],[1,p=>p.branches[0].body.pop()],[2,p=>p.branches[3].body[1][1]=2]]){
    const source=JSON.parse(catalogSource);
    const entry=source.heroes.flatMap(h=>h.skills).find(s=>s.key===skillTransfers[i].key);
    const p=entry.programs.find(x=>x.kind==="transfer").data;
    alter(p);
    assert.doesNotThrow(()=>compileTransfers([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
});

test("capture requires actual materials, preserves order and excludes all targets",()=>{
  const [,classic,end]=transferPrograms;
  const f={actor:0,targets:[1,3],live:[0,1,2,3,4],use:[19,23],reply:[97,31],answered:true};
  const choices=allocations(end,f);
  assert.deepEqual(choices.map(c=>[c.index,c.recipient]),[[1,0],[2,2],[3,2],[2,4],[3,4]]);
  assert.deepEqual(allocations(classic,f).map(c=>c.recipient),[0,2,4]);
  assert.deepEqual(allocationMoves(end,f,choices[1]).map(m=>[m.card,m.actor]),[[97,0],[31,0],[19,2],[23,2]]);
  assert.deepEqual(allocations(end,{...f,reply:[]}),[]); // virtual or permanently invalidated
  assert.deepEqual(allocations(end,{...f,use:[]}),[choices[0],choices[2],choices[4]]);
  assert.deepEqual(allocations(end,{...f,reply:[],answered:false}),[{index:0,recipient:0}]);
  assert.deepEqual(allocations(end,{...f,reply:[],use:[],answered:false}),[]);
  assert.throws(()=>allocationMoves(end,{...f,use:[31]},choices[1]),/Duplicate/);
  assert.throws(()=>allocationMoves(end,{...f,reply:[]},choices[0]),/empty/);
  assert(targetRadius(0,1,0,4,1));
  assert(!targetRadius(0,1,1,0,1));
  assert(targetRadius(0,1,2,1,1));
  assert(!targetRadius(0,1,2,2,1));
});

test("real charge, recipient and follow-up windows reject every other in-range index",()=>{
  const stages=new Set();
  for(const [run,seed,policy] of [[runAng,0,"accept"],[runAng,1,"declineEquip"],[runAng,0,"decline"],
    ...["gift","self","decline","declineFollow"].map(p=>[runZhou,0,p])]){
    const {trace,windows}=run(seed,policy,true);
    for(const {index} of windows){
      const s=trace.moves[index-1].next,{action:c,next:t}=trace.moves[index],w=s.pilot.transfer;
      stages.add(w.stage);
      assert(transferMatches(s,t,c));
      for(let choice=0;choice<s.count;choice++)if(choice!==c.choice)
        assert(!transferMatches(s,t,{...c,choice}),[policy,index,choice].join("/"));
      const tamper=change=>({...s,pilot:{...s.pilot,transfer:{...w,...change}}});
      for(const change of [{id:w.id+1},{claim:"桃"},{materials:[w.card,w.card]},{owner:99},{target:99}]){
        assert(!transferMatches(tamper(change),t,c),[policy,index,w.stage,JSON.stringify(change)].join("/"));
      }
      if(w.stage==="reply"){
        // Both physical and converted dodges can be given. Only the issuing
        // command can prove whether the card was declared as a conversion.
        const before=trace.moves[index-2]?.next??trace.initial, response=trace.moves[index-1].action;
        assert(transferMatches(before,s,response));
        assert.equal(response.name,w.claim??"");
        assert(!transferMatches(before,tamper({claim:w.claim===undefined?"闪":undefined}),response));
      }else assert(!transferMatches(tamper({claim:"闪"}),t,c));
    }
  }
  assert.deepEqual([...stages].sort(),["equip","follow","give","offer","reply"]);
});
