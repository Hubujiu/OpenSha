import {expect,test} from "nsh/test";
import {setup,equip} from "./position.ts";
import {answer,resolveReply} from "../engine/responses.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit,settle} from "../engine/zones.ts";
import {commit} from "../engine/use.ts";
import {perspective} from "../engine/view.ts";
import {bind,hero} from "../engine/abilities/xc.ts";
import type {Board} from "../engine/abilities/xc.ts";
import {guying,prepare,hold,track} from "../engine/abilities/xc-guying.ts";

function start(){
  const g:Board=setup([["桃","酒"],["杀","杀","闪","桃"]]);
  g.turn.seat=0;
  g.prompt=null;
  g.players[1].general=hero;
  g.transfers=[];
  expect(bind(g,1)).toBe(true);
  return g;
}
function respond(g:Board,multi=false){
  const [card,other]=g.players[1].hand;
  const q={kind:"duel" as const,actor:1,source:0};
  const reply={type:"respond" as const,actor:1,at:g.revision,card,materials:multi?[card,other]:undefined};
  answer(g,q,reply);
  expect(g.stack.pop()?.kind).toBe("resolveReply");
  resolveReply(g,q,reply);
  return card;
}
function discardOne(g:Board){
  const card=g.players[1].hand[0];
  resolveEffect(g,{kind:"discard",actor:1,card});
  return card;
}
test("[msgs-2890-classic-sk-2902] 固营 response, hidden random gift, restore and one per other turn",()=>{
  const g=start(),card=respond(g),snapshot=JSON.stringify(g);
  expect(guying(g,1,g.sequence,card,"give")).toBe(false);
  expect(guying(g,0,g.sequence-1,card,"give")).toBe(false);
  expect(guying(g,0,g.sequence,card+1,"give")).toBe(false);
  expect(JSON.stringify(g)).toBe(snapshot);
  const copy:Board=JSON.parse(snapshot);
  for(const t of [g,copy]){
    const pool=t.players[0].hand.slice();
    expect(guying(t,0,t.sequence,card,"give")).toBe(true);
    expect(t.players[0].hand.length).toBe(1);
    expect(pool.includes(t.players[1].hand.at(-1)!)).toBe(true);
    const view=perspective(t,2);
    expect("hand" in view.players[1]).toBe(false);
    expect("xc" in view).toBe(false);
    expect("card" in view.events.at(-1)!).toBe(false);
    const lost=discardOne(t),before=JSON.stringify(t);
    expect(guying(t,0,t.sequence,lost,"return")).toBe(false);
    expect(JSON.stringify(t)).toBe(before);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-2890-classic-sk-2902] 固营 discard, use, accrued payment, rejected duplicate or expired cost",()=>{
  const g=start(),p=g.players[1],card=discardOne(g);
  expect(guying(g,0,g.sequence,card,"return")).toBe(true);
  expect(p.hand.includes(card)).toBe(true);
  g.turn.seat=2;g.turn.number++;
  g.transfers=[];
  const slash=p.hand[0];
  commit(g,{actor:1,target:0,card:slash},false);
  settle(g,slash);
  expect(guying(g,2,g.sequence,slash,"return")).toBe(true);
  expect(g.xc?.debt).toBe(2);
  expect(prepare(g,1,g.sequence)).toBe(false);
  g.turn.seat=1;g.turn.number++;g.turn.phase="prepare";
  emit(g,{type:"phase",actor:1,phase:"prepare"});
  const before=JSON.stringify(g);
  expect(prepare(g,1,g.sequence-1)).toBe(false);
  expect(prepare(g,1,g.sequence,[card,card])).toBe(false);
  expect(prepare(g,1,g.sequence,[card,g.players[0].hand[0]])).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(prepare(g,1,g.sequence,[card,slash])).toBe(true);
  expect(g.discardPile.slice(-2)).toEqual([card,slash]);
  expect(g.xc?.debt).toBe(0);
  expect(prepare(g,1,g.sequence)).toBe(false);
  const own=discardOne(g);
  expect(guying(g,1,g.sequence,own,"return")).toBe(false);
});
test("[msgs-2890-classic-sk-2902] 固营 return equipment schedules actual use after dismantle",()=>{
  const g=start();
  equip(g,1,"青釭剑");
  const card=g.players[1].equipment.weapon!;
  resolveEffect(g,{kind:"take",actor:0,target:1,card,obtain:false});
  const depth=g.stack.length;
  expect(guying(g,0,g.sequence,card,"return")).toBe(true);
  expect(g.resolving.includes(card)).toBe(true);
  expect(g.events.at(-1)?.type).toBe("play");
  while(g.stack.length>depth){
    const e=g.stack.pop()!;
    if(e.kind==="start" || e.kind==="phase" || e.kind==="phaseBody" || e.kind==="resume" ||
       e.kind==="skip" || e.kind==="next" || e.kind==="extraTurn")throw Error("unexpected phase");
    resolveEffect(g,e);
  }
  expect(g.players[1].equipment.weapon).toBe(card);
  expect(g.discardPile.includes(card)).toBe(false);
});
test("[msgs-2890-classic-sk-2902] 固营 rejects empty gift, multiple costs, wrong revision and forged history",()=>{
  const g=start(),card=respond(g,true);
  expect(guying(g,0,g.sequence,card,"give")).toBe(false);
  const t=start(),id=discardOne(t);
  const empty=t.players[0].hand.splice(0);
  expect(guying(t,0,t.sequence,id,"give")).toBe(false);
  t.players[0].hand=empty;
  t.players[1].general={...hero,revision:1} as typeof hero;
  expect(guying(t,0,t.sequence,id,"return")).toBe(false);
  t.players[1].general=hero;
  t.transfers=[];
  expect(guying(t,0,t.sequence,id,"return")).toBe(false);
  expect(t.xc?.debt).toBe(undefined);
});

test("[msgs-2890-classic-sk-2902] 固营 pending single-card choice survives a reply boundary exactly once",()=>{
  const g=start(),card=g.players[1].hand[0];
  answer(g,{kind:"duel",actor:1,source:0},{type:"respond",actor:1,at:g.revision,card});
  expect(hold(g,card)).toBe(false);
  track(g,1,[card,999]);
  expect(hold(g,card)).toBe(false);
  track(g,1,[card]);
  g.transfers=[];
  g.revision++;
  expect(hold(g,card)).toBe(true);
  const t:Board=JSON.parse(JSON.stringify(g));
  t.prompt=null;
  const before=JSON.stringify(t);
  expect(guying(t,0,t.sequence,card,"return")).toBe(false);
  expect(JSON.stringify(t)).toBe(before);
  t.revision++;
  expect(guying(t,1,t.sequence,card,"return")).toBe(false);
  expect(guying(t,0,t.sequence,card,"return")).toBe(true);
  expect(t.players[1].hand.includes(card)).toBe(true);
  expect(guying(t,0,t.sequence,card,"return")).toBe(false);
});
