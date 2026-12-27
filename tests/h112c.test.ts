import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h112.ts";
import {bindC,saveC,restoreC,fumian,fumianDraw,fumianRed,daiyan} from "../engine/abilities/h112c.ts";
import {draw,emit} from "../engine/zones.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import type {Game} from "../engine/model.ts";
function trial(){
  const g=setup([[],[],[],[],[]]),key="msgs-3412-classic";
  expect(bindC(g,0,key,"stale")).toBe(false);
  g.players[0].general=trialGeneral(key);
  expect(bindC(g,0,key,"private-112")).toBe(true);
  expect(bindC(g,0,key,"duplicate")).toBe(false);
  expect(JSON.stringify(perspective(g,1)).includes("private-112")).toBe(false);
  return g;
}
function next(g:Game){
  g.turn.number+=5;g.turn.seat=0;g.prompt=null;
  emit(g,{type:"turn",actor:0});
  phase(g,"prepare");
}
function phase(g:Game,name:"prepare"|"draw"|"end"){
  g.turn.phase=name;emit(g,{type:"phase",actor:0,phase:name});
}
function replay(g:Game):Game{
  const x=JSON.parse(JSON.stringify(g)),raw=saveC(g)!;
  expect(restoreC(x,raw)?.owner).toBe(0);
  expect(restoreC(x,raw.replace("private-112","other"))).toBe(undefined);
  x.revision++;
  expect(restoreC(x,raw)).toBe(undefined);
  x.revision--;
  return x;
}
test("[msgs-3412-classic-sk-3413] 福绵 draw bonus once, changed choice resets, no stale or skipped phase",()=>{
  const g=trial();
  expect(fumian(g,0,"draw")).toBe(0);
  next(g);
  expect(fumian(g,1,"draw")).toBe(0);
  expect(fumian(g,0,"red",g.sequence-1)).toBe(0);
  expect(fumian(g,0,"red")).toBe(1);
  expect(fumian(g,0,"draw")).toBe(0);
  next(g);
  expect(fumian(g,0,"draw")).toBe(2);
  expect(fumianDraw(g,0)).toBe(0);
  phase(g,"draw");
  const copy=replay(g);
  for(const x of [g,copy]){
    draw(x,x.players[0],2+fumianDraw(x,0));
    expect(x.players[0].hand.length).toBe(4);
    expect(fumianDraw(x,0)).toBe(0);
    next(x);
    expect(fumian(x,0,"red")).toBe(1);
    next(x);next(x);
    expect(fumian(x,0,"draw")).toBe(1);
    x.turn.skipped.push("draw");phase(x,"draw");
    expect(fumianDraw(x,0)).toBe(0);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-3412-classic-sk-3413] 福绵 red card pays once, exact legal extra targets and private decline",()=>{
  const g=trial();next(g);
  const before=JSON.stringify(perspective(g,2));
  expect(fumian(g,0,null)).toBe(0);
  expect(fumian(g,0,"draw")).toBe(0);
  expect(JSON.stringify(perspective(g,2))).toBe(before);
  next(g);fumian(g,0,"red");
  const id=take(g,"杀","♥"),black=take(g,"杀","♠");
  g.players[0].hand.push(id,black);
  g.turn.phase="play";g.prompt={kind:"play",actor:0};
  const action=(card:number)=>legalActions(g).find(x=>x.type==="play" && x.card===card && x.target===1)!;
  const a=action(id),raw=saveC(g)!,copy=replay(g);
  expect(fumianRed(g,0,raw,action(black),[4])).toBe(false);
  for(const ids of [[],[1],[2],[4,4],[4,3]])expect(fumianRed(g,0,raw,a,ids)).toBe(false);
  for(const x of [g,copy]){
    expect(fumianRed(x,0,raw,a,[4])).toBe(true);
    expect(x.resolving).toEqual([id]);
    expect(x.stack.filter(e=>e.kind==="target").length).toBe(2);
    expect(fumianRed(x,0,raw,a,[4])).toBe(false);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-3412-classic-sk-3414] 怠宴 hidden search restores exact order, repeated recipient loses HP",()=>{
  const g=trial();next(g);phase(g,"end");
  const id=take(g,"桃","♥"),skip=take(g,"杀","♠");
  g.drawPile.push(id,skip);
  const expected=g.drawPile.filter(x=>x!==id),copy=replay(g);
  expect(daiyan(g,0,0)).toBe(false);
  expect(daiyan(g,0,1,g.sequence-1)).toBe(false);
  for(const x of [g,copy]){
    const seq=x.sequence;
    expect(daiyan(x,0,1)).toBe(true);
    expect(x.events.some(e=>e.seq>seq && "card" in e)).toBe(false);
    expect(x.drawPile).toEqual(expected);
    expect(x.resolving).toEqual([]);
    expect(x.players[1].hand).toEqual([id]);
    expect(x.players[1].hp).toBe(4);
    expect(daiyan(x,0,1)).toBe(false);
    next(x);phase(x,"end");
    expect(daiyan(x,0,1)).toBe(true);
    expect(x.players[1].hp).toBe(3);
    expect(x.events.at(-1)?.type).toBe("loseHp");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-3412-classic-sk-3414] 怠宴 cancellation breaks repetition and version mismatch fails closed",()=>{
  const g=trial();next(g);
  expect(daiyan(g,0,1)).toBe(false);
  phase(g,"end");daiyan(g,0,1);
  next(g);phase(g,"end");
  const view=JSON.stringify(perspective(g,2));
  expect(daiyan(g,0,null)).toBe(false);
  expect(daiyan(g,0,1)).toBe(false);
  expect(JSON.stringify(perspective(g,2))).toBe(view);
  next(g);phase(g,"end");daiyan(g,0,1);
  expect(g.players[1].hp).toBe(4);
  next(g);phase(g,"end");
  const stale={...trialGeneral("msgs-3412-classic"),revision:41576};
  g.players[0].general=stale;
  expect(daiyan(g,0,1)).toBe(false);
});
