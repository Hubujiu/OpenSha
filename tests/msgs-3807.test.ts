import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {contest} from "../standard/contest.ts";
import {createGame} from "../engine/game.ts";
import type {Game} from "../engine/model.ts";
import {distress} from "../engine/damage.ts";
import {resolveEffect} from "../engine/effects.ts";
import {commit} from "../engine/use.ts";
import type {Cai3807} from "../engine/abilities/msgs-3807.ts";
import {cai3807,chenqing,costs3807,discard3807,remember3807,moshiChoices,moshi} from "../engine/abilities/msgs-3807.ts";

function start(g=setup([[],[],[],[],[]])){
  g.players[0].general=cai3807;
  g.prompt=null;
  g.stack=[];
  g.turn.phase="play";
  g.turn.seat=0;
  const s:Cai3807={actor:0};
  return {g,s};
}
function dying(g:Game,patient=1){
  const p=g.players[patient];
  p.hp=0;p.life="dying";
  distress(g,p,null);
}
function resolve(g:Game){
  while(!g.prompt && g.stack.length){
    const e=g.stack.pop()!;
    switch(e.kind){
      case "start":case "phase":case "skip":case "phaseBody":case "resume":case "next":case "extraTurn":
        throw Error("unexpected phase");
      default:resolveEffect(g,e);
    }
  }
}
function deal(g:Game){
  for(const suit of ["♠","♣","♦","♥"]){
    const i=g.drawPile.findIndex(id=>g.scenario.cards[id].suit===suit);
    g.drawPile.push(...g.drawPile.splice(i,1));
  }
}
test("[sk-3808] 陈情 fresh distress, cancel, stale, hidden and forbidden targets",()=>{
  const {g,s}=start();
  expect(chenqing(g,s,g.revision,2)).toBe(undefined);
  dying(g);
  const before=JSON.stringify(g);
  for(const i of [0,1,7])expect(chenqing(g,s,g.revision,i)).toBe(undefined);
  expect(chenqing(g,s,g.revision+1,2)).toBe(undefined);
  g.players[0].concealed=true;
  expect(chenqing(g,s,g.revision,2)).toBe(undefined);
  delete g.players[0].concealed;
  chenqing(g,s,g.revision,null);
  expect(chenqing(g,s,g.revision,2)).toBe(undefined);
  expect(s.round).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
});
test("[sk-3808] 陈情 private four, duplicate rejection, replay, virtual Peach and round reset",()=>{
  const {g,s}=start();
  deal(g);
  dying(g);
  expect(chenqing(g,s,g.revision,2)?.address.skillId).toBe("sk-3808");
  const cards=costs3807(g,s,2);
  expect(costs3807(g,s,0)).toEqual([]);
  expect(cards).toHaveLength(4);
  const before=JSON.stringify({g,s});
  expect(discard3807(g,s,g.revision,2,[cards[0],...cards.slice(0,3)])).toBe(undefined);
  expect(discard3807(g,s,g.revision,0,cards)).toBe(undefined);
  expect(JSON.stringify({g,s})).toBe(before);
  const copy=JSON.parse(before);
  for(const state of [{g,s},copy]){
    expect(discard3807(state.g,state.s,g.revision,2,cards)?.address.branchId).toBe("peach");
    resolve(state.g);
  }
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(copy));
  expect(g.players[1].hp).toBe(1);
  expect(g.players[2].hand).toHaveLength(0);
  for(const id of cards)expect(g.discardPile.filter(c=>c===id)).toHaveLength(1);
  dying(g);
  expect(chenqing(g,s,g.revision,2)).toBe(undefined);
  g.turn.round++;
  dying(g,0);
  expect(chenqing(g,s,g.revision,2)?.address.branchId).toBe("draw");
});
test("[sk-3808] 陈情 repeated suit and 完杀 each prevent the rescue",()=>{
  for(const locked of [true,false]){
    const {g,s}=start();
    if(locked){
      deal(g);
      g.turn.seat=3;
      g.players[3].general={...cai3807,name:"贾诩",skills:["完杀"]};
    }else{
      const black=g.drawPile.filter(id=>g.scenario.cards[id].suit==="♠").slice(0,4);
      g.drawPile=g.drawPile.filter(id=>!black.includes(id)).concat(black);
    }
    dying(g);
    chenqing(g,s,g.revision,2);
    expect(discard3807(g,s,g.revision,2,costs3807(g,s,2))?.address.branchId).toBe("discard");
    expect(g.players[1].hp).toBe(0);
    expect(g.players[2].hand).toHaveLength(0);
  }
});
test("[sk-3808] 陈情 checks pairs, factions and exact version",()=>{
  for(const mode of ["pairs","factions","auction"] as const){
    const {g,s}=start(createGame(contest(mode),7));
    g.players[0].concealed=false;
    dying(g);
    const wrong={...cai3807,versionKey:"msgs-2344-classic"};
    g.players[0].general=wrong;
    expect(chenqing(g,s,g.revision,2)).toBe(undefined);
    g.players[0].general=cai3807;
    expect(!!chenqing(g,s,g.revision,2)).toBe(mode==="pairs");
  }
});
function study(){
  const {g,s}=start();
  for(const name of ["八卦阵","无中生有","杀","决斗"]){
    const card=take(g,name);
    g.players[0].hand.push(card);
    commit(g,{actor:0,card,target:name==="杀" || name==="决斗"?1:null},false);
    remember3807(g,s);
    remember3807(g,s);
    resolve(g);
  }
  return {g,s};
}
test("[sk-3809] 默识 first two eligible names, private menu, real draw, legal Slash after play and replay",()=>{
  const {g,s}=study();
  expect(s.memory?.names).toEqual(["无中生有","杀"]);
  expect(moshiChoices(g,s,0)).toEqual([]);
  g.turn.phase="end";
  g.turn.attacks=1;
  expect(moshiChoices(g,s,1)).toEqual([]);
  const first=moshiChoices(g,s,0)[0];
  const n=g.players[0].hand.length;
  expect(moshi(g,s,g.revision,0,first)?.address.branchId).toBe("first");
  expect(moshiChoices(g,s,0)).toEqual([]);
  resolve(g);
  expect(g.players[0].hand.length).toBe(n+1);
  const choices=moshiChoices(g,s,0);
  expect(choices.some(a=>a.type==="play" && a.target===2)).toBe(false);
  const second=choices.find(a=>a.type==="play" && a.target===1)!;
  const copy=JSON.parse(JSON.stringify({g,s}));
  const hp=g.players[1].hp;
  for(const state of [{g,s},copy]){
    expect(moshi(state.g,state.s,g.revision,0,second)?.address.branchId).toBe("second");
    resolve(state.g);
  }
  expect(g.players[1].hp).toBe(hp-1);
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(copy));
  expect(moshiChoices(g,s,0)).toEqual([]);
});
test("[sk-3809] 默识 stale or forged target, cancel and expiry do not spend",()=>{
  const {g,s}=study();
  g.turn.phase="end";
  const a=moshiChoices(g,s,0)[0];
  if(a?.type!=="play")throw Error("missing choice");
  const before=JSON.stringify(g);
  expect(moshi(g,s,g.revision+1,0,a)).toBe(undefined);
  expect(moshi(g,s,g.revision,0,{...a,target:1})).toBe(undefined);
  expect(moshi(g,s,g.revision,0,null)).toBe(undefined);
  expect(moshiChoices(g,s,0)).toEqual([]);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.number++;
  expect(moshiChoices(g,s,0)).toEqual([]);
});
