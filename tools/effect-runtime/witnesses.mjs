// Enumerate every structural variant from the pinned TypeScript grammar.
// These are admission probes. No synthetic payload is executed as a game.
import assert from "node:assert/strict";
import {compileEffectSchema} from "../compile-effect-schema.mjs";
import {effectContract} from "../../engine/atomic/effect-contracts.ts";
import {actionPrograms,eventPrograms,offerPrograms} from "../../engine/skill-dsl/installed.ts";
import {contests} from "../../engine/generated.ts";

export function* fixtures(){
  const {nodes,routes}=compileEffectSchema();
  const draw={kind:"draw",actor:0,count:1};
  function witness(ref){
    if(Array.isArray(ref))return ref[1];
    if(typeof ref==="string")return {integer:1,finite:0.5,boolean:false,string:"",null:null,
      undefined:undefined,signal:"signal/x",skill:"sk-1",effect:draw}[ref];
    const row=nodes[ref];
    if(row[0]==="list")return [];
    if(row[0]==="one")return row[2][0]??witness(row[1][0]);
    return Object.fromEntries(Object.entries(row[2]).map(([k,v])=>[k,witness(v)]));
  }
  function eventOp(ops){
    for(const a of eventPrograms)if(!a.record)for(const [block,row] of a.blocks.entries())
      for(const [index,op] of row.entries())if(ops.includes(op[0]))return {id:a.id,block,index};
    assert.fail("No installed occurrence "+ops);
  }
  for(const [kind,variants] of Object.entries(routes))for(const [index,id] of variants.entries()){
    const e={...witness(id),kind},c=effectContract(kind);
    const contest=c.scope==="contest"?(c.modes[0]??contests[0].key):undefined;
    const g={players:Array.from({length:5},(_,seat)=>({seat})),
      scenario:{id:"identity-pool-3-5-probe",cards:Array(162).fill(null),identity:c.scope==="identity",
        contest,training:c.scope==="training"},
      contest:contest?{}:undefined,rules:{rules:[{id:1}]},stack:[]};
    if(c.programIds)e["id" in e?"id":"program"]=c.programIds[0];
    if(kind==="programStep"){
      const a=actionPrograms.find(p=>p.id===e.id);
      e.pc=a.body.findIndex(op=>op[0]==="chooseSuit"||op[0]==="sampleHand");
    }
    if(kind==="eventChoice")Object.assign(e,eventOp(["choose"]));
    if(kind==="eventCondition")Object.assign(e,eventOp(["ifHandBelow","drawTo"]));
    if(kind==="eventGifts")Object.assign(e,eventOp(["giveUpTo"]));
    if(kind==="distribute"){
      const plan=eventPrograms.find(p=>p.allocation);
      assert(plan,"No installed allocation program");
      e.allocation={id:plan.id,point:1};
      e.count=plan.allocation.amount;
      e.others=plan.allocation.others;
      e.title=plan.title??plan.key;
    }
    if(kind==="duel"){e.source=0;e.target=1}
    if(kind==="gift"){e.actor=0;e.cards=[1]}
    if(kind==="offer"){
      if(["select","confirm","choose"].includes(e.stage))e.target=-1;
      const when={select:"ownerEnd",confirm:"ownerEnd",choose:"action",open:"otherEnd",show:"afterDamage"};
      const plan=offerPrograms.find(p=>e.stage==="inspect"?p.response==="inspect":p.when===(when[e.stage]??"action"));
      e.id=plan.id;
    }
    if(kind==="payment")e.after=[draw,{kind:"payment",actor:2,title:"nested",equipment:false,
      cards:[],count:1,after:[{kind:"gain",actor:0,card:3}]}];
    yield {label:kind+"/"+index,g,e};
  }
}
