import {expect,test} from "nsh/test";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";

import {emit,detach} from "../engine/zones.ts";
import {receive} from "../engine/movement.ts";
import {perspective} from "../engine/view.ts";
import {commit} from "../engine/use.ts";
import {setup,take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h111.ts";
import {allowsB,banB,bindB,bindingB,borderB,borderPhaseB,expireB,measureB,pactB,penaltyB,penaltyOptionsB,
  restoreB,saveB,southB,southOptionsB,southUseB,trackB} from "../engine/abilities/h111b.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function start(id:number,hands:string[][]=[]){
  const g=setup(hands),key="msgs-"+id+"-classic",p=g.players[0];
  p.general=trialGeneral(key);p.hp=p.maxHp=p.general.hp;
  g.turn.seat=0;g.turn.phase="play";g.stack=[];g.prompt=null;g.modes=[];
  expect(bindB(g,0,"msgs-1493-classic","bad")).toBe(undefined);
  const b=bindB(g,0,key,"private-11")!;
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
function phase(g:Game,actor:number,name:"prepare"|"play"|"discard"|"end"){
  g.turn.seat=actor;g.turn.phase=name;g.prompt=null;
  emit(g,{type:"phase",actor,phase:name});
}
function drain(g:Game){
  while(!g.prompt && g.stack.length){
    if(g.stack.at(-1)?.kind==="resume"){g.stack.pop();return}
    step(g);
  }
}
function slash(g:Game){
  g.turn.seat=1;
  const card=g.players[1].hand.find(id=>g.scenario.cards[id].name==="杀")!;
  commit(g,{actor:1,target:0,card},false);
  while(g.stack.length){
    const e=g.stack.at(-1)!;
    if(e.kind==="time" && e.point==="成为目标后")return;
    step(g);
  }
  throw Error("missing target");
}
test("[msgs-4073-classic-sk-4074] 度断 recast, draw and immunity or compulsory discard and no dodge",()=>{
  for(const mode of ["draw","discard"] as const){
    const {g,b}=start(4073,[["桃","闪"],["杀","酒","杀"]]);
    const card=g.players[0].hand[0],choice={card,mode};
    expect(measureB(g,b,0,g.sequence,choice)).toBe(false);
    slash(g);
    const cancel=clone(g);
    expect(measureB(cancel,b,0,cancel.sequence,null)).toBe(true);
    expect(measureB(cancel,b,0,cancel.sequence,choice)).toBe(false);
    check(cancel,b);
    expect(measureB(g,b,1,g.sequence,choice)).toBe(false);
    expect(measureB(g,b,0,g.sequence-1,choice)).toBe(false);
    expect(measureB(g,b,0,g.sequence,choice)).toBe(true);
    expect(g.discardPile.includes(card)).toBe(true);
    expect(g.players[0].hand.length).toBe(2);
    const copy=restore(g,b);
    for(const state of [g,copy]){
      if(mode==="discard"){
        expect(penaltyOptionsB(state,b,0)).toBe(undefined);
        const q=penaltyOptionsB(state,b,1)!;
        expect(q.count).toBe(1);
        expect(penaltyB(state,b,1,state.sequence,[])).toBe(false);
        expect(penaltyB(state,b,1,state.sequence,[q.cards[0]])).toBe(true);
      }
      drain(state);
      expect(state.players[0].hp).toBe(mode==="draw"?3:2);
      expect(state.players[1].hand.length).toBe(mode==="draw"?4:1);
      slash(state);
      expect(measureB(state,b,0,state.sequence,null)).toBe(false);
      check(state,b,"sk-4074");
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  }
});
test("[msgs-4073-classic-sk-4075] 共损 exact payment, declaration, bilateral hand lock, expiry and death",()=>{
  const {g,b}=start(4073,[["桃","闪","火杀"],["杀"],["杀"]]);
  const [x,y,z]=g.players[0].hand,choice={target:1,cards:[x,y],name:"杀"};
  phase(g,0,"play");
  const cancel=clone(g);
  expect(pactB(cancel,b,0,cancel.sequence,null)).toBe(true);
  expect(pactB(cancel,b,0,cancel.sequence,choice)).toBe(false);
  check(cancel,b);
  expect(pactB(g,b,0,g.sequence,{...choice,name:"闪电"})).toBe(false);
  expect(pactB(g,b,0,g.sequence,{...choice,cards:[x,x]})).toBe(false);
  expect(pactB(g,b,0,g.sequence,choice)).toBe(true);
  expect(banB(g,b)).toEqual({target:1,name:"杀"});
  expect(allowsB(g,0,z)).toBe(false);
  expect(allowsB(g,1,g.players[1].hand[0])).toBe(false);
  expect(allowsB(g,2,g.players[2].hand[0])).toBe(true);
  const copy=restore(g,b);
  copy.players[0].life="dead";
  expect(allowsB(copy,1,copy.players[1].hand[0])).toBe(true);
  g.turn.number++;g.turn.seat=1;
  expect(expireB(g,b)).toBe(false);
  expect(allowsB(g,0,z)).toBe(false);
  g.turn.number++;g.turn.seat=0;
  expect(expireB(g,b)).toBe(true);
  expect(allowsB(g,0,z)).toBe(true);
  check(g,b,"sk-4075");
});
test("[msgs-4067-classic-sk-4068] 图南 private top, printed unlimited distance vs ranged slash",()=>{
  for(const mode of ["printed","slash"] as const){
    const {g,b}=start(4067);
    g.prompt={kind:"play",actor:0};
    const card=take(g,mode==="printed"?"杀":"闪");
    g.drawPile.push(card);
    const before=JSON.stringify(g);
    expect(southB(g,b,0,g.sequence,0)).toBe(false);
    expect(southB(g,b,0,g.sequence,null)).toBe(true);
    expect(JSON.stringify(g)).toBe(before);
    expect(southB(g,b,0,g.sequence,1)).toBe(true);
    expect(southOptionsB(g,b,0)).toBe(undefined);
    expect(southOptionsB(g,b,2)).toBe(undefined);
    expect(g.events.some(e=>e.type==="reveal" && e.card===card)).toBe(false);
    const opts=southOptionsB(g,b,1)!;
    expect(opts.card).toBe(card);
    expect(opts.options.some(a=>a.mode==="slash" && a.target===3)).toBe(false);
    expect(southUseB(g,b,1,g.sequence,{mode:"slash",target:3})).toBe(false);
    const target=mode==="printed"?3:2,copy=restore(g,b);
    for(const state of [g,copy]){
      expect(southUseB(state,b,1,state.sequence,{mode,target})).toBe(true);
      drain(state);
      expect(state.players[target].hp).toBe(3);
      expect(state.discardPile.includes(card)).toBe(true);
      state.prompt={kind:"play",actor:0};
      expect(southB(state,b,0,state.sequence,2)).toBe(false);
      check(state,b,"sk-4068");
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  }
});
test("[msgs-4067-classic-sk-4069] 闭境 hidden mark, preparation discard or off-turn loss",()=>{
  for(const lost of [false,true]){
    const {g,b}=start(4067,[["桃"],["杀","酒","闪"]]),id=g.players[0].hand[0];
    phase(g,0,"end");
    const cancel=clone(g);
    expect(borderB(cancel,b,0,cancel.sequence,null)).toBe(true);
    expect(borderB(cancel,b,0,cancel.sequence,id)).toBe(false);
    check(cancel,b);
    expect(borderB(g,b,0,g.sequence,g.players[1].hand[0])).toBe(false);
    expect(borderB(g,b,0,g.sequence,id)).toBe(true);
    expect(g.events.at(-1)?.type).toBe("skill");
    g.turn.number++;
    if(lost){
      g.turn.seat=1;
      receive(g,g.players[1],id,detach(g,g.players[0],id));
      expect(trackB(g,b)).toBe(true);
      phase(g,1,"discard");
      expect(borderPhaseB(g,b,g.sequence)).toBe(true);
      expect(penaltyOptionsB(g,b,0)).toBe(undefined);
      const copy=restore(g,b);
      for(const state of [g,copy]){
        const q=penaltyOptionsB(state,b,1)!;
        expect(q.count).toBe(2);
        expect(penaltyB(state,b,1,state.sequence,[id,id])).toBe(false);
        expect(penaltyB(state,b,1,state.sequence,q.cards.slice(0,2))).toBe(true);
        expect(state.players[1].hand.length).toBe(2);
        expect(borderPhaseB(state,b,state.sequence)).toBe(false);
      }
      expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
    }else{
      phase(g,0,"prepare");
      expect(borderPhaseB(g,b,g.sequence)).toBe(true);
      expect(g.discardPile.includes(id)).toBe(true);
      expect(trackB(g,b)).toBe(false);
    }
    check(g,b,"sk-4069");
  }
});
