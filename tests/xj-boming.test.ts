import {pilotIdentity} from "../standard/hero-pilot.ts";
import {newMatch} from "../engine/index.ts";
import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {perspective} from "../engine/view.ts";
import {take} from "./position.ts";
import {bind,hero,type Board} from "../engine/abilities/xj.ts";
import {offerBoming,pickBoming} from "../engine/abilities/xj-boming.ts";

function setup(){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const g:Board=createGame(sealScenario({...base,id:"xj-2689",seats:[
    {...base.seats[0],maxHp:hero.hp,general:hero},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  expect(bind(g,0)).toBe(true);
  g.turn.phase="end";
  g.turn.seat=1;
  g.prompt=null;
  g.stack=[{kind:"next",after:1}];
  g.players[0].hand.push(take(g,"无中生有"),take(g,"闪"),take(g,"杀"));
  return g;
}
function current(g:Board){
  const q=g.prompt;
  if(q?.kind!=="pick")throw Error("expected private Boming choice");
  return q;
}
function choose(g:Board,i=0){
  const q=current(g);
  g.prompt=null;
  expect(pickBoming(g,q,i)).toBe(true);
}
function start(g:Board){
  g.xj!.gained=g.turn.number;
  expect(offerBoming(g)).toBe(true);
}
test("[msgs-2584-classic-sk-2689] 博名 turn gate, decline, stale/forged selection, no prior overlap",()=>{
  const g=setup();
  expect(offerBoming(g)).toBe(false);
  g.xj!.gained=g.turn.number-1;
  expect(offerBoming(g)).toBe(false);
  g.stack.push({kind:"resume"});
  g.xj!.gained=g.turn.number;
  expect(offerBoming(g)).toBe(false);
  g.stack.pop();
  start(g);
  const q=current(g);
  g.prompt=null;
  const raw=JSON.stringify(g);
  expect(pickBoming(g,{...q,actor:1},0)).toBe(false);
  expect(pickBoming(g,{...q,options:[]},0)).toBe(false);
  expect(pickBoming(g,q,9)).toBe(false);
  expect(JSON.stringify(g)).toBe(raw);
  const stale:Board=JSON.parse(raw);
  stale.sequence++;
  expect(pickBoming(stale,q,0)).toBe(false);
  expect(pickBoming(g,q,1)).toBe(true);
  expect(g.xj?.previous).toBe(undefined);
  expect(offerBoming(g)).toBe(false);
  g.turn.number++;
  start(g);
  const seq=g.sequence;
  choose(g);
  expect(g.events.filter(e=>e.seq>seq && e.type==="reveal").length).toBe(3);
  expect(g.xj?.previous).toEqual(g.players[0].hand);
  expect(g.xj?.bm?.stage).toBe("use");
  expect(current(g).options.some(o=>o.card===g.players[0].hand[1])).toBe(false);
  choose(g,current(g).options.length-1);
  expect(g.players[0].hand.length).toBe(3);
  expect(g.prompt).toBe(null);
  expect(g.stack.at(-1)?.kind).toBe("next");
});
test("[msgs-2584-classic-sk-2689] 博名 exact physical overlap, distinct seats, real draw and use after restore",()=>{
  const g=setup(),[card,evade]=g.players[0].hand;
  g.xj!.previous=[card,evade,take(g,"杀")];
  start(g);
  choose(g);
  expect(g.xj?.bm?.count).toBe(2);
  choose(g);
  expect(current(g).options.some(o=>o.target===0)).toBe(false);
  const saved:Board=JSON.parse(JSON.stringify(g));
  for(const game of [g,saved]){
    choose(game);
    expect(game.players[0].hand.length).toBe(4);
    expect(game.players[1].hand.length).toBe(1);
    expect(game.xj?.previous?.length).toBe(3);
    const view=perspective(game,2);
    expect("xj" in view).toBe(false);
    expect(view.prompt?.kind==="pick" && view.prompt.options.length===0).toBe(true);
    choose(game,current(game).options.findIndex(o=>o.card===card));
    expect(game.players[0].hand.includes(card)).toBe(false);
    expect(game.resolving.includes(card)).toBe(true);
    expect(game.stack.some(e=>e.kind==="resume")).toBe(false);
    expect(game.stack[0].kind).toBe("next");
    expect(game.xj?.bm).toBe(undefined);
    expect(offerBoming(game)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[msgs-2584-classic-sk-2689] 博名 partial selection or empty deck never grants a free use",()=>{
  for(const partial of [true,false]){
    const g=setup();
    g.xj!.previous=g.players[0].hand.slice(0,2);
    if(!partial){g.drawPile=[];g.discardPile=[];}
    start(g);
    choose(g);
    choose(g);
    choose(g,partial?current(g).options.length-1:0);
    expect(g.prompt).toBe(null);
    expect(g.players[0].hand.length).toBe(partial?4:3);
    expect(g.events.some(e=>e.type==="skill" && "origin" in e && (e.origin as {branchId:string}).branchId==="draw")).toBe(partial);
    expect(g.xj?.bm).toBe(undefined);
  }
});
test("[msgs-2584-classic-sk-2689] 博名 rejects a mismatched revision, duplicate binding and old gift skill",()=>{
  const g=setup();
  expect(bind(g,1)).toBe(false);
  g.xj!.gained=g.turn.number;
  g.players[0].general={...hero,revision:36610} as typeof hero;
  const before=JSON.stringify(g);
  expect(offerBoming(g)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].general=hero;
  g.turn.phase="play";
  g.stack=[{kind:"resume"}];
  expect(offerBoming(g)).toBe(false);
});

test("许靖 · 正式服旧版、错误修订和错模式均不注册",()=>{
  expect(()=>pilotIdentity(4,hero.versionKey)).toThrow();
  expect(()=>pilotIdentity(5,hero.versionKey,"{}")).toThrow();
  const mode=pilotIdentity(5,hero.versionKey),config=mode.identity!,list=config.generals;
  expect(()=>newMatch({...mode,id:"identity-pilot-1-5-msgs-1556-classic"},1)).toThrow();
  for(const patch of [{revision:36610},{name:"许劭"},{skills:["博名","恶荐"]},{skills:[...hero.skills].reverse()}]){
    const altered={...list.at(-1)!,...patch};
    expect(()=>newMatch({...mode,identity:{...config,generals:[...list.slice(0,-1),altered]}},1)).toThrow();
  }
});
