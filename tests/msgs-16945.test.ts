import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {commit} from "../engine/use.ts";
import {perspective} from "../engine/view.ts";
import {resolveEffect} from "../engine/effects.ts";
import {barred} from "../engine/abilities/vows.ts";
import {bindStage} from "../engine/abilities/h1-07.ts";
import {jieYanYan,startYan,yanWindow,answerYan,saveYan,restoreYan} from "../engine/abilities/msgs-16945.ts";
import {take,equip} from "./position.ts";

const b={...jieYanYan,matchId:"yan-server-private",scenarioRevision:"dual-1",owner:0,cursor:0};
function setup(faction:"蜀"|"群"){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const general={name:"界严颜",gender:"男" as const,faction,hp:4,skills:[]};
  const g=createGame(sealScenario({...base,id:"dual-"+faction,seats:[{...base.seats[0],general},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  g.prompt=null;
  expect(bindStage(g,b)).toBe(true);
  expect(startYan(g,b)).toBe(true);
  expect(startYan(g,b)).toBe(false);
  return g;
}
type Board=ReturnType<typeof setup>;
function step(g:Board){
  const e=g.stack.pop();
  if(!e || e.kind==="resume" || e.kind==="start" || e.kind==="next" || e.kind==="phaseBody" ||
    e.kind==="phase" || e.kind==="skip" || e.kind==="judge" || e.kind==="extraTurn")throw Error("unexpected frame");
  resolveEffect(g,e);
}
function slash(g:Board,actor:number,target:number){
  const card=take(g,"杀");
  g.players[actor].hand.push(card);
  commit(g,{actor,card,target},false);
  for(let i=0;i<20;i++){
    const w=yanWindow(g,b);
    if(w)return w;
    step(g);
  }
  throw Error("missing window");
}
function finish(g:Board,card:number){
  for(let i=0;i<60 && g.resolving.includes(card);i++)step(g);
  expect(g.discardPile.includes(card)).toBe(true);
}
function origins(g:Board){
  return g.events.filter(x=>x.type==="skill" && x.actor===0)
    .map(x=>(x as unknown as {origin:unknown}).origin);
}
const origin=(branchId:string)=>({versionKey:b.versionKey,skillId:"sk-16950",sourceId:"printed",branchId});

test("[msgs-16945-classic-sk-16950] 群阳 real Slash, draw, ban, flip, decline and cost",()=>{
  const g=setup("群"),w=slash(g,1,0);
  expect(w.branch).toBe("yang");
  expect(g.resolving.includes(w.card)).toBe(true);
  expect(answerYan(g,b,w,0,0)).toBe("yang");
  expect(g.players[0].hand.length).toBe(1);
  expect(g.players[1].hand.length).toBe(1);
  expect(barred(g,1,0)).toBe(true);
  expect(barred(g,0,1)).toBe(false);
  expect(origins(g)).toEqual([origin("yang")]);
  expect(answerYan(g,b,w,0,0)).toBe(undefined);
  finish(g,w.card);
  const y=slash(g,0,1);
  expect(y.ordinal).toBe(1);
  expect(y.branch).toBe("yin");
  expect(answerYan(g,b,y,0,"pass")).toBe("pass");
  expect(g.players[0].yin).toBe(true);
  expect(origins(g)).toEqual([origin("yang")]);
});

test("[msgs-16945-classic-sk-16950] 蜀阴 hidden hand transfer, replay, wrong owner and tampering",()=>{
  const g=setup("蜀"),secret=take(g,"桃");
  g.players[1].hand.push(secret);
  const w=slash(g,0,1),before=JSON.stringify(g),raw=saveYan(g,b,w)!;
  expect(w.branch).toBe("yin");
  expect(w.options).toEqual(["随机手牌"]);
  for(const wrong of [{...b,owner:1},{...b,cursor:1},{...b,revision:43103},{...b,versionKey:"msgs-3051-classic"}]){
    expect(restoreYan(g,wrong,raw)).toBe(undefined);
    expect(answerYan(g,wrong,w,0,0)).toBe(undefined);
  }
  expect(answerYan(g,b,w,1,0)).toBe(undefined);
  expect(answerYan(g,b,w,0,1)).toBe(undefined);
  const bad=JSON.parse(raw);
  bad.state.ordinal=3;
  expect(restoreYan(g,b,JSON.stringify(bad))).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const copy=JSON.parse(before);
  expect(answerYan(copy,b,restoreYan(copy,b,raw)!,0,0)).toBe("yin");
  expect(answerYan(g,b,w,0,0)).toBe("yin");
  expect(restoreYan(g,b,raw)).toBe(undefined);
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  expect(g.players[0].hand).toEqual([secret]);
  expect(barred(g,0,1)).toBe(true);
  expect(yanWindow(g,b)).toBe(undefined);
  expect(origins(g)).toEqual([origin("yin")]);
  const v=perspective(g,2);
  expect(v.events.some(e=>e.type==="take" && e.card!==null)).toBe(false);
  expect(JSON.stringify(v).includes(b.matchId)).toBe(false);
  finish(g,w.card);
});

test("[msgs-16945-classic-sk-16950] only third external occurrence qualifies in each stance",()=>{
  for(const f of ["群","蜀"] as const){
    const g=setup(f);
    for(let i=1;i<3;i++){
      const w=slash(g,1,2);
      expect(w.ordinal).toBe(i);
      expect(w.options).toEqual([]);
      expect(answerYan(g,b,w,0,0)).toBe(undefined);
      expect(answerYan(g,b,w,0,"pass")).toBe("pass");
      finish(g,w.card);
    }
    equip(g,2,"八卦阵");
    const w=slash(g,1,2);
    expect(w.ordinal).toBe(3);
    expect(answerYan(g,b,w,0,0)).toBe(f==="群"?"yang":"yin");
    expect(g.players[0].hand.length).toBe(1);
    expect(f==="群"?barred(g,1,0):barred(g,0,2)).toBe(true);
  }
});

test("[msgs-16945-classic-sk-16950] personal third pending momentum freezes activation, pass remains optional",()=>{
  const g=setup("群");
  for(let i=1;i<3;i++){
    const w=slash(g,1,2);
    answerYan(g,b,w,0,"pass");
    finish(g,w.card);
  }
  const w=slash(g,1,0),before=JSON.stringify(g);
  expect(answerYan(g,b,w,0,0)).toBe("momentum-pending");
  expect(JSON.stringify(g)).toBe(before);
  expect(answerYan(g,b,w,0,"pass")).toBe("pass");
  finish(g,w.card);
  expect(slash(g,1,2).options).toEqual([]);
  expect(origins(g)).toEqual([]);
});

test("[msgs-16945-classic-sk-16950] no eligible zone, revoked skill, wrong profile, unpaid card",()=>{
  const g=setup("蜀"),w=slash(g,0,1);
  expect(w.options).toEqual([]);
  expect(answerYan(g,b,w,0,0)).toBe(undefined);
  g.players[0].withheld="拒战";
  expect(yanWindow(g,b)).toBe(undefined);
  delete g.players[0].withheld;
  for(const patch of [{name:"严颜"},{faction:"群"},{skills:["拒战"]}]){
    const copy=JSON.parse(JSON.stringify(g));
    Object.assign(copy.players[0].general,patch);
    expect(yanWindow(copy,b)).toBe(undefined);
  }
  g.resolving=[];
  expect(yanWindow(g,b)).toBe(undefined);
});
