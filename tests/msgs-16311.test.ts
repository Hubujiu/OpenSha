import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit} from "../engine/zones.ts";
import {updateVitals} from "../engine/health.ts";
import {fall} from "../engine/identity.ts";
import {perspective} from "../engine/view.ts";
import {bindStage} from "../engine/abilities/h1-06.ts";
import {answerSpirit,detonate,liang,restoreSpirit,saveSpirit,spiritWindow} from "../engine/abilities/msgs-16311.ts";

const b={...liang,owner:0,matchId:"private-liang",scenarioRevision:"trial-06",cursor:1};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["张飞","赵云","吕布","马超"]);
  g.players[0].hp=g.players[0].maxHp=liang.hp;
  g.prompt=null;
  g.stack=[];
  expect(bindStage(g,b)).toBe(true);
  return g;
}
function end(g:Game){
  g.turn.phase="end";
  emit(g,{type:"phase",phase:"end",actor:0});
  return spiritWindow(g,b)!;
}
function drain(g:Game){
  while(g.stack.length && !g.prompt){
    const e=g.stack.pop()!;
    if(e.kind==="start" || e.kind==="phase" || e.kind==="skip" || e.kind==="phaseBody" ||
      e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")throw Error(e.kind);
    resolveEffect(g,e);
  }
}
function verify(g:Game,skillId:string,targets:number[]){
  expect(g.events.flatMap(e=>e.type==="damage"?[[e.actor,e.source,e.amount,e.nature]]:[]))
    .toEqual(targets.map(t=>[t,0,1,"fire"]));
  expect(g.events.flatMap(e=>"origin" in e?[e.origin]:[]))
    .toEqual([{versionKey:b.versionKey,skillId,branchId:"base",sourceId:"printed"}]);
  expect(JSON.stringify(perspective(g,1)).includes(b.matchId)).toBe(false);
}
test("[msgs-16311-classic-sk-16313] 鬼火 private end window, stale inputs and restore",()=>{
  const g=setup();
  expect(spiritWindow(g,b)).toBe(undefined);
  const w=end(g),raw=saveSpirit(g,b,w)!,copy=clone(g);
  expect(w.targets).toEqual([1,2,3]);
  expect(restoreSpirit(g,b,raw.replace("[1,2,3]","[0,2,3]"))).toBe(undefined);
  expect(restoreSpirit(g,{...b,cursor:2},raw)).toBe(undefined);
  expect(restoreSpirit(g,{...b,matchId:"other"},raw)).toBe(undefined);
  expect(spiritWindow(g,{...b,versionKey:"msgs-16307-classic"})).toBe(undefined);
  expect(answerSpirit(g,b,w,1,2)).toBe(false);
  expect(answerSpirit(g,b,w,0,0)).toBe(false);
  expect(answerSpirit(g,b,w,0,9)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  for(const state of [g,copy]){
    const menu=state===g?w:restoreSpirit(state,b,raw)!;
    expect(answerSpirit(state,b,menu,0,2)).toBe("resolved");
    expect(answerSpirit(state,b,menu,0,2)).toBe(false);
    drain(state);
    verify(state,"sk-16313",[2]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16311-classic-sk-16313] 鬼火 decline stays consumed without disclosure",()=>{
  const g=setup(),w=end(g),raw=saveSpirit(g,b,w)!;
  const view=JSON.stringify(perspective(g,1));
  g.turn.skipped.push("end");
  expect(answerSpirit(g,b,w,0,null)).toBe(false);
  g.turn.skipped.pop();
  expect(answerSpirit(g,b,w,0,null)).toBe("declined");
  expect(restoreSpirit(clone(g),b,raw)).toBe(undefined);
  expect(spiritWindow(g,{...b,cursor:2})).toBe(undefined);
  expect(JSON.stringify(perspective(g,1))).toBe(view);
  expect(g.stack.length).toBe(0);
});
function die(g:Game){
  updateVitals(g,g.players[0],"loseHp",5);
  expect(detonate(g,b,g.sequence)).toBe(false);
  fall(g,g.players[0],1);
}
test("[msgs-16311-classic-sk-16314] 冥爆 confirmed death, native dead-source fire and replay",()=>{
  const g=setup();
  g.turn.seat=2;
  die(g);
  const copy=clone(g);
  for(const state of [g,copy]){
    expect(detonate(state,b,state.sequence-1)).toBe(false);
    expect(detonate(state,b,state.sequence)).toBe(true);
    expect(detonate(state,b,state.sequence)).toBe(false);
    drain(state);
    verify(state,"sk-16314",[2,3,1]);
    expect(state.players.map(p=>p.hp)).toEqual([0,3,3,3]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16311-classic-sk-16314] 冥爆 rejects fabricated or missing evidence",()=>{
  const g=setup();
  emit(g,{type:"death",actor:0});
  expect(detonate(g,b,g.sequence)).toBe(false);
  die(g);
  const other=clone(g);
  other.changes[0].pop();
  g.ticks.pop();
  for(const state of [g,other])expect(detonate(state,b,state.sequence)).toBe(false);
});
test("[msgs-16311-classic-sk-16314] 冥爆 chain propagation does not replace direct hits",()=>{
  const g=setup();
  g.players[1].linked=g.players[2].linked=true;
  die(g);
  expect(detonate(g,b,g.sequence)).toBe(true);
  drain(g);
  verify(g,"sk-16314",[1,2,2,3]);
  expect(g.players[2].hp).toBe(2);
});
test("[msgs-16311-classic-sk-16314] 冥爆 zero cap fall via loseMaxHp",()=>{
  const g=setup();
  resolveEffect(g,{kind:"loseMaxHp",target:0,amount:5});
  expect(detonate(g,b,g.sequence)).toBe(true);
  drain(g);
  verify(g,"sk-16314",[1,2,3]);
});
