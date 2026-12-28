import {trialGeneral} from "../engine/abilities/h108.ts";
import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {heal,damage} from "../engine/damage.ts";
import {perspective} from "../engine/view.ts";
import {detach,emit} from "../engine/zones.ts";
import {discard} from "../engine/movement.ts";
import {take,equip} from "./position.ts";
import {profilesA,bindA,saveA,restoreA,liangzhu,fanxiang,xiaoji,xuewei,weiDamage,liechi,
  lots,tiansuan,assignLot,lotChoices,takeLot,lotOf,lotAllows,lotDamage} from "../engine/abilities/h108a.ts";

function setup(i:number){
  const {hp,versionKey}=profilesA[i],base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const general=trialGeneral(versionKey);
  const g=createGame(sealScenario({...base,id:"private-"+i,seats:[{...base.seats[0],maxHp:hp,general},...base.seats.slice(1)]}),44);
  g.drawPile=g.scenario.cards.map((_,id)=>id);
  for(const p of g.players)p.hand=[];
  expect(bindA(g,0,profilesA[(i+1)%3].versionKey,"wrong")).toBe(false);
  expect(bindA(g,0,versionKey,"server-A")).toBe(true);
  expect(bindA(g,0,versionKey,"different")).toBe(false);
  return g;
}
type Board=ReturnType<typeof setup>;
function replay(g:Board){
  const raw=saveA(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreA(copy,raw+" ")).toBe(undefined);
  expect(restoreA(copy,raw.replace("server-A","other"))).toBe(undefined);
  expect(JSON.stringify(perspective(g,2)).includes("server-A")).toBe(false);
  return restoreA(copy,raw)!;
}
function prepare(g:Board){
  g.prompt=null;
  g.turn.phase="prepare";
  g.turn.seat=0;
  emit(g,{type:"phase",phase:"prepare",actor:0});
}
function origins(g:Board){
  return g.events.filter(e=>e.type==="skill" && e.actor===0)
    .map(e=>(e as unknown as {origin:{skillId:string;sourceId:string}}).origin);
}
function recovery(g:Board){
  g.prompt=null;
  g.turn.phase="play";
  g.turn.seat=1;
  g.players[1].hp=1;
  heal(g,g.players[1],1);
}
function loseGear(g:Board){
  equip(g,0,"八卦阵");
  const id=g.players[0].equipment.armor!;
  discard(g,id,detach(g,g.players[0],id));
  return g.transfers.length-1;
}

test("[msgs-3004-classic-sk-3641] 良助 own play recovery, stale, private pass and draw one",()=>{
  const g=setup(0);
  recovery(g);
  const seq=g.sequence;
  g.turn.seat=0;
  expect(liangzhu(g,0,seq,"patient")).toBe(false);
  g.turn.seat=1;
  expect(liangzhu(g,0,seq-1,"patient")).toBe(false);
  expect(liangzhu(g,1,seq,"patient")).toBe(false);
  expect(liangzhu(g,0,seq,"pass")).toBe(true);
  expect(liangzhu(g,0,seq,"patient")).toBe(false);
  expect(origins(g)).toEqual([]);
  recovery(g);
  expect(liangzhu(g,0,g.sequence,"self")).toBe(true);
  expect(g.players[0].hand.length).toBe(1);
  prepare(g);
  expect(fanxiang(g,g.sequence)).toBe(false);
});

test("[msgs-3004-classic-sk-3642] 返乡 injured prior beneficiary, growth once and private restore",()=>{
  const g=setup(0);
  recovery(g);
  expect(liangzhu(g,0,g.sequence,"patient")).toBe(true);
  expect(g.players[1].hand.length).toBe(2);
  expect(fanxiang(g,g.sequence)).toBe(false);
  prepare(g);
  g.players[1].hp=4;
  expect(fanxiang(g,g.sequence)).toBe(false);
  g.players[1].hp=2;
  const copy=replay(g);
  for(const board of [g,copy]){
    expect(fanxiang(board,board.sequence)).toBe(true);
    expect(board.players[0].maxHp).toBe(4);
    expect(board.players[0].hp).toBe(4);
    prepare(board);
    expect(fanxiang(board,board.sequence)).toBe(false);
    recovery(board);
    expect(liangzhu(board,0,board.sequence,"patient")).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[msgs-3004-classic-sk-3007] 枭姬 only post-awakening real equipment transfers, decline consumes one",()=>{
  const g=setup(0);
  recovery(g);
  const old=loseGear(g);
  expect(xiaoji(g,0,old,true)).toBe(false);
  expect(liangzhu(g,0,g.sequence,"patient")).toBe(true);
  prepare(g);
  expect(fanxiang(g,g.sequence)).toBe(true);
  expect(xiaoji(g,0,old,true)).toBe(false);
  equip(g,0,"诸葛连弩");
  const weapon=g.players[0].equipment.weapon!;
  discard(g,weapon,detach(g,g.players[0],weapon));
  const i=g.transfers.length-1;
  expect(xiaoji(g,0,i,false)).toBe(true);
  expect(xiaoji(g,0,i,true)).toBe(false);
  equip(g,0,"仁王盾");
  const armor=g.players[0].equipment.armor!;
  discard(g,armor,detach(g,g.players[0],armor));
  expect(xiaoji(g,0,g.transfers.length-1,true)).toBe(true);
  expect(g.players[0].hand.length).toBe(2);
  expect(origins(g).at(-1)?.sourceId).toBe("derived");
});

const hit={kind:"damage" as const,source:2,target:1,damage:2,nature:"fire" as const,spread:true};
test("[msgs-3931-classic-sk-3935] 血卫 private mark, first damage and same-nature retaliation",()=>{
  const g=setup(1);
  prepare(g);
  expect(xuewei(g,0,g.sequence,0)).toBe(false);
  const other=JSON.parse(JSON.stringify(g));
  expect(xuewei(other,0,other.sequence,3)).toBe(true);
  expect(xuewei(g,0,g.sequence,1)).toBe(true);
  expect(JSON.stringify(perspective(other,2))).toBe(JSON.stringify(perspective(g,2)));
  g.stack.push({kind:"applyDamage",hit});
  const copy=replay(g);
  for(const board of [g,copy]){
    expect(weiDamage(board)).toBe(true);
    const redirected=board.stack.pop()!,counter=board.stack.pop()!;
    if(redirected.kind!=="damage" || counter.kind!=="damage")throw Error("missing damage");
    damage(board,redirected);
    expect(board.players[0].hp).toBe(2);
    expect(board.players[1].hp).toBe(4);
    expect(counter).toEqual({...hit,source:0,target:2});
    damage(board,counter);
    expect(board.players[2].hp).toBe(2);
    board.stack.push({kind:"applyDamage",hit});
    expect(weiDamage(board)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[msgs-3931-classic-sk-3935] 血卫 pass and next turn expiry",()=>{
  const g=setup(1);
  prepare(g);
  expect(xuewei(g,0,g.sequence,null)).toBe(true);
  expect(xuewei(g,0,g.sequence,1)).toBe(false);
  expect(origins(g)).toEqual([]);
  g.turn.number++;
  prepare(g);
  expect(xuewei(g,0,g.sequence,1)).toBe(true);
  g.turn.number++;
  emit(g,{type:"turn",actor:0});
  g.stack.push({kind:"applyDamage",hit});
  expect(weiDamage(g)).toBe(false);
});

test("[msgs-3931-classic-sk-3939] 烈斥 only credited source chooses one owned card on dying",()=>{
  const g=setup(1),card=take(g,"桃");
  g.prompt=null;
  g.players[2].hand.push(card);
  damage(g,{...hit,target:0,damage:4});
  const seq=g.sequence;
  expect(liechi(g,1,seq,card)).toBe(false);
  expect(liechi(g,2,seq,-1)).toBe(false);
  expect(liechi(g,2,seq,card)).toBe(true);
  expect(g.discardPile.includes(card)).toBe(true);
  expect(liechi(g,2,seq,card)).toBe(false);
});

function castLot(i:number){
  const g=setup(2);
  // Exercise every outcome with controlled initial PRNG state and a declared pool.
  g.rng=[2100,0,500,1050,1610][i];
  expect(tiansuan(g,0,g.sequence,lots,null)).toBe(lots[i]);
  return g;
}
test("[msgs-3899-classic-sk-3902] 天算 no reroll, private extra, explicit pool, replay and expiry",()=>{
  const g=setup(2),before=JSON.stringify(g);
  expect(tiansuan(g,0,g.sequence,[],null)).toBe(undefined);
  expect(tiansuan(g,1,g.sequence,lots,null)).toBe(undefined);
  expect(tiansuan(g,0,g.sequence-1,lots,null)).toBe(undefined);
  expect(before).toBe(JSON.stringify(g));
  const copy=replay(g);
  for(const board of [g,copy]){
    const face=tiansuan(board,0,board.sequence,lots,"下下签");
    expect(face!==undefined).toBe(true);
    expect(tiansuan(board,0,board.sequence,lots,null)).toBe(undefined);
    expect(assignLot(board,0,board.sequence,-1)).toBe(false);
    expect(assignLot(board,0,board.sequence,1)).toBe(true);
    expect(lotOf(board,1)).toBe(face);
    expect(assignLot(board,0,board.sequence,2)).toBe(false);
    expect(JSON.stringify(perspective(board,2)).includes("下下签")).toBe(false);
    board.turn.number++;
    emit(board,{type:"turn",actor:0});
    expect(lotOf(board,1)).toBe(undefined);
    expect(tiansuan(board,0,board.sequence,lots,null)).toBe(undefined);
    board.turn.round++;
    expect(tiansuan(board,0,board.sequence,lots,null)!==undefined).toBe(true);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});

test("[msgs-3899-classic-sk-3902] 天算 上上签 private choice, 上签 blind gain, forbid retake",()=>{
  for(const i of [0,1]){
    const g=castLot(i),secret=take(g,"桃");
    g.players[1].hand.push(secret);
    g.players[1].delays.push({card:take(g,"闪电"),source:2});
    expect(assignLot(g,0,g.sequence,1)).toBe(true);
    expect(lotChoices(g,1)).toBe(undefined);
    const menu=lotChoices(g,0)!;
    expect(menu.hand).toEqual(i===0?[secret]:undefined);
    expect(menu.options.length).toBe(i===0?2:1);
    expect(menu.options[0]).toBe(i===0?secret:null);
    const copy=replay(g);
    for(const board of [g,copy]){
      expect(takeLot(board,1,board.sequence,0)).toBe(false);
      expect(takeLot(board,0,board.sequence,2)).toBe(false);
      expect(takeLot(board,0,board.sequence,0)).toBe(true);
      expect(takeLot(board,0,board.sequence,0)).toBe(false);
      expect(board.players[0].hand).toEqual([secret]);
      expect(perspective(board,2).events.some(e=>e.type==="take" && e.card!==null)).toBe(false);
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  }
});

test("[msgs-3899-classic-sk-3902] 命运签 five damage outcomes and declared 桃 酒 prohibition",()=>{
  for(let i=0;i<5;i++){
    const g=castLot(i);
    expect(assignLot(g,0,g.sequence,1)).toBe(true);
    expect(lotAllows(g,1,"桃")).toBe(i!==4);
    expect(lotAllows(g,1,"酒")).toBe(i!==4);
    expect(lotAllows(g,1,"杀")).toBe(true);
    expect(lotAllows(g,2,"桃")).toBe(true);
    g.prompt=null;
    g.stack.push({kind:"applyDamage",hit:{...hit,nature:"normal"}});
    expect(lotDamage(g)).toBe(true);
    expect(g.players[1].hp).toBe([4,3,3,1,1][i]);
    expect(g.players[1].hand.length).toBe(i===1?1:0);
    if(i===2)expect(g.events.some(e=>e.type==="damage" && e.nature==="fire")).toBe(true);
    expect(lotDamage(g)).toBe(false);
  }
});
