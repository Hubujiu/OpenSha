import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {perspective} from "../engine/view.ts";
import {emit,draw,detach} from "../engine/zones.ts";
import {discard} from "../engine/movement.ts";
import {take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h112.ts";
import {bindA,saveA,restoreA,duliang,finishDuliang,duliangView,duliangDraw,
  fulinCards,fulinDiscard,fulinStart,fulinSync} from "../engine/abilities/h112a.ts";

const key="msgs-2977-classic";
function setup(){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const g=createGame(sealScenario({...base,id:"A-"+key,seats:[
    {...base.seats[0],maxHp:3,general:trialGeneral(key)},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  g.players[0].hand.push(take(g,"杀"));
  g.players[1].hand.push(take(g,"闪"));
  expect(bindA(g,1,key,"wrong")).toBe(false);
  expect(bindA(g,0,key,"private-A")).toBe(true);
  return g;
}
function replay(g:ReturnType<typeof setup>){
  const raw=saveA(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreA(copy,raw.replace("private-A","other"))).toBe(undefined);
  expect(JSON.stringify(perspective(g,2)).includes("private-A")).toBe(false);
  return restoreA(copy,raw)!;
}

test("[msgs-2977-classic-sk-2998] 督粮 private blind take and look, restore and reject stale choices",()=>{
  const g=setup(),seq=g.sequence,secret=g.players[1].hand[0],basic=take(g,"桃"),other=take(g,"决斗");
  g.drawPile.push(other,basic);
  const before=JSON.stringify(g);
  for(const t of [null,0,2,9])expect(duliang(g,0,seq,t,"look")).toBe(false);
  expect(duliang(g,0,seq-1,1)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(duliang(g,0,seq,1)).toBe(true);
  expect(g.players[0].hand.includes(secret)).toBe(true);
  expect(finishDuliang(g,1,g.sequence,"look")).toBe(false);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(finishDuliang(t,0,t.sequence,"look")).toBe(true);
    expect(duliangView(t,0)).toBe(undefined);
    expect(duliangView(t,1)).toEqual([basic,other]);
    expect(duliangView(t,2)).toBe(undefined);
    expect(t.players[1].hand).toEqual([basic]);
    expect(t.drawPile.at(-1)).toBe(other);
    expect(t.resolving).toEqual([]);
    expect(duliang(t,0,t.sequence,1,"later")).toBe(false);
    expect(perspective(t,2).events.some(e=>e.type==="take" && e.card!==null || e.type==="reveal")).toBe(false);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-2977-classic-sk-2998] 督粮 preserve two nonbasics in exact order or gain both basics",()=>{
  for(const pair of [["决斗","无中生有"],["杀","闪"]]){
    const g=setup(),ids=pair.map(n=>take(g,n));
    g.drawPile.push(...ids);
    expect(duliang(g,0,g.sequence,1,"look")).toBe(true);
    if(pair[0]==="杀")expect(g.players[1].hand).toEqual(ids.slice().reverse());
    else expect(g.drawPile.slice(-2)).toEqual(ids);
  }
});
test("[msgs-2977-classic-sk-2998] 督粮 deferred draw survives skip, consumes once before normal draw",()=>{
  const g=setup();
  expect(duliang(g,0,g.sequence,1,"later")).toBe(true);
  g.prompt=null;
  g.turn.seat=1;
  g.turn.number++;
  g.turn.phase="draw";
  g.turn.skipped.push("draw");
  g.stack.push({kind:"phaseBody",phase:"draw"});
  expect(duliangDraw(g,1)).toBe(false);
  g.turn.number++;
  g.turn.skipped=[];
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(duliangDraw(t,0)).toBe(false);
    expect(duliangDraw(t,1)).toBe(true);
    expect(duliangDraw(t,1)).toBe(false);
    expect(t.players[1].hand.length).toBe(1);
    expect(t.stack.at(-1)?.kind).toBe("phaseBody");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[msgs-2977-classic-sk-2999] 腹鳞 distinguishes prior cards, updates across revisions and expires",()=>{
  const g=setup(),p=g.players[0],old=p.hand[0],secret=g.players[1].hand[0];
  expect(fulinCards(g,0)).toEqual([]);
  expect(duliang(g,0,g.sequence,1,"later")).toBe(true);
  expect(fulinCards(g,0)).toEqual([secret]);
  expect(fulinCards(g,1)).toEqual([]);
  expect(fulinSync(g)).toBe(true);
  g.revision++;
  g.transfers=[];
  draw(g,p,1);
  const gained=p.hand.at(-1)!;
  discard(g,secret,detach(g,p,secret));
  expect(fulinCards(g,0)).toEqual([gained]);
  expect(fulinDiscard(g,0)).toBe(false);
  g.turn.phase="discard";
  emit(g,{type:"phase",phase:"discard",actor:0});
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(fulinDiscard(t,0)).toBe(true);
    expect(fulinDiscard(t,0)).toBe(false);
    expect(t.players[0].hand.filter(c=>!fulinCards(t,0).includes(c))).toEqual([old]);
    expect(JSON.stringify(perspective(t,2)).includes("gained")).toBe(false);
    t.turn.number++;
    emit(t,{type:"turn",actor:0});
    expect(fulinStart(t)).toBe(true);
    expect(fulinStart(t)).toBe(false);
    expect(fulinCards(t,0)).toEqual([]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[msgs-2977-classic-sk-2998] 督粮 records top removal before a mid-look shuffle",()=>{
  const g=setup(),top=take(g,"决斗"),basic=take(g,"桃");
  g.drawPile=[top];
  g.discardPile=[basic];
  const start=g.transfers.length;
  expect(duliang(g,0,g.sequence,1,"look")).toBe(true);
  expect(g.transfers.slice(start+1, start+4).map(m=>[m.id,m.src,m.dst]))
    .toEqual([[top,0,2],[basic,1,0],[basic,0,2]]);
  expect(g.drawPile).toEqual([top]);
  expect(g.players[1].hand).toEqual([basic]);
  expect(duliangView(g,1)).toEqual([top,basic]);
  expect(duliangView(g,0)).toBe(undefined);
});
