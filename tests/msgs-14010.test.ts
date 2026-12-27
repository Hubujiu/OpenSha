import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { equip,take } from "./position.ts";
import type { Game,Phase } from "../engine/model.ts";
import { resolveEffect } from "../engine/effects.ts";
import { has } from "../engine/rules.ts";
import { draw,emit } from "../engine/zones.ts";
import { collect,debate,extraSlash,favor,levyDraw,privilege,purge,qiLiuHong,revoke } from "../engine/abilities/msgs-14010.ts";
import type { Court } from "../engine/abilities/msgs-14010.ts";

const court=():Court=>({versionKey:qiLiuHong.versionKey,owner:0});
function start(g:Game,actor:number,phase:Phase){
  g.turn.seat=actor;
  g.turn.phase=phase;
  g.prompt=null;
  g.stack=[];
  emit(g,{type:"phase",actor,phase});
  return g.sequence;
}
function resolve(g:Game){
  while(g.stack.length){
    const e=g.stack.pop()!;
    if(e.kind!=="heal" && e.kind!=="loseHp" && e.kind!=="draw" && e.kind!=="discard" &&
       e.kind!=="bus" && e.kind!=="take")throw Error(e.kind);
    resolveEffect(g,e);
  }
}
function ballots(colors:string){
  const g=bench(["张飞","吕布","赵云","马超"]);
  const votes=colors.split("").map((color,i)=>{
    const card=take(g,color==="R"?"桃":"杀",color==="R"?"♥":"♠");
    g.players[i+1].hand.push(card);
    g.players[i+1].hp--;
    return {actor:i+1,card};
  });
  const seq=start(g,0,"prepare");
  return {g,votes,seq};
}
test("[msgs-14010-classic-sk-14023] 朝争 seals all replies, validates the owner and consumes a decline",()=>{
  const {g,votes,seq}=ballots("RBB"),s=court();
  const before=JSON.stringify(g);
  expect(debate(g,{...s,versionKey:"msgs-14011-classic"},seq,votes)).toBe(undefined);
  expect(debate(g,s,seq-1,votes)).toBe(undefined);
  expect(debate(g,s,seq,votes.slice(1))).toBe(undefined);
  expect(debate(g,s,seq,[votes[1],votes[1],votes[2]])).toBe(undefined);
  expect(debate(g,s,seq,null)).toBe("declined");
  expect(debate(g,s,seq,votes)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
});
test("[msgs-14010-classic-sk-14023] 朝争 damages red minority only by HP loss, ties, unanimity and seeded replay",()=>{
  for(const colors of ["RBB","RRB","RB","RRR","BBB"]){
    const {g,votes,seq}=ballots(colors);
    const restored:Game=JSON.parse(JSON.stringify(g));
    for(const table of [g,restored]){
      const outcome=debate(table,court(),seq,votes);
      if(!outcome || outcome==="declined")throw Error("missing verdict");
      expect(outcome.result).toBe(colors==="RB"?"tie":colors==="RBB" || colors==="BBB"?"black":"red");
      resolve(table);
      expect(table.players[0].hand.length).toBe(colors==="RRR" || colors==="BBB"?3:0);
      for(const {actor,card} of votes){
        const p=table.players[actor];
        const red=colors[actor-1]==="R";
        expect(p.hand).toEqual([card]);
        expect(p.hp).toBe(p.maxHp-1+(!red || colors==="RB"?0:colors==="RBB"?-1:1));
      }
    }
    expect(JSON.stringify(restored)).toBe(JSON.stringify(g));
  }
});
test("[msgs-14010-classic-sk-14024] 甚宠 limited grant survives dying, then removes skills and hand only",()=>{
  const g=bench(["张飞","吕布","赵云"],[[],["杀","闪"]]),s=court();
  equip(g,1,"八卦阵");
  expect(favor(g,s,g.sequence,null)).toBe(false);
  expect(favor(g,s,g.sequence,0)).toBe(false);
  expect(favor(g,s,g.sequence,1)).toBe(true);
  expect(favor(g,s,g.sequence,2)).toBe(false);
  g.players[0].life="dying";
  expect(revoke(g,s)).toBe(false);
  expect(has(g.players[1],"无双")).toBe(true);
  g.players[0].life="dead";
  expect(revoke(g,s)).toBe(true);
  expect(has(g.players[1],"无双")).toBe(false);
  expect(g.players[1].hand).toEqual([]);
  expect(g.discardPile.length).toBe(2);
  expect(g.players[1].equipment.armor!=null).toBe(true);
  expect(revoke(g,s)).toBe(false);
});
test("[msgs-14010-classic-sk-14026] 飞扬 validates full cost at judgment entry and discards the chosen delay last",()=>{
  const g=bench(["张飞","吕布"],[[],["杀","闪","桃"]]),s=court();
  favor(g,s,g.sequence,1);
  const p=g.players[1],delay=take(g,"乐不思蜀");
  p.delays.push({card:delay,source:0});
  const hand=p.hand.slice(0,2),seq=start(g,1,"judge");
  expect(purge(g,s,seq,{hand:[hand[0],hand[0]],delay})).toBe(undefined);
  expect(purge(g,s,seq-1,{hand,delay})).toBe(undefined);
  expect(purge(g,s,seq,{hand,delay:hand[0]})).toBe(undefined);
  expect(p.hand.length).toBe(3);
  expect(purge(g,s,seq,{hand,delay})).toBe("paid");
  expect(p.hand.length).toBe(1);
  expect(p.delays.length).toBe(1);
  resolve(g);
  expect(p.delays.length).toBe(0);
  expect(g.discardPile.slice(-3)).toEqual([...hand,delay]);
});
test("[msgs-14010-classic-sk-14027] 跋扈 compulsory draw and granted owner's play-phase slash limit",()=>{
  const g=bench(["张飞","吕布"]),s=court();
  favor(g,s,g.sequence,1);
  const seq=start(g,1,"prepare");
  expect(privilege(g,s,seq)).toBe(true);
  expect(privilege(g,s,g.sequence)).toBe(false);
  expect(g.players[1].hand.length).toBe(1);
  expect(extraSlash(g,s,1)).toBe(0);
  start(g,1,"play");
  expect(extraSlash(g,s,1)).toBe(1);
  expect(extraSlash(g,s,0)).toBe(0);
  g.players[1].silenced=true;
  expect(extraSlash(g,s,1)).toBe(0);
});
test("[msgs-14010-classic-sk-14025] 聚敛 checks lord, subject, original draw, nonrecursive cap, decline and reset",()=>{
  const g=bench(["张飞","吕布","赵云"]),s=court();
  const trigger=(actor:number,phase:Phase)=>{
    start(g,actor,phase);
    draw(g,g.players[actor],1);
    return levyDraw(g,s,g.sequence,true);
  };
  expect(trigger(1,"play")).toBe(undefined);
  g.players[0].role="主公";
  expect(trigger(2,"play")).toBe(undefined);
  expect(trigger(1,"draw")).toBe(undefined);
  start(g,1,"play");
  draw(g,g.players[1],1);
  expect(levyDraw(g,s,g.sequence,false)).toBe("declined");
  expect(levyDraw(g,s,g.sequence,true)).toBe(undefined);
  expect(trigger(1,"prepare")).toBe("draw");
  expect(levyDraw(g,s,g.sequence,true)).toBe(undefined);
  expect(trigger(1,"play")).toBe("draw");
  expect(trigger(1,"end")).toBe(undefined);
  g.turn.number++;
  expect(trigger(1,"prepare")).toBe("draw");
});
test("[msgs-14010-classic-sk-14025] 聚敛 collects one private hand card from each eligible subject",()=>{
  const g=bench(["张飞","吕布","赵云","华佗"],[[],["杀","闪"],["桃"],["闪"]]),s=court();
  g.players[0].role="主公";
  const seq=start(g,0,"end"),copy:Game=JSON.parse(JSON.stringify(g));
  for(const table of [g,copy]){
    expect(collect(table,court(),seq,true)).toBe("collect");
    resolve(table);
    expect(table.players.map(p=>p.hand.length)).toEqual([2,1,1,0]);
    expect(table.events.filter(e=>e.seq>seq && e.type==="take" && e.card===null).length).toBe(2);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  expect(collect(g,s,seq,true)).toBe(undefined);
});

test("[msgs-14010-classic-sk-14025] 聚敛 refill shuffle cannot hide the self-trigger guard",()=>{
  const g=bench(["张飞","吕布"]),s=court();
  g.players[0].role="主公";
  start(g,1,"play");
  g.discardPile=g.drawPile.splice(1);
  draw(g,g.players[1],1);
  expect(levyDraw(g,s,g.sequence,true)).toBe("draw");
  expect(g.events[g.events.length-2].type).toBe("shuffle");
  expect(levyDraw(g,s,g.sequence,true)).toBe(undefined);
  expect(g.players[1].hand.length).toBe(2);
});
