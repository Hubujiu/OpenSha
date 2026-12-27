import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {damage} from "../engine/damage.ts";
import {resolveEffect} from "../engine/effects.ts";
import {perspective} from "../engine/view.ts";
import {emit} from "../engine/zones.ts";
import {bindStage} from "../engine/abilities/h1-05.ts";
import {answerMa,maMian,maWindow,restoreMa,saveMa,trickery} from "../engine/abilities/msgs-16322.ts";

const b={...maMian,matchId:"private-ma-match",scenarioRevision:"preview-05",owner:0,cursor:3};
function setup(){
  const g=bench(["张飞","黄盖","赵云","吕布"],[[],["杀","桃"]]);
  g.players[0].hp=g.players[0].maxHp=6;
  g.prompt=null;
  expect(bindStage(g,b)).toBe(true);
  return g;
}
function origins(g:ReturnType<typeof setup>){
  return g.events.filter(e=>e.type==="skill" && e.actor===0)
    .map(e=>(e as unknown as {origin:unknown}).origin);
}
const origin=(skillId:string)=>({versionKey:b.versionKey,skillId,sourceId:"printed",branchId:"base"});

test("[msgs-16322-classic-sk-16324] 诡计 mandatory seeded judgement discard, wrong binding and stale phase",()=>{
  const g=setup(),p=g.players[0];
  p.delays.push({card:take(g,"闪电"),source:1},{card:take(g,"乐不思蜀"),source:2});
  const all=p.delays.map(d=>d.card);
  expect(trickery(g,b,g.sequence)).toBe(false);
  g.turn.phase="prepare";
  emit(g,{type:"phase",actor:0,phase:"prepare"});
  const before=JSON.stringify(g);
  for(const wrong of [{...b,stage:3},{...b,revision:36408},{...b,owner:1},{...b,matchId:"other"},
    {...b,versionKey:"msgs-16328-classic",revision:36403,stage:3}]){
    expect(trickery(g,wrong,g.sequence)).toBe(false);
  }
  expect(trickery(g,b,g.sequence-1)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const copy=JSON.parse(before);
  for(const state of [g,copy]){
    expect(trickery(state,b,state.sequence)).toBe(true);
    expect(trickery(state,b,state.sequence)).toBe(false);
    expect(origins(state)).toEqual([origin("sk-16324")]);
    const remaining=state.players[0].delays[0].card;
    expect(state.players[0].delays.length).toBe(1);
    expect(state.discardPile).toEqual(all.filter(i=>i!==remaining));
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16322-classic-sk-16325] 反馈 once for a two-point hit, hidden hand, exact restore and deterministic take",()=>{
  const g=setup();
  damage(g,{kind:"damage",source:1,target:0,nature:"normal",spread:false,damage:2});
  const w=maWindow(g,b);
  if(!w || w.skillId!=="sk-16325")throw Error("missing damage window");
  expect(w.amount).toBe(2);
  expect(w.hand).toBe(true);
  expect(w.equipment).toEqual([]);
  const raw=saveMa(g,b,w)!;
  const forged=JSON.parse(raw);
  forged.state.equipment.push(g.players[1].hand[0]);
  expect(restoreMa(g,b,JSON.stringify(forged))).toBe(undefined);
  expect(restoreMa(g,{...b,cursor:4},raw)).toBe(undefined);
  expect(restoreMa(g,{...b,matchId:"x"},raw)).toBe(undefined);
  expect(restoreMa(g,b,"{")).toBe(undefined);
  const saved=JSON.stringify(g);
  expect(answerMa(g,b,w,1,"hand")).toBe(undefined);
  expect(answerMa(g,b,w,0,g.players[1].hand[0])).toBe(undefined);
  expect(answerMa(g,{...b,cursor:4},w,0,"hand")).toBe(undefined);
  expect(JSON.stringify(g)).toBe(saved);
  const copy=JSON.parse(saved);
  for(const state of [g,copy]){
    const restored=restoreMa(state,b,raw)!;
    expect(answerMa(state,b,restored,0,"hand")).toBe("obtained");
    expect(answerMa(state,b,restored,0,"hand")).toBe(undefined);
    expect(maWindow(state,b)).toBe(undefined);
    expect(restoreMa(state,b,raw)).toBe(undefined);
    expect(state.players[0].hand.length).toBe(1);
    expect(state.players[1].hand.length).toBe(1);
    expect(origins(state)).toEqual([origin("sk-16325")]);
    const view=perspective(state,2);
    expect("h1Stage05" in view).toBe(false);
    expect("hand" in view.players[0]).toBe(false);
    expect(view.events.some(e=>e.type==="take" && e.card===null)).toBe(true);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16322-classic-sk-16325] 反馈 real equipment vs decline, no source and shield absorption",()=>{
  for(const accept of [true,false]){
    const g=setup();
    equip(g,1,"八卦阵");
    const id=g.players[1].equipment.armor!;
    g.players[0].shield=1;
    damage(g,{kind:"damage",source:1,target:0,nature:"normal",spread:false,damage:1});
    expect(maWindow(g,b)).toBe(undefined);
    damage(g,{kind:"damage",source:null,target:0,nature:"normal",spread:false,damage:1});
    expect(maWindow(g,b)).toBe(undefined);
    damage(g,{kind:"damage",source:1,target:0,nature:"normal",spread:false,damage:1});
    const w=maWindow(g,b)!;
    expect(answerMa(g,b,w,0,accept?id:"decline")).toBe(accept?"obtained":"declined");
    expect(g.players[0].hand.includes(id)).toBe(accept);
    expect(g.players[1].equipment.armor===id).toBe(!accept);
    expect(origins(g).length).toBe(Number(accept));
    expect(answerMa(g,b,w,0,id)).toBe(undefined);
  }
});
test("[msgs-16322-classic-sk-16327] 炼狱 no selective target, all living others including allies, cancellable",()=>{
  const g=setup();
  g.turn.phase="end";
  g.players[2].team=g.players[0].team;
  emit(g,{type:"phase",actor:0,phase:"end"});
  const w=maWindow(g,b)!;
  const raw=saveMa(g,b,w)!;
  const copy=JSON.parse(JSON.stringify(g));
  const cancel=restoreMa(copy,b,raw)!;
  expect(answerMa(copy,b,cancel,0,"decline")).toBe("declined");
  expect(answerMa(copy,b,cancel,0,"all")).toBe(undefined);
  expect(origins(copy)).toEqual([]);
  const bad=JSON.parse(raw);
  bad.state.targets=[1,3];
  expect(restoreMa(g,b,JSON.stringify(bad))).toBe(undefined);
  expect(answerMa(g,b,w,0,1)).toBe(undefined);
  const depth=g.stack.length,hp=g.players.map(p=>p.hp);
  expect(answerMa(g,b,w,0,"all")).toBe("fire");
  expect(g.stack.slice(depth)).toEqual([3,2,1].map(target=>({kind:"damage",source:0,target,damage:1,nature:"fire",spread:true})));
  while(g.stack.length>depth){
    const e=g.stack.pop()!;
    if(e.kind==="phase" || e.kind==="phaseBody" || e.kind==="next" || e.kind==="extraTurn" ||
      e.kind==="resume" || e.kind==="skip" || e.kind==="start")throw Error("unexpected scheduler step");
    resolveEffect(g,e);
  }
  expect(g.players.map((p,i)=>hp[i]-p.hp)).toEqual([0,1,1,1]);
  expect(origins(g)).toEqual([origin("sk-16327")]);
  expect(restoreMa(g,b,raw)).toBe(undefined);
});
