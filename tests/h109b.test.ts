import {expect,test} from "nsh/test";
import type {Game} from "../engine/model.ts";
import {damage} from "../engine/damage.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {setup,take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h109.ts";
import {actionsB,aidB,awakenB,bindB,bindingB,chooseB,choicesB,finishB,inheritB,limitB,markedB,
  openingB,punishB,rangeB,recommendB,restoreB,roarB,saveB,snowB,useSnowB} from "../engine/abilities/h109b.ts";

const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function start(id:number,hands:string[][]=[]){
  const g=setup(hands),key="msgs-"+id+"-classic",p=g.players[0];
  p.general=trialGeneral(key);
  p.hp=p.general.hp;
  p.maxHp=p.hp+(id===3799?1:0);
  g.players[1].general=trialGeneral("msgs-3799-classic");
  g.players[2].general=trialGeneral("msgs-2762-classic");
  g.turn.seat=0;g.turn.phase="play";g.stack=[];g.prompt={kind:"play",actor:0};
  expect(bindB(g,0,"msgs-0-classic","bad")).toBe(undefined);
  const b=bindB(g,0,key,"private-09")!;
  expect(bindingB(g)).toEqual(b);
  expect(bindB(g,0,key,"dup")).toBe(undefined);
  return {g,b};
}
type Binding=ReturnType<typeof start>["b"];
function check(g:Game,b:Binding,...ids:string[]){
  expect(g.events.flatMap(e=>"origin" in e?[e.origin]:[]))
    .toEqual(ids.map(skillId=>({versionKey:b.versionKey,skillId,sourceId:skillId==="sk-1275"?"derived":"printed",branchId:"base"})));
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
function drain(g:Game,b:Binding){
  while(g.stack.length && !g.prompt){
    finishB(g,b,g.sequence);
    const e=g.stack.pop()!;
    if(e.kind==="resume"){g.prompt={kind:"play",actor:g.turn.seat};return}
    if(e.kind==="start" || e.kind==="phase" || e.kind==="skip" || e.kind==="phaseBody" ||
      e.kind==="next" || e.kind==="extraTurn")throw Error(e.kind);
    resolveEffect(g,e);
  }
}
function wound(g:Game,source=0,target=1){
  g.prompt=null;
  damage(g,{kind:"damage",source,target,nature:"normal",damage:1,spread:false});
}
function play(g:Game){
  g.turn.phase="play";g.turn.seat=0;g.prompt={kind:"play",actor:0};
}
test("[msgs-3799-classic-sk-3800] 雪恨 first damage only, no normal use, forced slash, silent decline",()=>{
  const {g,b}=start(3799,[["桃","闪"]]);
  const [id,id2]=g.players[0].hand;
  expect(snowB(g,b,0,g.sequence,[id])).toBe(false);
  wound(g);
  const cancel=clone(g);
  expect(snowB(cancel,b,0,cancel.sequence,null)).toBe(true);
  expect(snowB(cancel,b,0,cancel.sequence,[id])).toBe(false);
  check(cancel,b);
  expect(snowB(g,b,0,g.sequence,[id,id2])).toBe(false);
  expect(snowB(g,b,0,g.sequence,[id])).toBe(true);
  expect(snowB(g,b,0,g.sequence,[id2])).toBe(false);
  drain(g,b);play(g);
  g.turn.attacks=1;
  expect(actionsB(g,b).some(a=>a.type==="play" && a.card===id && !a.as)).toBe(false);
  const reply=clone(g);
  reply.prompt={kind:"duel",actor:0,source:1};
  expect(useSnowB(reply,b,0,reply.sequence,id,null)).toBe(true);
  expect(reply.events.some(e=>e.type==="respond" && e.as==="杀" && e.card===id)).toBe(true);
  const copy=restore(g,b);
  for(const state of [g,copy]){
    expect(useSnowB(state,b,0,state.sequence,id,0)).toBe(false);
    expect(useSnowB(state,b,0,state.sequence,id,1)).toBe(true);
    drain(state,b);
    expect(state.players[1].hp).toBe(2);
    expect(state.players[0].hand.length).toBe(1);
    expect(state.turn.attacks).toBe(1);
    check(state,b,"sk-3800");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-3799-classic-sk-3801] 虎啸 cost, health floor, fire and range",()=>{
  const {g,b}=start(3799),p=g.players[0];
  const black=take(g,"杀","♠"),red=take(g,"闪","♥");
  p.hand.push(black,red);
  g.players[1].hp=2;
  const before=JSON.stringify(g);
  expect(roarB(g,b,0,g.sequence,null)).toBe(true);
  expect(roarB(g,b,0,g.sequence,{kind:"fire",target:1})).toBe(false);
  expect(roarB(g,b,0,g.sequence,{kind:"both",target:2,card:black})).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(roarB(g,b,0,g.sequence,{kind:"both",target:2,card:red})).toBe(true);
  drain(g,b);
  expect(g.discardPile.includes(red)).toBe(true);
  expect(g.events.some(e=>e.type==="damage" && e.nature==="fire" && e.actor===2)).toBe(true);
  expect(actionsB(g,b).some(a=>a.type==="play" && a.card===black && a.target===2)).toBe(true);
  expect(roarB(g,b,0,g.sequence,{kind:"range"})).toBe(false);
  check(g,b,"sk-3801");
  g.turn.number++;
  expect(rangeB(g,b)).toBe(false);
});
test("[msgs-3799-classic-sk-3802] 武继 two real draws retain modification, one expires",()=>{
  const {g,b}=start(3799,[["闪","酒","桃"]]);
  const p=g.players[0],[x,y,z]=p.hand;
  p.hp=2;
  expect(inheritB(g,b,0,g.sequence,false)).toBe(true);
  expect(inheritB(g,b,0,g.sequence,true)).toBe(true);
  drain(g,b);
  expect(inheritB(g,b,0,g.sequence,true)).toBe(false);
  wound(g);
  expect(snowB(g,b,0,g.sequence,[x,y])).toBe(true);
  drain(g,b);play(g);
  g.players[1].shield=1;
  expect(useSnowB(g,b,0,g.sequence,x,1)).toBe(true);
  drain(g,b);
  expect(p.hand.length).toBe(3);
  const once=restore(g,b);
  once.turn.number++;
  expect(useSnowB(once,b,0,once.sequence,y,1)).toBe(true);
  drain(once,b);
  expect(once.players[0].hand.length).toBe(2);
  expect(useSnowB(g,b,0,g.sequence,y,1)).toBe(true);
  drain(g,b);
  expect(p.hand.length).toBe(3);
  g.turn.number++;
  wound(g,0,2);
  expect(snowB(g,b,0,g.sequence,[z])).toBe(true);
  drain(g,b);play(g);
  expect(useSnowB(g,b,0,g.sequence,z,1)).toBe(true);
  drain(g,b);
  expect(p.hand.length).toBe(3);
  check(g,b,"sk-3802","sk-3800","sk-3800");
});
test("[msgs-1270-classic-sk-1273] 诛害 other actor dealt damage, private slash or decline",()=>{
  const {g,b}=start(1270,[["杀","闪"]]);
  const [card,other]=g.players[0].hand;
  g.turn.seat=1;g.turn.phase="end";g.prompt=null;
  emit(g,{type:"phase",phase:"end",actor:1});
  expect(punishB(g,b,0,g.sequence,card)).toBe(false);
  wound(g,1,2);drain(g,b);
  emit(g,{type:"phase",phase:"end",actor:1});
  const decline=clone(g);
  expect(punishB(decline,b,0,decline.sequence,null)).toBe(true);
  expect(punishB(decline,b,0,decline.sequence,card)).toBe(false);
  check(decline,b);
  expect(punishB(g,b,0,g.sequence,other)).toBe(false);
  expect(punishB(g,b,0,g.sequence,card)).toBe(true);
  drain(g,b);
  expect(g.players[1].hp).toBe(3);
  check(g,b,"sk-1273");
});
test("[msgs-1270-classic-sk-1274] 潜心 wounded source only, native max HP loss once",()=>{
  const {g,b}=start(1270);
  wound(g);
  expect(awakenB(g,b,g.sequence)).toBe(false);
  drain(g,b);wound(g,1,0);
  expect(awakenB(g,b,g.sequence)).toBe(false);
  drain(g,b);wound(g);
  expect(awakenB(g,b,g.sequence-1)).toBe(false);
  expect(awakenB(g,b,g.sequence)).toBe(true);
  expect(awakenB(g,b,g.sequence)).toBe(false);
  expect(g.players[0].maxHp).toBe(3);
  expect(g.changes[0].at(-1)).toEqual({kind:3,amount:1});
  check(g,b,"sk-1274");
});
test("[msgs-1270-classic-sk-1275] 荐言 derived only, public misses and private recipient",()=>{
  const {g,b}=start(1270);
  expect(recommendB(g,b,0,g.sequence,"red")).toBe(false);
  g.players[0].hp=3;
  wound(g);awakenB(g,b,g.sequence);drain(g,b);play(g);
  const x=take(g,"杀","♠"),y=take(g,"闪","♥");
  g.drawPile.push(y,x);
  expect(recommendB(g,b,0,g.sequence,null)).toBe(true);
  expect(recommendB(g,b,0,g.sequence,"red")).toBe(true);
  expect(choicesB(g,b,1)).toBe(undefined);
  expect(choicesB(g,b,0)).toEqual([0,2]);
  expect(chooseB(g,b,0,g.sequence,1)).toBe(false);
  const copy=restore(g,b);
  for(const state of [g,copy]){
    expect(chooseB(state,b,0,state.sequence,2)).toBe(true);
    drain(state,b);
    expect(state.players[2].hand.includes(y)).toBe(true);
    expect(state.discardPile.includes(x)).toBe(true);
    expect(recommendB(state,b,0,state.sequence,"black")).toBe(false);
    check(state,b,"sk-1274","sk-1275");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-2762-classic-sk-2772] 资援 physical rank sum exactly thirteen, heal, cancel and replay",()=>{
  const {g,b}=start(2762);
  const p=g.players[0],t=g.players[1];
  t.hp=2;
  const one=g.drawPile.find(id=>g.scenario.cards[id].rank===1)!;
  const twelve=g.drawPile.find(id=>g.scenario.cards[id].rank===12)!;
  for(const id of [one,twelve]){
    g.drawPile.splice(g.drawPile.indexOf(id),1);
    p.hand.push(id);
  }
  const choice={cards:[one,twelve],target:1};
  const copy=restore(g,b);
  expect(aidB(g,b,0,g.sequence,null)).toBe(true);
  expect(aidB(g,b,0,g.sequence,{...choice,cards:[one]})).toBe(false);
  expect(aidB(g,b,0,g.sequence,{...choice,cards:Array(13).fill(one)})).toBe(false);
  expect(aidB(g,b,0,g.sequence,{...choice,target:0})).toBe(false);
  expect(aidB(g,b,1,g.sequence,choice)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  for(const state of [g,copy]){
    expect(aidB(state,b,0,state.sequence,choice)).toBe(true);
    drain(state,b);
    expect(state.players[1].hp).toBe(3);
    expect(state.players[1].hand).toEqual([one,twelve]);
    expect(aidB(state,b,0,state.sequence,null)).toBe(false);
    check(state,b,"sk-2772");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-2762-classic-sk-2773] 巨贾 opening once, dynamic cap, exact seat and mode",()=>{
  const {g,b}=start(2762);
  g.turn.number=0;g.prompt=null;
  const wrong=clone(g);
  wrong.players[0].general=trialGeneral("msgs-1270-classic");
  expect(openingB(wrong,b,wrong.sequence)).toBe(false);
  const ranked=clone(g);
  ranked.scenario={...ranked.scenario,contest:"siege"};
  expect(openingB(ranked,b,ranked.sequence)).toBe(false);
  const late=clone(g);
  late.turn.number=2;
  expect(openingB(late,b,late.sequence)).toBe(false);
  expect(openingB(g,b,g.sequence)).toBe(true);
  expect(openingB(g,b,g.sequence)).toBe(false);
  expect(g.players[0].hand.length).toBe(3);
  expect(limitB(g,b,2)).toBe(5);
  g.players[0].maxHp=4;
  expect(limitB(g,b,2)).toBe(6);
  check(g,b,"sk-2773");
});
test("[msgs-3799-classic-sk-3800] 雪恨 receiving damage and releasing unused marks only after a hit",()=>{
  const {g,b}=start(3799,[["桃","闪"]]);
  const [one,two]=g.players[0].hand;
  wound(g,1,0);
  expect(snowB(g,b,0,g.sequence,[one,two])).toBe(true);
  drain(g,b);play(g);
  expect(markedB(g,b,two)).toBe(true);
  expect(useSnowB(g,b,0,g.sequence,one,1)).toBe(true);
  drain(g,b);
  expect(markedB(g,b,two)).toBe(false);
});
