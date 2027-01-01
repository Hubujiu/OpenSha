import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {atom,atomicContract,registeredContract} from "../engine/atomic/commands.ts";
import {effectContract,effectContracts,authorizeEffect} from "../engine/atomic/effect-contracts.ts";
import {assertEffectShape} from "../engine/atomic/effect-schema.ts";

function table(mode) {
  const scenario={id:"identity-pool-3-5-test",cards:Array.from({length:10},()=>({}))};
  if(mode==="training")scenario.training={};
  else if(mode)scenario.contest=mode;
  else scenario.identity={};
  return {players:[{seat:0},{seat:1},{seat:2,life:"dead"}],scenario,
    rules:{rules:[{id:91}]},contest:scenario.contest?{}:undefined};
}
function check(g,step,reason) {
  // Fail at the intended layer. The examples are valid wire shapes, including
  // the ones with addresses or program references from a different table.
  assertEffectShape(step);
  const before=structuredClone({g,step});
  if(reason)assert.throws(()=>authorizeEffect(g,step),reason);
  else assert.doesNotThrow(()=>authorizeEffect(g,step));
  assert.deepEqual({g,step},before);
}

test("every inventoried Effect kind has a single immutable contract and registered operation links",()=>{
  const inventory=JSON.parse(readFileSync(new URL("../docs/unified/ability-inventory.json",import.meta.url)));
  const kinds=effectContracts.map(c=>c.kind);
  assert.equal(new Set(kinds).size,kinds.length);
  assert.deepEqual(kinds.sort(),inventory.effects.map(e=>e.kind).sort());
  assert.ok(Object.isFrozen(effectContracts));
  for(const c of effectContracts){
    assert.equal(effectContract(c.kind),c);
    assert.ok(Object.isFrozen(c)&&Object.isFrozen(c.operations));
    assert.ok(c.family&&c.authority&&c.scope&&c.obligation);
    if(c.modes)assert.ok(Object.isFrozen(c.modes));
    if(c.programIds){
      assert.ok(Object.isFrozen(c.programIds)&&c.programIds.length>0);
      assert.equal(c.programIds.length,new Set(c.programIds).size);
    }
    for(const operation of c.operations)assert.equal(registeredContract(operation).operation,operation);
    if(c.command){
      assert.equal(c.authority,"command");
      assert.deepEqual(c.operations,[atomicContract(c.command).operation]);
    }
  }
  assert.deepEqual(effectContracts.flatMap(c=>c.command?[c.command]:[]).sort(),
    Object.keys(atom).filter(k=>k!=="mark"&&k!=="signal").sort());
  for(const k of ["unknown","toString","__proto__"])assert.throws(()=>effectContract(k),/Unknown/);
});

test("authority is stable across suspension, even when a recipient has died or a claim was spent",()=>{
  const g=table();
  check(g,atom.claim(2,9));
  check(g,atom.take(0,1,null,true));
  check(g,atom.claim(2,10),/card authority/);
  check(g,atom.draw(3,1),/seat authority/);
  check(g,{...atom.draw(0,1),count:-1},/quantity/);
  check(g,atom.draw(0,1,["status",3,0]),/seat authority/);
  check(g,{...atom.draw(0,1,["status",2,0]),distribution:1},/Ambiguous draw/);
  check(g,{...atom.gift(0,1,[1]),cards:[2,2]},/authority/);
  check(g,{...atom.duel(0,1,2),invasion:true},/duel/);
  check(g,{kind:"rescue",target:1,source:null,seats:[1,0,1]},/Repeated/);
  check(g,{kind:"stars",actor:0,remaining:[1],top:[2],bottom:[1]},/Repeated/);
});

test("draw receipts name a compatible instruction and its declared quantity",()=>{
  const g=table(),lab=table("training");
  // Per-seat set, divisor, closing offer, no-damage reward.
  for(const credit of [["distribution",800001],["distribution",800003],["distribution",900006],["delay",2400002]]){
    const valid=atom.draw(0,1,credit);
    check(g,valid);
    check(lab,valid,/draw receipt/);
    check(g,{...valid,count:2},/draw receipt/);
    check(g,{...valid,count:0},/draw receipt/);
  }
  // Lost health is bound by the paid judgment ledger at execution.
  check(g,atom.draw(1,2,["judgment",2300001]));
  check(g,atom.draw(1,0,["judgment",2300001]),/draw receipt/);
  check(lab,atom.draw(1,1,["judgment",2300001]),/draw receipt/);
  for(const credit of [["distribution",0],["distribution",9],["distribution",800002],
    ["distribution",800005],["distribution",900002],["distribution",2400002],
    ["delay",2400001],["judgment",2300002]]){
    check(g,atom.draw(1,1,credit),/draw receipt/);
  }
});

test("nested effects, hit evidence, counter chains and rule keys cannot smuggle foreign addresses",()=>{
  const g=table();
  const pay={kind:"payment",actor:0,title:"cost",equipment:false,cards:[],count:1,after:[atom.draw(2,1)]};
  check(g,pay);
  check(g,{...pay,after:[pay,atom.draw(3,1)]},/seat authority/);
  check(g,{...pay,after:[{kind:"ward",actor:1}]},/scope/);
  const hit=atom.damage(null,1,1,"normal",false);
  check(g,{kind:"applyDamage",hit});
  check(g,{kind:"applyDamage",hit:{...hit,materials:[9,10]}},/card authority/);
  check(g,{kind:"applyDamage",hit,after:"redirect",accepted:true},/Ambiguous/);
  const use={actor:0,card:0,target:1};
  const prompt={kind:"counter",actor:0,use,cancelled:false,rest:[1],chain:[use]};
  const reply={actor:0,type:"respond",card:3,at:1};
  check(g,{kind:"resolveReply",prompt,reply});
  check(g,{kind:"resolveReply",prompt:{...prompt,chain:[{...use,target:3}]},reply},/seat authority/);
  check(g,{kind:"resolveReply",prompt,reply:{...reply,materials:[10]}},/card authority/);
  const frame=id=>({kind:"bus",frame:{op:"return",key:{owner:0,id}}});
  check(g,frame(91));
  check(g,frame(92),/program authority/);
});

test("mode-specific jobs require the corresponding host, while common commands stay available",()=>{
  const ward={kind:"ward",actor:1};
  for(const mode of [undefined,"training","chess","pact"]){
    check(table(mode),ward,mode==="pact"?undefined:/scope/);
    check(table(mode),atom.draw(0,0));
  }
  check({...table("pact"),contest:undefined},ward,/scope/);
  const four={kind:"four",actor:0,name:"点火",hits:[1,1,1],cards:[4,5,6,7]};
  check(table(),four,/scope/);
  check(table("training"),four);
  check(table("training"),{...four,hits:[1,1,3]},/seat authority/);
});

test("installed action, event and set continuations are bound to the correct program and cursor",()=>{
  const g=table();
  const set={kind:"setStep",actor:0,id:800001,seq:1,cards:[],targets:[]};
  check(g,set);
  check(g,{...set,id:800005},/Foreign effect program/);
  check(g,{kind:"drawExchange",owner:1,actor:0,id:800005,seq:1});
  check(table("training"),set,/scope/);
  const step={kind:"programStep",actor:0,targets:[1],cards:[],id:200004,pc:0};
  check(table("training"),step);
  check(g,{...step,pc:2},/offset/);
  const choice={kind:"eventChoice",actor:0,id:300007,block:0,index:0};
  check(g,choice);
  check(g,{...choice,id:300016},/Foreign effect program/);
  check(g,{...choice,block:1},/offset/);
  check(g,{kind:"judgeStart",judge:{reason:"event",actor:0}},/Missing judgment/);
  check(g,{kind:"judgeStart",judge:{reason:"event",actor:0,
    cursor:{actor:0,id:300007,block:0,index:0}}},/offset/);
});

test("distribution binds the installed event, damage point and remaining physical cards",()=>{
  const g=table(),allocation={id:300007,point:1};
  const step={kind:"distribute",actor:0,title:"遗计",count:2,others:false,priority:2,allocation};
  check(g,step);
  check(g,{...step,ids:[2],allocation:{...allocation,point:255}});
  for(const change of [{count:1},{others:true},{allocation:{...allocation,id:300006}},
    {allocation:{...allocation,point:0}},{allocation:{...allocation,point:256}}])
    check(g,{...step,...change},/Invalid distribution program/);
  for(const ids of [[],[2,4]])check(g,{...step,ids},/Invalid distribution remainder/);
  check(g,{...step,ids:[10]},/card authority/);
});

test("unbound offer targets and dual-use prefixes are interpreted by stage",()=>{
  const g=table();
  const choose={kind:"offer",id:900003,actor:0,target:-1,cards:[9],turn:1,stage:"choose"};
  check(g,choose);
  check(g,{...choose,target:1},/Premature/);
  check(g,{...choose,stage:"pay"},/seat authority/);
  check(g,{...choose,stage:"pay",target:1});
  for(const stage of ["select","confirm"]){
    const group={...choose,id:900006,stage,cards:[0,1]};
    check(g,group);
    check(g,{...group,cards:[9]},/seat authority/);
    check(g,{...group,cards:[1,1]},/Repeated/);
    check(g,{...group,id:choose.id},/offer stage/);
  }
});
