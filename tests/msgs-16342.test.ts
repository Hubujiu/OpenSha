import { test,expect } from "nsh/test";
import { bench } from "./lab.ts";
import { take,equip } from "./position.ts";
import type { Game,Phase } from "../engine/model.ts";
import { resolveEffect } from "../engine/effects.ts";
import { checkTransfers,locations } from "../engine/ledger.ts";
import { perspective } from "../engine/view.ts";
import { discard,receive } from "../engine/movement.ts";
import { detach,emit } from "../engine/zones.ts";
import { alchemy,demonArrows,demonPath,lossWindow,restoreLoss,settleAlchemy,yeCha } from "../engine/abilities/msgs-16342.ts";
import type { NightWatch } from "../engine/abilities/msgs-16342.ts";

const binding=():NightWatch=>({versionKey:yeCha.versionKey,mode:yeCha.mode,stage:yeCha.stage,owner:0,revision:41596,cursor:1,matchId:"night",scenarioRevision:"stage-v1"});
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function start(phase:Phase,actor=0,retrial=false){
  const g=bench(["张飞",retrial?"司马懿":"赵云","吕布"]);
  g.players[0].hp=g.players[0].maxHp=12;
  g.turn.seat=actor;
  g.turn.phase=phase;
  g.stack=[];
  g.transfers=[];
  g.prompt=null;
  emit(g,{type:"phase",actor,phase});
  return g;
}
function drain(g:Game){
  while(g.stack.length && !g.prompt){
    const e=g.stack.pop()!;
    if(e.kind==="start" || e.kind==="phase" || e.kind==="skip" || e.kind==="phaseBody" ||
       e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")throw Error(e.kind);
    resolveEffect(g,e);
  }
}
function branches(g:Game){
  return g.events.flatMap(e=>"origin" in e?[e.origin]:[]);
}
const origin=(skillId:string,branchId:string)=>({versionKey:"msgs-16342-classic",skillId,branchId,sourceId:"printed"});

test("[msgs-16342-classic-sk-16344] 魔道 exact third-stage preparation, compulsory draw and privacy",()=>{
  const g=start("prepare"),s=binding(),seq=g.sequence;
  const before=clone(g);
  for(const wrong of [{...s,stage:2},{...s,mode:"身份"},{...s,versionKey:"msgs-16315-classic"},{...s,owner:1}]){
    expect(demonPath(g,wrong,seq)).toBe(false);
  }
  expect(demonPath(g,s,seq-1)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(before));
  expect(demonPath(g,s,seq)).toBe(true);
  expect(g.players[0].hand.length).toBe(2);
  expect(demonPath(g,s,g.sequence)).toBe(false);
  expect(branches(g)).toEqual([origin("sk-16344","base")]);
  const view=perspective(g,1);
  expect(view.players[0].handSize).toBe(2);
  expect("hand" in view.players[0]).toBe(false);
  expect(view.events.some(e=>e.seq>seq && "card" in e)).toBe(false);
  checkTransfers(before,g);
});

test("[msgs-16342-classic-sk-16349] 魔箭 declines silently and cannot be reopened in the same window",()=>{
  const g=start("play"),s=binding(),seq=g.sequence,before=JSON.stringify(g);
  expect(demonArrows(g,s,seq-1,true)).toBe(undefined);
  expect(demonArrows(g,s,seq,false)).toBe("declined");
  expect(demonArrows(g,s,seq,true)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(demonArrows(g,s,g.sequence,true)).toBe("play");
  expect(demonArrows(g,s,g.sequence,true)).toBe(undefined);
});
test("[msgs-16342-classic-sk-16349] 魔箭 launches real AOE without a physical material or slash quota",()=>{
  const g=start("play"),before=clone(g),replay=clone(g);
  for(const state of [g,replay]){
    expect(demonArrows(state,binding(),state.sequence,true)).toBe("play");
    expect(branches(state)).toEqual([origin("sk-16349","base")]);
    expect(state.stack.filter(e=>e.kind==="target").length).toBe(2);
    drain(state);
    expect(state.players.map(p=>p.hp)).toEqual(before.players.map(p=>p.hp-Number(p.seat!==0)));
    expect(state.turn.attacks).toBe(before.turn.attacks);
    expect(state.transfers.length).toBe(0);
    checkTransfers(before,state);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(replay));
});

function loss(red:boolean,retrial=false){
  const g=start("play",1,retrial),s=binding(),p=g.players[0];
  p.hp=10;
  const top=red?take(g,"桃","♥"):take(g,"杀","♠");
  g.drawPile.push(top);
  const hidden=take(g,"闪");
  p.hand.push(hidden);
  receive(g,g.players[2],hidden,detach(g,p,hidden));
  const saved=JSON.stringify(lossWindow(g,s,0));
  return {g,s,saved,hidden,top};
}
test("[msgs-16342-classic-sk-16350] 丹术 off-turn private loss snapshot rejects forged, stale and duplicate choices",()=>{
  const {g,s,saved,hidden}=loss(true),before=JSON.stringify(g);
  expect(restoreLoss(g,s,0,saved)?.moves[0].id).toBe(hidden);
  for(const patch of [{matchId:"elsewhere"},{scenarioRevision:"old"},{revision:37711},{cursor:2}]){
    expect(restoreLoss(g,{...s,...patch},0,saved)).toBe(undefined);
  }
  expect(restoreLoss(g,s,0,JSON.stringify({...JSON.parse(saved),owner:1}))).toBe(undefined);
  expect(restoreLoss(g,s,0,JSON.stringify({...JSON.parse(saved),moves:[]}))).toBe(undefined);
  expect(restoreLoss({...g,revision:g.revision+1},s,0,saved)).toBe(undefined);
  expect(restoreLoss({...g,sequence:g.sequence+1},s,0,saved)).toBe(undefined);
  expect(lossWindow({...g,turn:{...g.turn,seat:0}},s,0)).toBe(undefined);
  expect(lossWindow(g,s,1)).toBe(undefined);
  expect(alchemy(g,s,0,saved,false)).toBe("declined");
  expect(alchemy(g,s,0,saved,true)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const view=perspective(g,1);
  expect("transfers" in view).toBe(false);
  expect(view.events.some(e=>"card" in e && e.card===hidden)).toBe(false);
});
test("[msgs-16342-classic-sk-16350] 丹术 one window per grouped hand/equipment loss and red/black replay",()=>{
  for(const red of [true,false]){
    const {g,s,top}=loss(red),p=g.players[0];
    equip(g,0,"八卦阵");
    const gear=p.equipment.armor!;
    discard(g,gear,detach(g,p,gear));
    const saved=JSON.stringify(lossWindow(g,s,0)),copy=clone({g,s});
    for(const {g:t,s:b} of [{g,s},copy]){
      const trial=alchemy(t,b,0,saved,true);
      if(!trial || typeof trial==="string")throw Error("missing judgement");
      expect(lossWindow(t,b,1)).toBe(undefined);
      expect(settleAlchemy(t,b,trial,0,null)).toBe(undefined);
      const restored=clone(trial);
      for(const seat of [1,2])expect(settleAlchemy(t,b,restored,seat,null)).toBe("next");
      expect(settleAlchemy(t,b,restored,0,null)).toBe(red?"red":"black");
      drain(t);
      expect(t.players[0].hp).toBe(red?11:10);
      expect(t.discardPile.includes(top)).toBe(true);
      expect(branches(t)).toEqual([origin("sk-16350","judge"),origin("sk-16350",red?"red":"black")]);
      locations(t);
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify({g,s}));
  }
});
test("[msgs-16342-classic-sk-16350] 丹术 judges the final 鬼才 replacement, not the original black reveal",()=>{
  const {g,s,saved,top}=loss(false,true);
  const card=take(g,"桃","♥");
  g.players[1].hand.push(card);
  const trial=alchemy(g,s,0,saved,true);
  if(!trial || typeof trial==="string")throw Error("missing judgement");
  expect(settleAlchemy(g,s,trial,1,top)).toBe(undefined);
  expect(settleAlchemy(g,s,trial,1,card)).toBe("next");
  expect(settleAlchemy(g,s,trial,2,null)).toBe("next");
  expect(settleAlchemy(g,s,trial,0,null)).toBe("red");
  drain(g);
  expect(g.players[0].hp).toBe(11);
  expect(g.discardPile.slice(-2)).toEqual([top,card]);
  locations(g);
});

test("[msgs-16342-classic-sk-16349] 魔箭 keeps the standard 闪 response window",()=>{
  const g=start("play"),card=take(g,"闪");
  g.players[1].hand.push(card);
  expect(demonArrows(g,binding(),g.sequence,true)).toBe("play");
  drain(g);
  expect(g.prompt?.kind).toBe("evade");
  expect(g.prompt?.actor).toBe(1);
  expect(g.players[1].hp).toBe(g.players[1].maxHp);
  expect(g.players[1].hand).toEqual([card]);
});
