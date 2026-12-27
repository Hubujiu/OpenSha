import {expect,test} from "nsh/test";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";
import {distance} from "../engine/rules.ts";
import {emit,detach} from "../engine/zones.ts";
import {processCard} from "../engine/movement.ts";
import {perspective} from "../engine/view.ts";
import {commit} from "../engine/use.ts";
import {setup,take,hero} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h110.ts";
import {allowsB,ambushB,bindB,bindingB,chantB,choicesB,compareB,debateB,distanceB,reclaimB,
  restoreB,saveB,targetsB} from "../engine/abilities/h110b.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function start(id:number,hands:string[][]=[]){
  const g=setup(hands),key="msgs-"+id+"-classic",p=g.players[0];
  p.general=trialGeneral(key);p.hp=p.maxHp=p.general.hp;
  g.turn.seat=0;g.turn.phase="play";g.stack=[];g.prompt=null;g.modes=[];
  expect(bindB(g,0,"msgs-1505-classic","bad")).toBe(undefined);
  const b=bindB(g,0,key,"private-10")!;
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
function drain(g:Game,b:Binding){
  while(g.stack.length && !g.prompt){
    ambushB(g,b,g.sequence,true);
    step(g);
  }
}

test("[msgs-1541-classic-sk-1539] 马术 outgoing only, floor one, pure and exact",()=>{
  const {g,b}=start(1541),before=JSON.stringify(g);
  expect(distance(g,0,2)).toBe(2);
  expect(distanceB(g,0,2,2)).toBe(1);
  expect(distanceB(g,0,1,1)).toBe(1);
  expect(distanceB(g,0,0,0)).toBe(0);
  expect(distanceB(g,2,0,2)).toBe(2);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].withheld="马术";
  expect(distanceB(g,0,2,2)).toBe(2);
  g.players[0].general=trialGeneral("msgs-1493-classic");
  expect(bindingB(g)).toBe(undefined);
  check(g,b);
});
function attack(heart:boolean){
  const {g,b}=start(1541,[["杀"]]);
  const card=g.players[0].hand[0];
  g.drawPile.push(heart?take(g,"闪","♥"):take(g,"杀","♠"));
  commit(g,{actor:0,card,target:2},false);
  while(g.stack.length && !g.prompt && g.stack.at(-1)?.kind!=="applyDamage")step(g);
  expect(g.stack.at(-1)?.kind).toBe("applyDamage");
  return {g,b};
}
test("[msgs-1541-classic-sk-1540] 潜袭 physical slash, replace damage only on non-heart, private restore",()=>{
  for(const heart of [true,false]){
    const {g,b}=attack(heart);
    expect(ambushB(g,b,g.sequence-1,true)).toBe(false);
    const decline=clone(g);
    expect(ambushB(decline,b,decline.sequence,false)).toBe(true);
    drain(decline,b);
    expect(decline.players[2].maxHp).toBe(4);
    check(decline,b);
    g.players[0].withheld="马术";
    expect(ambushB(g,b,g.sequence,true)).toBe(false);
    delete g.players[0].withheld;
    expect(ambushB(g,b,g.sequence,true)).toBe(true);
    const copy=restore(g,b);
    for(const state of [g,copy]){
      drain(state,b);
      expect(state.players[2].maxHp).toBe(heart?4:3);
      expect(state.events.some(e=>e.type==="damage" && e.actor===2)).toBe(heart);
      expect(state.events.some(e=>e.type==="judge" && e.name==="潜袭")).toBe(true);
      check(state,b,"sk-1540");
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  }
});
test("[msgs-1541-classic-sk-1540] 潜袭 respects native retrial before replacement",()=>{
  const {g,b}=attack(false);
  hero(g,3,"司马懿");
  g.players[3].hand.push(take(g,"闪","♥"));
  drain(g,b);
  const q=g.prompt;
  if(q?.kind!=="pick")throw Error("expected 鬼才");
  const copy=restore(g,b);
  for(const state of [g,copy]){
    state.prompt=null;
    state.stack.push(...clone(q.options[0].steps).reverse());
    drain(state,b);
    expect(state.players[2].maxHp).toBe(4);
    expect(state.players[2].hp).toBe(3);
    check(state,b,"sk-1540");
  }
});
test("[msgs-3307-classic-sk-3308] 龙吟 paid on other player's slash, red bonus and no double debit",()=>{
  for(const red of [true,false])for(const counted of [true,false]){
    const {g,b}=start(3307,[["桃"]]);
    g.turn.seat=1;
    const id=take(g,"杀",red?"♦":"♠"),cost=g.players[0].hand[0];
    g.players[1].hand.push(id);
    commit(g,{actor:1,card:id,target:2},false,1,counted);
    expect(g.turn.attacks).toBe(counted?1:0);
    const cancel=restore(g,b);
    expect(chantB(cancel,b,0,cancel.sequence,null)).toBe(true);
    expect(chantB(cancel,b,0,cancel.sequence,cost)).toBe(false);
    expect(cancel.turn.attacks).toBe(counted?1:0);
    check(cancel,b);
    expect(chantB(g,b,0,g.sequence,id)).toBe(false);
    expect(chantB(g,b,1,g.sequence,cost)).toBe(false);
    expect(chantB(g,b,0,g.sequence,cost)).toBe(true);
    expect(g.turn.attacks).toBe(0);
    expect(g.modes).toEqual([3]);
    expect(g.players[0].hand.length).toBe(red?1:0);
    expect(g.discardPile.includes(cost)).toBe(true);
    step(g);
    expect(chantB(g,b,0,g.sequence,null)).toBe(false);
    drain(g,b);
    expect(g.players[2].hp).toBe(3);
    check(g,b,"sk-3308");
  }
});
test("[msgs-3307-classic-sk-3308] 龙吟 self slash at use timing, excludes off-phase",()=>{
  const {g,b}=start(3307,[["杀","桃"]]);
  const [card,cost]=g.players[0].hand;
  commit(g,{actor:0,card,target:1},false,0,true);
  step(g);
  g.turn.phase="end";
  expect(chantB(g,b,0,g.sequence,cost)).toBe(false);
  g.turn.phase="play";
  expect(chantB(g,b,0,g.sequence,cost)).toBe(true);
  expect(g.turn.attacks).toBe(0);
});
function debate(left:number,right:number){
  const {g,b}=start(1493);
  function deal(seat:number,rank:number){
    const ix=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===rank);
    const card=g.drawPile.splice(ix,1)[0];
    g.players[seat].hand.push(card);
    return card;
  }
  const pair={own:deal(0,left),other:deal(1,right),target:1};
  emit(g,{type:"phase",actor:0,phase:"play"});
  return {g,b,pair};
}
test("[msgs-1493-classic-sk-1494] 巧说 sealed cards, win modifies next basic or ordinary trick only",()=>{
  const {g,b,pair}=debate(12,2);
  const before=JSON.stringify(g);
  expect(debateB(g,b,0,g.sequence,{...pair,other:pair.own})).toBe(false);
  expect(debateB(g,b,0,g.sequence-1,pair)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const cancel=clone(g);
  expect(debateB(cancel,b,0,cancel.sequence,null)).toBe(true);
  expect(debateB(cancel,b,0,cancel.sequence,pair)).toBe(false);
  check(cancel,b);
  expect(debateB(g,b,0,g.sequence,pair)).toBe(true);
  expect(reclaimB(g,b,0,g.sequence,false)).toBe(true);
  const u={actor:0,target:1,card:take(g,"杀")},delay=take(g,"闪电");
  expect(targetsB(g,b,g.sequence,{...u,card:delay},[1],[],null)).toEqual([1]);
  const copy=restore(g,b);
  expect(targetsB(g,b,g.sequence,u,[1],[2],{op:"add",seat:3})).toBe(undefined);
  expect(targetsB(g,b,g.sequence,u,[1],[2],{op:"add",seat:2})).toEqual([1,2]);
  expect(targetsB(g,b,g.sequence,u,[1],[2],{op:"add",seat:2})).toBe(undefined);
  expect(targetsB(copy,b,copy.sequence,u,[1],[],{op:"remove",seat:1})).toEqual([]);
  check(g,b,"sk-1494");
});
test("[msgs-1493-classic-sk-1495] 纵适 win takes lower, tie/loss own, never the deck top",()=>{
  for(const rank of [1,5,13]){
    const {g,b,pair}=debate(rank,5),top=g.drawPile.at(-1);
    expect(debateB(g,b,0,g.sequence,pair)).toBe(true);
    const card=rank>5?pair.other:pair.own;
    expect(choicesB(g,b,0)?.card).toBe(card);
    expect(choicesB(g,b,1)).toBe(undefined);
    expect(reclaimB(g,b,1,g.sequence,true)).toBe(false);
    const copy=restore(g,b);
    for(const state of [g,copy]){
      expect(reclaimB(state,b,0,state.sequence,true)).toBe(true);
      expect(state.players[0].hand).toEqual([card]);
      expect(state.drawPile.at(-1)).toBe(top);
      expect(state.resolving).toEqual([]);
      expect(allowsB(state,0,card,"决斗")).toBe(rank>5);
      expect(allowsB(state,0,card,"闪电")).toBe(rank>5);
      expect(allowsB(state,0,card,"杀")).toBe(true);
      state.turn.number++;
      expect(allowsB(state,0,card,"决斗")).toBe(true);
      check(state,b,"sk-1494","sk-1495");
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  }
});
test("[msgs-1493-classic-sk-1495] 纵适 external comparison as defender requires both revealed costs",()=>{
  const {g,b,pair}=debate(7,9);
  expect(compareB(g,b,g.sequence,pair)).toBe(false);
  for(const [actor,card] of [[1,pair.other],[0,pair.own]]){
    processCard(g,card,detach(g,g.players[actor],card));
    emit(g,{type:"reveal",actor,card});
  }
  expect(compareB(g,b,g.sequence,pair)).toBe(true);
  expect(reclaimB(g,b,0,g.sequence,true)).toBe(true);
  expect(g.players[0].hand).toEqual([pair.own]);
  check(g,b,"sk-1495");
});
test("[msgs-1541-classic-sk-1540] 潜袭 rejects a slash flag without an active use",()=>{
  const {g,b}=start(1541,[["杀"]]);
  g.stack.push({kind:"applyDamage",hit:{kind:"damage",damage:1,source:0,target:1,spread:true,
    nature:"normal",slash:true,card:g.players[0].hand[0]}});
  const before=JSON.stringify(g);
  expect(ambushB(g,b,g.sequence,true)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
});
