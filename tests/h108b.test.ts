import {trialGeneral} from "../engine/abilities/h108.ts";
import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {setup,take,dead} from "./position.ts";
import type {Game} from "../engine/model.ts";
import {isBlack} from "../engine/cards.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit} from "../engine/zones.ts";
import {commit} from "../engine/use.ts";
import {perspective} from "../engine/view.ts";
import {answerB,bHeroes,bindB,breakB,captureB,choicesB,exemptB,fateB,omenB,pactB,
  replayB,restoreB,revealB,saveB,slashLimitB,starB} from "../engine/abilities/h108b.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function start(i:number,hands:string[][]=[],training=false){
  const g=training?bench(["张飞","赵云","吕布","马超"],hands):setup(hands);
  g.players[0].hp=g.players[0].maxHp=bHeroes[i].hp;
  g.prompt=null;g.stack=[];g.turn.seat=0;
  expect(bindB(g,0,bHeroes[i].versionKey,"wrong-profile")).toBe(undefined);
  g.players[0].general=trialGeneral(bHeroes[i].versionKey);
  const b=bindB(g,0,bHeroes[i].versionKey,"private-08")!;
  expect(bindB(g,0,b.versionKey,"other")).toBe(undefined);
  return {g,b};
}
type Binding=ReturnType<typeof start>["b"];
function phase(g:Game,name:"play"|"discard"|"prepare"|"end"|"draw"){
  g.turn.phase=name;
  emit(g,{type:"phase",phase:name,actor:g.turn.seat});
}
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
test("[msgs-2797-classic-sk-2833] 急盟 blind take then mandatory HP return",()=>{
  const {g,b}=start(0,[["桃","闪","酒"],["杀","决斗"]]);
  phase(g,"play");
  const before=clone(g),choice={target:1,card:null};
  expect(pactB(g,b,0,g.sequence,{target:1,card:g.players[1].hand[0]})).toBe(false);
  expect(pactB(g,b,1,g.sequence,choice)).toBe(false);
  expect(pactB(g,b,0,g.sequence-1,choice)).toBe(false);
  expect(pactB(before,b,0,before.sequence,null)).toBe(true);
  expect(pactB(before,b,0,before.sequence,choice)).toBe(false);
  check(before,b);
  const copy=clone(g);
  for(const state of [g,copy]){
    expect(pactB(state,b,0,state.sequence,choice)).toBe(true);
    expect(choicesB(state,b,1)).toBe(undefined);
    expect(choicesB(state,b,0)?.count).toBe(3);
    const e=state.events[state.events.length-1];
    expect(e.type==="take" && e.card===null).toBe(true);
    expect(answerB(state,b,0,state.sequence,null)).toBe(false);
    expect(answerB(state,b,0,state.sequence,state.players[0].hand.slice(0,2))).toBe(false);
    const saved=restore(state,b);
    for(const x of [state,saved]){
      expect(answerB(x,b,0,x.sequence,x.players[0].hand.slice(0,3))).toBe(true);
      expect(x.players[1].hand.length).toBe(4);
      check(x,b,"sk-2833");
    }
    expect(JSON.stringify(saved)).toBe(JSON.stringify(state));
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-2797-classic-sk-2834] 率言 all cards public, giver decides privately",()=>{
  const {g,b}=start(0,[["桃"],["杀"]]);
  phase(g,"discard");
  expect(revealB(g,b,0,g.sequence,1)).toBe(false);
  g.players[0].hand.push(take(g,"闪"));
  const cancel=clone(g);
  expect(revealB(cancel,b,0,cancel.sequence,null)).toBe(true);
  check(cancel,b);
  expect(revealB(g,b,0,g.sequence,1)).toBe(true);
  expect(g.events.filter(e=>e.type==="reveal").length).toBe(2);
  const state=restore(g,b),id=g.players[1].hand[0];
  expect(choicesB(state,b,0)).toBe(undefined);
  expect(answerB(state,b,0,state.sequence,[id])).toBe(false);
  expect(answerB(state,b,1,state.sequence,[id])).toBe(true);
  expect(state.players[0].hand.includes(id)).toBe(true);
  check(state,b,"sk-2834");
});
function step(g:Game){
  const e=g.stack.pop()!;
  if(e.kind==="start" || e.kind==="phase" || e.kind==="skip" || e.kind==="phaseBody" || e.kind==="phaseHooks" ||
    e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")throw Error(e.kind);
  resolveEffect(g,e);
}
function run(g:Game,b:Binding){
  let count=0;
  while(!g.prompt && g.stack.length){
    if(captureB(g,b,g.sequence))count++;
    else step(g);
  }
  return count;
}
function trap(g:Game,b:Binding,actor:number){
  const card=g.players[actor].hand[0];
  commit(g,{actor,card,target:0},false);
  expect(run(g,b)).toBe(1);
  expect(g.players[0].fields?.includes(card)).toBe(true);
  return card;
}
test("[msgs-3486-classic-sk-3488] 绝勇 capture once, replay in order and discard absent user",()=>{
  const {g,b}=start(1,[[],["杀"],["杀"]],true);
  const x=trap(g,b,1),y=trap(g,b,2);
  dead(g,2);
  phase(g,"end");
  const copy=restore(g,b);
  for(const state of [g,copy]){
    expect(replayB(state,b,state.sequence)).toBe(true);
    expect(replayB(state,b,state.sequence)).toBe(false);
    expect(run(state,b)).toBe(0);
    expect(state.players[0].hp).toBe(3);
    expect(state.discardPile.includes(x)).toBe(true);
    expect(replayB(state,b,state.sequence)).toBe(true);
    expect(state.discardPile.includes(y)).toBe(true);
    expect(replayB(state,b,state.sequence)).toBe(false);
    check(state,b,"sk-3488","sk-3488","sk-3488");
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-3486-classic-sk-3488] 绝勇 excludes transformed, virtual, multi-target and full capacity",()=>{
  const {g,b}=start(1,[[],["杀"],["杀"]],true);
  g.players[0].hp=1;
  const card=g.players[1].hand[0];
  for(const input of [{as:"火杀"},{materials:[card]},{extra:[2]}]){
    const copy=clone(g);
    commit(copy,{actor:1,card,target:0,...input},false);
    expect(run(copy,b)).toBe(0);
    check(copy,b);
  }
  trap(g,b,1);
  commit(g,{actor:2,card:g.players[2].hand[0],target:0},false);
  expect(run(g,b)).toBe(0);
});
test("[msgs-3486-classic-sk-3487] 破降 once only, clear attachments, exemptions expire",()=>{
  const {g,b}=start(1,[["桃","闪"],["杀"]],true);
  const x=trap(g,b,1);
  phase(g,"play");
  const choice={target:1,card:g.players[0].hand[0]};
  const before=JSON.stringify(g);
  expect(breakB(g,b,0,g.sequence,null)).toBe(true);
  expect(breakB(g,b,0,g.sequence,{...choice,target:0})).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(breakB(g,b,0,g.sequence,choice)).toBe(true);
  expect(breakB(g,b,0,g.sequence,{target:2,card:g.players[0].hand[0]})).toBe(false);
  expect(g.discardPile.includes(x)).toBe(true);
  expect(g.players[0].hp).toBe(3);
  expect(g.players[0].hand.length).toBe(4);
  expect(exemptB(restore(g,b),b)).toEqual(g.players[0].hand.slice(1));
  expect(g.turn.skipped.includes("discard")).toBe(false);
  check(g,b,"sk-3488","sk-3487");
  g.turn.number++;
  expect(exemptB(g,b)).toEqual([]);
});
test("[msgs-3562-classic-sk-3563] 知命 mandatory draws, optional private top at both boundaries",()=>{
  const {g,b}=start(2,[["桃"]]);
  phase(g,"prepare");
  expect(fateB(g,b,g.sequence-1)).toBe(false);
  expect(fateB(g,b,g.sequence)).toBe(true);
  expect(g.players[0].hand.length).toBe(2);
  expect(choicesB(g,b,2)).toBe(undefined);
  const copy=restore(g,b),top=g.players[0].hand[0];
  expect(answerB(copy,b,1,copy.sequence,[top])).toBe(false);
  expect(answerB(copy,b,0,copy.sequence,[top])).toBe(true);
  expect(copy.drawPile[copy.drawPile.length-1]).toBe(top);
  expect(copy.events.some(e=>e.type==="reveal")).toBe(false);
  phase(copy,"end");
  expect(starB(copy,b,0,copy.sequence,true)).toBe(false);
  expect(fateB(copy,b,copy.sequence)).toBe(true);
  expect(copy.players[0].hand.includes(top)).toBe(true);
  expect(answerB(copy,b,0,copy.sequence,null)).toBe(true);
  expect(starB(copy,b,0,copy.sequence,false)).toBe(true);
  expect(starB(copy,b,0,copy.sequence,true)).toBe(false);
  check(copy,b,"sk-3563","sk-3563");
});
function omen(red:number){
  const {g,b}=start(2,[[],["杀"]]);
  g.turn.skipped.push("discard");
  phase(g,"end");
  expect(fateB(g,b,g.sequence)).toBe(false);
  const cards:number[]=[];
  for(let i=0;i<3;i++){
    const ix=g.drawPile.findIndex(id=>isBlack(g.scenario.cards[id])===(i>=red));
    cards.push(...g.drawPile.splice(ix,1));
  }
  g.drawPile.push(...cards.slice().reverse());
  expect(starB(g,b,0,g.sequence,true)).toBe(true);
  expect(g.events.flatMap(e=>e.type==="reveal"?[e.card]:[])).toEqual(cards);
  expect(g.discardPile.slice(-3)).toEqual(cards);
  expect(choicesB(g,b,0)?.red).toBe(red);
  expect(choicesB(g,b,1)).toBe(undefined);
  const cancel=restore(g,b);
  expect(answerB(cancel,b,0,cancel.sequence,null)).toBe(true);
  expect(answerB(g,b,0,g.sequence,[0])).toBe(false);
  expect(answerB(g,b,0,g.sequence,[1])).toBe(true);
  check(g,b,"sk-3564");
  for(const state of [g,cancel]){
    state.turn.number++;state.turn.seat=1;state.turn.skipped=[];
    phase(state,"prepare");
    expect(omenB(state,b,state.sequence)).toBe(state===g);
    expect(omenB(state,b,state.sequence)).toBe(false);
  }
  return {g,b};
}
test("[msgs-3562-classic-sk-3564] 星卜 0/1 red compulsory private discard",()=>{
  for(const red of [0,1]){
    const {g,b}=omen(red),id=g.players[1].hand[0];
    expect(choicesB(g,b,0)).toBe(undefined);
    expect(answerB(g,b,1,g.sequence,null)).toBe(false);
    expect(answerB(g,b,1,g.sequence,[id])).toBe(true);
    expect(g.players[1].hand.length).toBe(0);
    expect(g.discardPile.includes(id)).toBe(true);
  }
});
test("[msgs-3562-classic-sk-3564] 星卜 2/3 red limits, draw and expiry",()=>{
  for(const red of [2,3]){
    const {g,b}=omen(red),copy=restore(g,b);
    for(const state of [g,copy]){
      expect(state.turn.skipped.includes("discard")).toBe(red===2);
      phase(state,"draw");
      expect(omenB(state,b,state.sequence)).toBe(red===3);
      expect(omenB(state,b,state.sequence)).toBe(false);
      expect(state.players[1].hand.length).toBe(red===3?3:1);
      phase(state,"play");
      expect(slashLimitB(state,b,1)).toBe(red===3?2:0);
      state.turn.number++;
      expect(slashLimitB(state,b,1)).toBe(1);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  }
});
test("[msgs-3486-classic-sk-3487] identity play prompt resumes below loss and disabled contest",()=>{
  const {g,b}=start(1,[["桃"]]);
  phase(g,"play");
  g.prompt={kind:"play",actor:0};
  const choice={target:1,card:g.players[0].hand[0]};
  const ranked=clone(g);
  ranked.scenario={...ranked.scenario,contest:"siege"};
  expect(breakB(ranked,b,0,ranked.sequence,choice)).toBe(false);
  expect(breakB(g,{...b,versionKey:bHeroes[0].versionKey},0,g.sequence,choice)).toBe(false);
  expect(breakB(g,b,0,g.sequence,null)).toBe(true);
  expect(g.prompt?.kind).toBe("play");
  expect(breakB(g,b,0,g.sequence,choice)).toBe(true);
  expect(g.prompt).toBe(null);
  expect(g.stack[0].kind).toBe("resume");
  expect(exemptB(g,b)).toEqual(g.players[0].hand);
  check(g,b,"sk-3487");
});
