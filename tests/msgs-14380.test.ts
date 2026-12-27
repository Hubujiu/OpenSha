import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { take } from "./position.ts";
import { commit } from "../engine/use.ts";
import { emit } from "../engine/zones.ts";
import { checkTransfers,locations } from "../engine/ledger.ts";
import { perspective } from "../engine/view.ts";
import { attached } from "../engine/movement.ts";
import type { Game } from "../engine/model.ts";
import { beginBiwei,biwei,fellowship,finishRetreat,retreat,retreatLedger,youCuiJun } from "../engine/abilities/msgs-14380.ts";
import type { Retreat } from "../engine/abilities/msgs-14380.ts";

function setup(){
  const g=bench(["张飞","赵云","吕布"]);
  const s:Retreat={versionKey:youCuiJun.versionKey,owner:0};
  g.turn.number=0;
  g.transfers=[];
  return {g,s};
}
function ready(){
  const {g,s}=setup();
  expect(fellowship(g,s,g.sequence,[true,false,false],["♣"])).toBe(true);
  g.turn.number=1;
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(beginBiwei(g,s,g.sequence)).toBe(true);
  return {g,s};
}
function play(g:Game,card:number){
  g.prompt=null;
  commit(g,{actor:0,card,target:1});
  return g.sequence;
}

test("[msgs-14380-classic-sk-14385] 共砺 counts friend tags once, never inferred from teams",()=>{
  const {g,s}=setup(),seq=g.sequence,f=[true,true,false];
  expect(fellowship(g,{...s,versionKey:"msgs-14386-classic"},seq,f,["♠","♦"])).toBe(false);
  expect(fellowship(g,s,seq-1,f,["♠","♦"])).toBe(false);
  expect(fellowship(g,s,seq,f,["♠","♠"])).toBe(false);
  expect(fellowship(g,s,seq,f,["♥","♦"])).toBe(false);
  expect(fellowship(g,s,seq,f,["♠"])).toBe(false);
  expect(fellowship(g,s,seq,f,["♠","♦"])).toBe(true);
  expect(s.suits).toEqual(["♥","♠","♦"]);
  expect(fellowship(g,s,g.sequence,f,["♠","♣"])).toBe(false);
});
test("[msgs-14380-classic-sk-14382] 顺逸 conceals only the matching suit and replays the private ledger",()=>{
  const {g,s}=ready();
  const card=take(g,"火杀","♥",4),a=take(g,"桃","♥",5),b=take(g,"杀","♥",11),c=take(g,"杀","♣",7);
  g.players[0].hand=[a,card,c,b];
  const before:Game=JSON.parse(JSON.stringify(g));
  const seq=play(g,card);
  const copy:{g:Game;s:Retreat}=JSON.parse(JSON.stringify({g,s}));
  for(const state of [{g,s},copy]){
    const {g:t,s:x}=state;
    expect(retreat(t,x,seq-1,true)).toBe(undefined);
    expect(retreat(t,x,seq,true)).toBe("draw");
    expect(x.round?.sealed).toEqual([a,b]);
    expect(t.players[0].hand.length).toBe(2);
    expect(t.players[0].hand.includes(c)).toBe(true);
    const view=perspective(t,1);
    expect(view.players[0].fields).toBe(undefined);
    expect(view.events.some(e=>"card" in e && (e.card===a || e.card===b))).toBe(false);
    const mid=retreatLedger(t,x);
    expect(locations(mid)[a]).toBe(attached(0));
    checkTransfers(before,mid);
    expect(finishRetreat(t,x,2)).toBe(false);
    expect(finishRetreat(t,x,1)).toBe(true);
    expect(t.players[0].hand.slice(-2)).toEqual([a,b]);
    expect(finishRetreat(t,x,1)).toBe(false);
    checkTransfers(before,t);
  }
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(copy));
});
test("[msgs-14380-classic-sk-14382] 顺逸 declines, tied minima, wrong suit and strict activation threshold",()=>{
  for(const mode of ["tie","suit","decline","limit"]){
    const {g,s}=ready();
    const card=mode==="suit"?take(g,"杀","♠",7):take(g,"杀","♣",2);
    g.players[0].hand=[card,take(g,"杀","♣",10)];
    if(mode==="tie")g.players[0].hand.push(take(g,"闪","♥",2));
    if(mode==="limit")s.round={turn:1,count:2,sealed:[],answered:0};
    const seq=play(g,card),snapshot=JSON.stringify(g);
    if(mode==="decline")expect(retreat(g,s,seq,false)).toBe("declined");
    expect(retreat(g,s,seq,true)).toBe(undefined);
    expect(JSON.stringify(g)).toBe(snapshot);
  }
});
test("[msgs-14380-classic-sk-14382] 顺逸 added suit works outside owner's turn, death never returns cards",()=>{
  const {g,s}=ready();
  g.turn.seat=1;
  const card=take(g,"杀","♣",2),other=take(g,"杀","♣",10);
  g.players[0].hand=[card,other];
  expect(retreat(g,s,play(g,card),true)).toBe("draw");
  g.players[0].life="dead";
  expect(finishRetreat(g,s,1)).toBe(true);
  expect(g.discardPile.includes(other)).toBe(true);
  expect(g.players[0].hand.includes(other)).toBe(false);
  locations(g);
});
test("[msgs-14380-classic-sk-14384] 鄙位 pays even on reset, hits equality and larger cards and locks phase",()=>{
  const {g,s}=ready(),p=g.players[0],t=g.players[1];
  const high=take(g,"杀","♦",13),next=take(g,"杀","♠",7),low=take(g,"杀","♣",3);
  const equal=take(g,"杀","♣",7),more=take(g,"杀","♦",9),small=take(g,"闪","♥",2);
  p.hand=[high,next,low];
  t.hand=[equal,more,small];
  const before:Game=JSON.parse(JSON.stringify(g));
  const seq=g.sequence;
  for(const choice of [null,{target:0,card:high},{target:1,card:low}]){
    expect(biwei(g,s,seq,choice)).toBe(undefined);
  }
  expect(biwei(g,s,seq-1,{target:1,card:high})).toBe(undefined);
  expect(JSON.stringify(g)).toBe(JSON.stringify(before));
  expect(biwei(g,s,g.sequence,{target:1,card:high})).toBe("reset");
  expect(p.hand).toEqual([next,low]);
  expect(biwei(g,s,g.sequence,{target:1,card:next})).toBe("discard");
  expect(t.hand).toEqual([small]);
  expect(g.discardPile).toEqual([high,next,equal,more]);
  expect(biwei(g,s,g.sequence,{target:1,card:low})).toBe(undefined);
  expect(g.events.some(e=>"card" in e && e.card===small)).toBe(false);
  checkTransfers(before,g);
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(beginBiwei(g,s,g.sequence)).toBe(true);
  expect(biwei(g,s,g.sequence,{target:1,card:low})).toBe("reset");
});
test("[msgs-14380-classic-sk-14384] 鄙位 rejects tied maximum without exposing the target hand",()=>{
  const {g,s}=ready();
  const card=take(g,"杀","♠",8);
  g.players[0].hand=[card,take(g,"杀","♣",8)];
  const before=JSON.stringify(g);
  expect(biwei(g,s,g.sequence,{target:1,card})).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
});
