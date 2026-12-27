import {expect,test} from "nsh/test";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";

import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {setup} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h112.ts";
import {bindB,bindingB,bribeB,bribeOptionsB,courtB,courtOptionsB,replyB,restoreB,saveB} from "../engine/abilities/h112b.ts";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function start(id:number,hands:string[][]=[]){
  const g=setup(hands),key="msgs-"+id+"-classic",p=g.players[0];
  p.general=trialGeneral(key);p.hp=p.maxHp=p.general.hp;
  g.turn.seat=0;g.turn.phase="play";g.stack=[];g.prompt=null;g.modes=[];
  expect(bindB(g,0,"msgs-1493-classic","bad")).toBe(undefined);
  const b=bindB(g,0,key,"private-12")!;
  expect(bindingB(g)).toEqual(b);
  expect(bindB(g,0,key,"dup")).toBe(undefined);
  return {g,b};
}
type Binding=ReturnType<typeof start>["b"];
function check(g:Game,b:Binding,...ids:string[]){
  expect(g.events.flatMap(e=>"origin" in e?[e.origin]:[]))
    .toEqual(ids.map(skillId=>({versionKey:b.versionKey,skillId,sourceId:"printed",branchId:"base"})));
  expect(JSON.stringify(perspective(g,2)).includes(b.matchId)).toBe(false);
}
function restore(g:Game,b:Binding){
  const raw=saveB(g,b)!,copy=clone(g);
  expect(restoreB(copy,b,raw)).toBe(true);
  expect(restoreB(copy,b,raw+"x")).toBe(false);
  expect(restoreB(copy,{...b,matchId:"other"},raw)).toBe(false);
  copy.sequence++;
  expect(restoreB(copy,b,raw)).toBe(false);
  copy.sequence--;
  return copy;
}
function step(g:Game){
  const e=g.stack.pop()!;
  if(e.kind==="resume" || e.kind==="start" || e.kind==="phase" || e.kind==="skip" || e.kind==="phaseBody" ||
    e.kind==="next" || e.kind==="extraTurn")throw Error(e.kind);
  resolveEffect(g,e);
}
test("[msgs-3403-classic-sk-3404] 寝情 ordered discard, refill then compare against lord",()=>{
  const {g,b}=start(3403,[["桃"],["杀","闪"],["酒"],[],["杀","桃"]]);
  expect(courtOptionsB(g,b,0)).toEqual([]);
  g.turn.phase="end";emit(g,{type:"phase",actor:0,phase:"end"});
  const opts=courtOptionsB(g,b,0);
  expect(opts).toEqual([{target:1,card:null},{target:4,card:null}]);
  const cancel=clone(g);
  expect(courtB(cancel,b,0,cancel.sequence,null)).toBe(true);
  expect(courtB(cancel,b,0,cancel.sequence,opts)).toBe(false);
  check(cancel,b);
  expect(courtB(g,b,0,g.sequence,[opts[0],opts[0]])).toBe(false);
  expect(courtB(g,b,0,g.sequence,[{target:1,card:g.players[1].hand[0]}])).toBe(false);
  expect(courtB(g,b,0,g.sequence-1,opts)).toBe(false);
  const copy=restore(g,b);
  for(const state of [g,copy]){
    expect(courtB(state,b,0,state.sequence,opts.slice().reverse())).toBe(true);
    expect(state.events.slice(-5).map(e=>e.type)).toEqual(["discard","discard","draw","draw","draw"]);
    expect(state.players.map(p=>p.hand.length)).toEqual([3,2,1,0,2]);
    check(state,b,"sk-3404");
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
function hit(g:Game,source:number|null){
  g.stack.push({kind:"damage",source,target:0,nature:"normal",damage:1,spread:false});
  step(g);
}
test("[msgs-3403-classic-sk-3405] 贿生 private take prevents one hit and locks only its source",()=>{
  const {g,b}=start(3403,[["桃","闪"]]),[a,z]=g.players[0].hand;
  hit(g,null);
  expect(bribeB(g,b,0,g.sequence,[a])).toBe(false);
  g.stack.pop();hit(g,1);
  const cancel=clone(g);
  expect(bribeB(cancel,b,0,cancel.sequence,null)).toBe(true);
  expect(bribeB(cancel,b,0,cancel.sequence,[a])).toBe(false);
  check(cancel,b);
  expect(bribeB(g,b,0,g.sequence,[a,a])).toBe(false);
  expect(bribeB(g,b,0,g.sequence,[a,z])).toBe(true);
  expect(bribeOptionsB(g,b,1)?.cards).toEqual([a,z]);
  expect(bribeOptionsB(g,b,2)).toBe(undefined);
  expect(g.events.at(-1)?.type).toBe("skill");
  expect(replyB(g,b,2,g.sequence,{take:a})).toBe(false);
  expect(replyB(g,b,1,g.sequence-1,{take:a})).toBe(false);
  const copy=restore(g,b);
  for(const state of [g,copy]){
    expect(replyB(state,b,1,state.sequence,{take:a})).toBe(true);
    expect(state.stack.length).toBe(0);
    expect(state.players[0].hp).toBe(3);
    expect(state.players[1].hand).toEqual([a]);
    hit(state,1);
    expect(bribeB(state,b,0,state.sequence,[z])).toBe(false);
    state.stack.pop();hit(state,2);
    expect(bribeB(state,b,0,state.sequence,[z])).toBe(true);
    check(state,b,"sk-3405","sk-3405");
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-3403-classic-sk-3405] 贿生 equal payment preserves hit and future eligibility",()=>{
  const {g,b}=start(3403,[["桃","闪"],["杀","酒"]]);
  hit(g,1);
  const cards=g.players[0].hand.slice(),[x,y]=g.players[1].hand;
  expect(bribeB(g,b,0,g.sequence,cards)).toBe(true);
  expect(replyB(g,b,1,g.sequence,{discard:[x]})).toBe(false);
  expect(replyB(g,b,1,g.sequence,{discard:[x,x]})).toBe(false);
  expect(replyB(g,b,1,g.sequence,{discard:[x,y]})).toBe(true);
  expect(bribeB(g,b,0,g.sequence,cards)).toBe(false);
  while(g.stack.length && g.stack.at(-1)?.kind!=="applyDamage")step(g);
  expect(bribeB(g,b,0,g.sequence,cards)).toBe(false);
  step(g);
  expect(g.players[0].hp).toBe(2);
  expect(g.players[1].hand.length).toBe(0);
  hit(g,1);
  expect(bribeB(g,b,0,g.sequence,cards)).toBe(true);
});
