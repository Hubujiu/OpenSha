import { bindStage } from "../engine/abilities/h1-05.ts";
import { test,expect } from "nsh/test";
import { bench } from "./lab.ts";
import { take,equip } from "./position.ts";
import type { Game,Phase } from "../engine/model.ts";
import { resolveEffect } from "../engine/effects.ts";
import { checkTransfers,locations } from "../engine/ledger.ts";
import { perspective } from "../engine/view.ts";
import { discard,receive } from "../engine/movement.ts";
import { detach,emit } from "../engine/zones.ts";
import { ignite,commandBeasts,chooseVictim,saveLoss,demonPath,lossWindow,restoreLoss,settleFlame,luoSha } from "../engine/abilities/msgs-16351.ts";
import type { FlameWatch } from "../engine/abilities/msgs-16351.ts";

const binding=():FlameWatch=>({versionKey:luoSha.versionKey,mode:luoSha.mode,stage:luoSha.stage,owner:0,revision:36439,cursor:1,matchId:"night",scenarioRevision:"stage-v1"});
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
  bindStage(g,binding());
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
const origin=(skillId:string,branchId:string)=>({versionKey:"msgs-16351-classic",skillId,branchId,sourceId:"printed"});

test("[msgs-16351-classic-sk-16346] 魔道 exact third-stage preparation, compulsory draw and privacy",()=>{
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
  expect(branches(g)).toEqual([origin("sk-16346","base")]);
  const view=perspective(g,1);
  expect(view.players[0].handSize).toBe(2);
  expect("hand" in view.players[0]).toBe(false);
  expect(view.events.some(e=>e.seq>seq && "card" in e)).toBe(false);
  checkTransfers(before,g);
});

test("[msgs-16351-classic-sk-16353] 驭兽 declines silently and cannot be reopened in the same window",()=>{
  const g=start("play"),s=binding(),seq=g.sequence,before=JSON.stringify(g);
  expect(commandBeasts(g,s,seq-1,true)).toBe(undefined);
  expect(commandBeasts(g,s,seq,false)).toBe("declined");
  expect(commandBeasts(g,s,seq,true)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(commandBeasts(g,s,g.sequence,true)).toBe("play");
  expect(commandBeasts(g,s,g.sequence,true)).toBe(undefined);
});
test("[msgs-16351-classic-sk-16353] 驭兽 launches real AOE without a physical material or slash quota",()=>{
  const g=start("play"),before=clone(g),replay=clone(g);
  for(const state of [g,replay]){
    expect(commandBeasts(state,binding(),state.sequence,true)).toBe("play");
    expect(branches(state)).toEqual([origin("sk-16353","base")]);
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
  const saved=saveLoss(g,s,0)!;
  return {g,s,saved,hidden,top};
}
test("[msgs-16351-classic-sk-16355] 魔炎 off-turn private loss snapshot rejects forged, stale and duplicate choices",()=>{
  const {g,s,saved,hidden}=loss(true),before=JSON.stringify(g);
  expect(restoreLoss(g,s,0,saved)?.moves[0].id).toBe(hidden);
  for(const patch of [{matchId:"elsewhere"},{scenarioRevision:"old"},{revision:37711},{cursor:2}]){
    expect(restoreLoss(g,{...s,...patch},0,saved)).toBe(undefined);
  }
  expect(restoreLoss(g,s,0,JSON.stringify({...JSON.parse(saved),stamp:[]}))).toBe(undefined);
  expect(restoreLoss(g,s,0,JSON.stringify({...JSON.parse(saved),state:{begin:0,end:1,moves:[]}}))).toBe(undefined);
  expect(restoreLoss({...g,revision:g.revision+1},s,0,saved)).toBe(undefined);
  expect(restoreLoss({...g,sequence:g.sequence+1},s,0,saved)).toBe(undefined);
  expect(lossWindow({...g,turn:{...g.turn,seat:0}},s,0)).toBe(undefined);
  expect(lossWindow(g,s,1)).toBe(undefined);
  expect(ignite(g,s,0,saved,false)).toBe("declined");
  expect(ignite(g,s,0,saved,true)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const view=perspective(g,1);
  expect("transfers" in view).toBe(false);
  expect(view.events.some(e=>"card" in e && e.card===hidden)).toBe(false);
});
test("[msgs-16351-classic-sk-16355] 魔炎 one window per grouped hand/equipment loss and replay after judgement",()=>{
  for(const red of [true,false]){
    const {g,s,top}=loss(red),p=g.players[0];
    equip(g,0,"八卦阵");
    const gear=p.equipment.armor!;
    discard(g,gear,detach(g,p,gear));
    const saved=saveLoss(g,s,0)!,copy=clone({g,s});
    for(const {g:t,s:b} of [{g,s},copy]){
      expect(ignite(t,b,0,saved,true)).toBe("judge");
      expect(lossWindow(t,b,1)).toBe(undefined);
      const initial=b.pending!;
      expect(chooseVictim(t,b,initial,0,2)).toBe(false);
      expect(settleFlame(t,b,initial,0,null)).toBe(undefined);
      expect(settleFlame(t,{...b,cursor:2},initial,1,null)).toBe(undefined);
      expect(settleFlame(t,b,initial,1,null)).toBe("next");
      expect(settleFlame(t,b,initial,2,null)).toBe(undefined);
      expect(settleFlame(t,b,b.pending!,2,null)).toBe("next");
      expect(settleFlame(t,b,b.pending!,0,null)).toBe(red?"red":"black");
      expect("h1Stage05" in perspective(t,1)).toBe(false);
      if(red){
        const pending=b.pending!;
        expect(chooseVictim(t,b,pending,1,2)).toBe(false);
        expect(chooseVictim(t,b,pending,0,0)).toBe(false);
        expect(chooseVictim(t,b,pending,0,99)).toBe(false);
        expect(chooseVictim(t,b,pending,0,2)).toBe(true);
        expect(chooseVictim(t,b,pending,0,1)).toBe(false);
      }else expect(chooseVictim(t,b,initial,0,2)).toBe(false);
      drain(t);
      expect(t.players[0].hp).toBe(10);
      expect(t.players[1].hp).toBe(t.players[1].maxHp);
      expect(t.players[2].hp).toBe(t.players[2].maxHp-(red?2:0));
      expect(t.events.some(e=>e.type==="damage" && e.source===0 && e.actor===2 &&
        e.amount===2 && e.nature==="fire")).toBe(red);
      expect(t.discardPile.includes(top)).toBe(true);
      expect(branches(t)).toEqual([origin("sk-16355","judge"),origin("sk-16355",red?"red":"black")]);
      locations(t);
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify({g,s}));
  }
});
test("[msgs-16351-classic-sk-16355] 魔炎 after 鬼才 replacement resumes the mandatory red target once",()=>{
  const {g,s,saved,top}=loss(false,true);
  const card=take(g,"桃","♥");
  g.players[1].hand.push(card);
  expect(ignite(g,s,0,saved,true)).toBe("judge");
  expect(settleFlame(g,s,s.pending!,1,top)).toBe(undefined);
  expect(settleFlame(g,s,s.pending!,1,card)).toBe("next");
  expect(settleFlame(g,s,s.pending!,2,null)).toBe("next");
  expect(settleFlame(g,s,s.pending!,0,null)).toBe("red");
  const replay=clone({g,s});
  for(const {g:t,s:b} of [{g,s},replay]){
    expect(chooseVictim(t,b,b.pending!+" ",0,1)).toBe(false);
    expect(chooseVictim(t,{...b,matchId:"other"},b.pending!,0,1)).toBe(false);
    expect(chooseVictim(t,b,b.pending!,0,1)).toBe(true);
    drain(t);
    expect(t.players[1].hp).toBe(t.players[1].maxHp-2);
    expect(t.discardPile.slice(-2)).toEqual([top,card]);
    locations(t);
  }
  expect(JSON.stringify(replay)).toBe(JSON.stringify({g,s}));
});
test("[msgs-16351-classic-sk-16353] 驭兽 uses 南蛮入侵 and keeps the standard 杀 response",()=>{
  const g=start("play"),card=take(g,"杀");
  g.players[1].hand.push(card);
  expect(commandBeasts(g,binding(),g.sequence,true)).toBe("play");
  drain(g);
  expect(g.prompt?.kind).toBe("duel");
  expect(g.prompt?.kind==="duel" && g.prompt.invasion).toBe(true);
  expect(g.prompt?.actor).toBe(1);
  expect(g.players[1].hand).toEqual([card]);
});
test("[msgs-16351-classic-sk-16346] 魔道 refuses unbound and other validated stage-three actors",()=>{
  const g=bench(["张飞","赵云"]),s=binding();
  g.turn.phase="prepare";
  g.prompt=null;
  emit(g,{type:"phase",actor:0,phase:"prepare"});
  const seq=g.sequence;
  expect(demonPath(g,s,seq)).toBe(false);
  const other={...s,versionKey:"msgs-16328-classic",revision:36403};
  expect(bindStage(g,other)).toBe(true);
  expect(bindStage(g,s)).toBe(false);
  expect(demonPath(g,s,seq)).toBe(false);
  expect(demonPath(g,other,seq)).toBe(false);
  expect(g.sequence).toBe(seq);
});

test("[msgs-16351-classic-sk-16355] 魔炎 standard fire propagates from a single linked target",()=>{
  const {g,s,saved}=loss(true);
  g.players[1].linked=g.players[2].linked=true;
  expect(ignite(g,s,0,saved,true)).toBe("judge");
  for(const seat of [1,2,0])settleFlame(g,s,s.pending!,seat,null);
  expect(chooseVictim(g,s,s.pending!,0,1)).toBe(true);
  drain(g);
  for(const target of [1,2]){
    const p=g.players[target];
    expect(p.hp).toBe(p.maxHp-2);
    expect(p.linked).toBe(false);
  }
  expect(g.players[0].hp).toBe(10);
});
