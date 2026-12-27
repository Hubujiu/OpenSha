import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {take} from "./position.ts";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {bindStage} from "../engine/abilities/h1-07.ts";
import {answerHei,heiWindow,heiWuChang,restoreHei,saveHei,trickery} from "../engine/abilities/msgs-16332.ts";

const b={...heiWuChang,owner:0,matchId:"private-hei",scenarioRevision:"trial-07",cursor:1};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["张飞","赵云","吕布","马超"]);
  g.players[0].hp=7;
  g.players[0].maxHp=heiWuChang.maxHp;
  g.prompt=null;
  g.stack=[];
  expect(bindStage(g,b)).toBe(true);
  return g;
}
function enter(g:Game,phase:"prepare"|"end"){
  g.turn.phase=phase;
  emit(g,{type:"phase",phase,actor:0});
}
function drain(g:Game){
  while(g.stack.length && !g.prompt){
    const e=g.stack.pop()!;
    if(e.kind==="start" || e.kind==="phase" || e.kind==="skip" || e.kind==="phaseBody" ||
      e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")throw Error(e.kind);
    resolveEffect(g,e);
  }
}
function verify(g:Game,...ids:string[]){
  expect(g.events.flatMap(e=>"origin" in e?[e.origin]:[]))
    .toEqual(ids.map(skillId=>({versionKey:b.versionKey,skillId,branchId:"base",sourceId:"printed"})));
  expect(JSON.stringify(perspective(g,1)).includes(b.matchId)).toBe(false);
}
function delays(g:Game){
  g.players[0].delays.push({card:take(g,"闪电"),source:1},{card:take(g,"杀"),source:2,as:"乐不思蜀"});
}
test("[msgs-16332-classic-sk-16334] 诡计 seeded mandatory discard and saved follow-up",()=>{
  const g=setup();
  g.players[1].linked=true;
  delays(g);
  const cards=g.players[0].delays.map(d=>d.card);
  enter(g,"prepare");
  expect(heiWindow(g,b)).toBe(undefined);
  const copy=clone(g);
  expect(trickery(g,{...b,revision:36394},g.sequence)).toBe(false);
  expect(trickery(g,b,g.sequence-1)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  for(const state of [g,copy]){
    expect(trickery(state,b,state.sequence)).toBe(true);
    expect(trickery(state,b,state.sequence)).toBe(false);
    expect(state.players[0].delays.length).toBe(1);
    expect(cards.filter(id=>state.discardPile.includes(id)).length).toBe(1);
    verify(state,"sk-16334");
    const w=heiWindow(state,b)!;
    expect(w.skillId).toBe("sk-16341");
    expect(restoreHei(clone(state),b,saveHei(state,b,w)!)).toEqual(w);
    expect(answerHei(state,b,w,0,[1])).toBe("resolved");
    drain(state);
    verify(state,"sk-16334","sk-16341");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16332-classic-sk-16336] 索命 any subset including self, validation and private restore",()=>{
  const g=setup();
  g.players[2].linked=true;
  expect(heiWindow(g,b)).toBe(undefined);
  enter(g,"end");
  const w=heiWindow(g,b)!,raw=saveHei(g,b,w)!,copy=clone(g);
  expect(w.targets).toEqual([0,1,3]);
  expect(restoreHei(g,b,raw.replace("[0,1,3]","[0,2,3]"))).toBe(undefined);
  expect(restoreHei(g,{...b,cursor:2},raw)).toBe(undefined);
  expect(restoreHei(g,{...b,matchId:"other"},raw)).toBe(undefined);
  expect(answerHei(g,b,w,1,[1])).toBe(false);
  for(const bad of [[],[0,0],[3,2],[4]])expect(answerHei(g,b,w,0,bad)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  for(const state of [g,copy]){
    const menu=state===g?w:restoreHei(state,b,raw)!;
    expect(answerHei(state,b,menu,0,[3,0])).toBe("resolved");
    expect(answerHei(state,b,menu,0,[1])).toBe(false);
    expect(state.players.map(p=>p.linked)).toEqual([true,false,true,true]);
    verify(state,"sk-16336");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16332-classic-sk-16341] 吸星 next preparation thunder and propagation before heal",()=>{
  const g=setup();
  enter(g,"end");
  expect(answerHei(g,b,heiWindow(g,b)!,0,[1,3,0])).toBe("resolved");
  g.turn.number++;
  enter(g,"prepare");
  expect(trickery(g,b,g.sequence)).toBe(false);
  const w=heiWindow(g,b)!;
  expect(w.targets).toEqual([1,3]);
  for(const bad of [[0],[2],[3,1]])expect(answerHei(g,b,w,0,bad)).toBe(false);
  expect(answerHei(g,b,w,0,[1])).toBe("resolved");
  expect(g.players[0].hp).toBe(7);
  const copy=clone(g);
  for(const state of [g,copy]){
    drain(state);
    verify(state,"sk-16336","sk-16341");
    expect(state.events.flatMap(e=>e.type==="damage"?[[e.actor,e.nature,e.amount]]:
      e.type==="heal"?[[e.actor,"heal",e.amount]]:[])).toEqual(
      [[1,"thunder",1],[0,"thunder",1],[3,"thunder",1],[0,"heal",1]]);
    expect(state.players.map(p=>p.hp)).toEqual([7,3,4,3]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16332-classic-sk-16341] 吸星 and 索命 silent decline, stale phase and skipped phase",()=>{
  for(const phase of ["prepare","end"] as const){
    const g=setup();
    g.players[1].linked=true;
    enter(g,phase);
    const w=heiWindow(g,b)!,raw=saveHei(g,b,w)!;
    const view=JSON.stringify(perspective(g,1));
    g.turn.skipped.push(phase);
    expect(answerHei(g,b,w,0,null)).toBe(false);
    g.turn.skipped.pop();
    expect(answerHei(g,b,w,0,null)).toBe("declined");
    expect(restoreHei(clone(g),b,raw)).toBe(undefined);
    expect(heiWindow(g,{...b,cursor:2})).toBe(undefined);
    expect(JSON.stringify(perspective(g,1))).toBe(view);
    verify(g);
  }
});
test("[msgs-16332-classic-sk-16341] 吸星 shield absorption still allows recovery, capped at nine",()=>{
  for(const hp of [7,9]){
    const g=setup();
    g.players[0].hp=hp;
    g.players[1].linked=true;
    g.players[1].shield=1;
    enter(g,"prepare");
    expect(answerHei(g,b,heiWindow(g,b)!,0,[1])).toBe("resolved");
    drain(g);
    expect(g.players[1].shield).toBe(0);
    expect(g.players[1].hp).toBe(4);
    expect(g.players[0].hp).toBe(Math.min(hp+1,9));
    verify(g,"sk-16341");
  }
});
