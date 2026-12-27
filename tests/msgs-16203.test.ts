import { expect, test } from "nsh/test";
import { act, createGame } from "../engine/game.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { perspective } from "../engine/view.ts";
import { checkPiles, checkTransfers } from "../engine/ledger.ts";
import { checkState } from "../engine/invariants.ts";
import { contest } from "../standard/contest.ts";
import { distribute, gongshen, jingmiao, yueying, zhinang } from "../engine/abilities/msgs-16203.ts";
import type { FortOwner } from "../engine/abilities/msgs-16203.ts";
import type { Game, Use } from "../engine/model.ts";
import { fixture } from "./lab.ts";
import { take } from "./position.ts";

const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
function fort(){
  let g=createGame(contest("fort"),23);
  while(g.prompt && g.prompt.kind!=="play" && g.revision<60)
    g=act(g,chooseBotAction(perspective(g,g.prompt.actor)));
  if(g.prompt?.kind!=="play")throw Error("Expected play window");
  // Start the allied commander's turn. Keep the actual rotating Fort layout.
  const ally=g.first,enemy=(g.first+4)%8,owner=(g.first+7)%8;
  g.contest!.cursor=g.contest!.order.indexOf(owner);
  g.turn.anchor=g.turn.seat=owner;
  g.prompt.actor=owner;
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  g.discardPile=[];
  g.transfers=[];
  for(const p of g.players){
    p.hand=[];
    p.general={...p.general!,skills:[]};
    p.shield=0;
  }
  checkState(g);
  const w:FortOwner={owner,versionKey:"msgs-16203-classic"};
  return {g,w,owner,ally,enemy};
}

test("[msgs-16203-classic/sk-16204] 工神 repairs only a wounded allied machine and burns only an enemy machine",()=>{
  for(const repair of [true,false]){
    const {g,w,ally,enemy,owner}=fort();
    expect(gongshen(g,w,g.revision,enemy)).toBe(undefined);
    g.turn.phase="end";
    expect(gongshen(g,w,g.revision,ally)).toBe(undefined);
    expect(gongshen(g,w,g.revision,owner)).toBe(undefined);
    expect(gongshen(g,w,g.revision,(enemy+7)%8)).toBe(undefined);
    expect(gongshen(g,w,g.revision-1,enemy)).toBe(undefined);
    g.players[ally].hp--;
    const target=repair?ally:enemy;
    const result=gongshen(g,w,g.revision,target)!;
    expect(result.address.branchId).toBe(repair?"repair":"fire");
    expect(gongshen(g,copy(w),g.revision,target)).toBe(undefined);
    g.turn.phase="play";
    const after=fixture(g,result.effect);
    expect(after.players[target].hp).toBe(g.players[target].hp+(repair?1:-1));
    if(!repair)expect(after.events.some(e=>e.type==="damage" && e.actor===enemy &&
      e.nature==="fire" && e.source===owner)).toBe(true);
  }
});

test("[msgs-16203-classic/sk-16206] 智囊 publicly reveals exactly three, transfers every non-basic to one ally, replays",()=>{
  for(const self of [true,false]){
    const {g,w,owner,ally,enemy}=fort();
    const cards=["杀","乐不思蜀","八卦阵"].map(n=>take(g,n));
    g.drawPile.push(...cards.slice().reverse());
    g.turn.phase="prepare";
    const before=copy(g);
    expect(zhinang(g,w,g.revision,true)?.branchId).toBe("reveal");
    expect(g.resolving).toEqual(cards);
    const view=perspective(g,enemy);
    expect(view.events.slice(-3).map(e=>e.type==="reveal"?e.card:null)).toEqual(cards);
    expect("drawPile" in view).toBe(false);
    expect(distribute(g,w,g.revision,enemy)).toBe(undefined);
    expect(distribute(g,w,g.revision-1,ally)).toBe(undefined);
    expect(g.resolving).toEqual(cards);
    const restore=copy({g,w}),recipient=self?owner:ally;
    expect(distribute(g,w,g.revision,recipient)?.branchId).toBe("give");
    distribute(restore.g,restore.w,g.revision,recipient);
    expect(restore.g.players[recipient].hand).toEqual(cards.slice(1));
    expect(restore.g.transfers).toEqual(g.transfers);
    expect(g.players[recipient].hand).toEqual(cards.slice(1));
    expect(g.discardPile).toEqual([cards[0]]);
    expect(zhinang(g,w,g.revision,true)).toBe(undefined);
    expect(distribute(g,w,g.revision,recipient)).toBe(undefined);
    checkPiles(before,g);
    checkTransfers(before,g);
  }
});

test("[msgs-16203-classic/sk-16206] 智囊 handles no gift and protects the next draw",()=>{
  const {g,w,ally,enemy}=fort();
  g.turn.phase="prepare";
  const cards=["桃","杀","闪"].map(n=>take(g,n));
  g.drawPile.push(...cards.slice().reverse());
  const length=g.drawPile.length;
  const before=perspective(g,enemy);
  const declined=copy(w);
  expect(zhinang(g,declined,g.revision,false)).toBe(undefined);
  expect(zhinang(g,declined,g.revision,true)).toBe(undefined);
  expect(perspective(g,enemy)).toEqual(before);
  zhinang(g,w,g.revision,true);
  expect(distribute(g,w,g.revision,ally)).toBe(undefined);
  distribute(g,w,g.revision,null);
  expect(g.discardPile).toEqual(cards);
  expect(g.drawPile.length).toBe(length-3);
  expect(g.resolving).toEqual([]);
});

test("[msgs-16203-classic/sk-16207] 精妙 counter parity, virtual counters, source and HP loss bypassing shields",()=>{
  const {g,w,ally,enemy}=fort();
  const counter=(actor:number):Use=>({actor,target:null,card:take(g,"无懈可击")});
  const enemyCard=counter(enemy),friendly=counter(ally);
  g.players[enemy].hand.push(enemyCard.card);
  g.players[ally].hand.push(friendly.card);
  const virtual:Use={actor:enemy,target:null,card:g.drawPile[0],as:"无懈可击"};
  expect(jingmiao(g,w,g.revision,1,[enemyCard,friendly])).toEqual([]);
  expect(jingmiao(g,w,g.revision-1,2,[enemyCard])).toBe(undefined);
  const hits=jingmiao(g,w,g.revision,2,[enemyCard,friendly,virtual])!;
  expect(hits).toHaveLength(2);
  expect(jingmiao(g,copy(w),g.revision,2,[enemyCard])).toBe(undefined);
  g.players[enemy].shield=2;
  const next=fixture(g,...hits.map(h=>h.effect));
  expect(next.players[enemy].shield).toBe(2);
  expect(next.players[enemy].hp).toBe(g.players[enemy].hp-2);
  expect(next.players[ally].hp).toBe(g.players[ally].hp);
});

test("[msgs-16203-classic] reject wrong version, skipped phase, machine owner and cancelled decision",()=>{
  const {g,w,ally,enemy}=fort();
  expect(yueying.versionKey).toBe(w.versionKey);
  expect(Object.keys(yueying.skills)).toEqual(["sk-16204","sk-16206","sk-16207"]);
  g.turn.phase="end";
  const before=copy(g.events);
  expect(gongshen(g,{...w,versionKey:"msgs-16203-other"},g.revision,enemy)).toBe(undefined);
  expect(jingmiao(g,{...w,owner:ally},g.revision,1,[{actor:enemy,target:null,card:0,as:"无懈可击"}])).toBe(undefined);
  g.turn.skipped.push("end");
  expect(gongshen(g,w,g.revision,enemy)).toBe(undefined);
  g.turn.skipped.pop();
  gongshen(g,w,g.revision,null);
  expect(gongshen(g,w,g.revision,enemy)).toBe(undefined);
  expect(g.events).toEqual(before);
});
