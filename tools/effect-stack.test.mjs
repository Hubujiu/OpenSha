import assert from "node:assert/strict";
import test from "node:test";
import {identity} from "../standard/identity.ts";
import {createGame} from "../engine/game.ts";
import {atom} from "../engine/atomic/commands.ts";
import {suspend} from "../engine/atomic/continuations.ts";
import {
  enqueueEffects, insertEffects, replaceEffect, retainEffects, removeEffect, popEffect, peekEffect,
} from "../engine/atomic/stack.ts";

function empty() {
  const g=createGame(identity(5),324);
  g.stack=[];
  return g;
}

test("host batches publish in stack order and insert below earlier reactions",()=>{
  const g=empty(),a=atom.draw(0,2),b=atom.heal(1,1),c=atom.extraTurn(2),d=atom.loseHp(3,1);
  enqueueEffects(g,a,b);
  insertEffects(g,1,c,d);
  assert.deepEqual(g.stack,[a,c,d,b]);
  assert.equal(peekEffect(g),b);
  assert.equal(popEffect(g),b);
  const old={...g,stack:[...g.stack]};
  replaceEffect(g,1,b);
  assert.deepEqual(old.stack,[a,c,d]);
  assert.deepEqual(g.stack,[a,b,d]);
  removeEffect(g,1);
  retainEffects(g,(_,i)=>i!==0);
  assert.equal(popEffect(g),d);
  assert.equal(popEffect(g),undefined);
  assert.deepEqual(g.stack,[]);
});

test("rejected positional edits, foreign seats and bad shapes leave every sibling in place",()=>{
  const g=empty(),a=atom.draw(0,2),b=atom.heal(1,1);
  enqueueEffects(g,a);
  const original=g.stack;
  for(const bad of [{kind:"unknown"}, {...a,callback:()=>{}}, {...b,actor:g.players.length},
    {...b,amount:NaN}, {kind:"phase",phase:"fake"}, {...a,actor:-1}]) {
    for(const attempt of [
      ()=>enqueueEffects(g,b,bad), ()=>insertEffects(g,0,b,bad), ()=>replaceEffect(g,0,bad),
    ]) assert.throws(attempt);
    assert.equal(g.stack,original);
    assert.deepEqual(g.stack,[a]);
  }
  for(const index of [-1,0.5,NaN,Infinity,2]){
    assert.throws(()=>insertEffects(g,index,b),/index/);
    assert.throws(()=>removeEffect(g,index),/index/);
    assert.throws(()=>replaceEffect(g,index,b),/index/);
  }
  assert.throws(()=>removeEffect(g,1),/index/);
  assert.throws(()=>replaceEffect(g,1,b),/index/);
  insertEffects(g,1,b);
  assert.deepEqual(g.stack,[a,b]);
});

test("pending hits keep their shared evidence and are rechecked before removal",()=>{
  const g=empty(),hit=atom.damage(0,1,2,"fire",true);
  const reaction=suspend.applyDamage(hit,"open");
  enqueueEffects(g,reaction);
  hit.damage=1;
  assert.equal(peekEffect(g).hit,hit);
  hit.target=g.players.length;
  assert.throws(()=>peekEffect(g));
  assert.throws(()=>popEffect(g));
  assert.deepEqual(g.stack,[reaction]);
  hit.target=1;
  assert.equal(popEffect(g),reaction);
});

test("one cancelled target does not consume a sibling sharing its cost",()=>{
  const g=empty(),use={actor:0,card:0,target:1,as:"杀"};
  const first={kind:"target",use},second={kind:"target",use:{...use,target:2}};
  enqueueEffects(g,first,second);
  retainEffects(g,step=>step.use!==use);
  assert.equal(popEffect(g),second);
  assert.equal(peekEffect(g),undefined);
});

import {applyDraw,applyFlag,applyHeal,applyLoss,applyTake} from "../engine/atomic/apply.ts";

test("synchronous commands share admission before publishing a batch or sampling",()=>{
  const g=empty(),original=structuredClone(g);
  const valid=atom.draw(0,1);
  for (const action of [
    ()=>applyDraw(g,{...valid,delayDraw:1,distribution:1}),
    ()=>applyDraw(g,{...valid,count:-2}),
    ()=>applyHeal(g,atom.loseHp(1,1)),
    ()=>applyLoss(g,atom.extraTurn(2)),
    ()=>applyFlag(g,atom.flag("first"),{kind:"flag",name:1}),
    ()=>applyTake(g,atom.take(1,2,null,true),{kind:"logSkill",actor:1,name:"ok",extra:true}),
  ]) {
    assert.throws(action);
    assert.deepEqual(g,original);
  }
});
