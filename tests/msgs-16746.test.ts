import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {take} from "./position.ts";
import {checkState} from "../engine/invariants.ts";
import {distance} from "../engine/rules.ts";
import type {HuaTrial} from "../engine/abilities/msgs-16746.ts";
import {yiHuaTuo,openHua,playHua,saveHua,restoreHua} from "../engine/abilities/msgs-16746.ts";

const binding={...yiHuaTuo,owner:0,matchId:"test",scenarioRevision:"h1",cursor:0};
const ruling="experimental-stab";
function setup(){
  const g=bench(["黄盖","赵云","张飞","吕布"]);
  const a=take(g,"杀","♠"),b=take(g,"杀","♠"),jink=take(g,"闪"),tax=take(g,"杀","♠");
  g.players[0].hand.push(a,b);
  g.players[2].hand.push(jink,tax);
  g.players[0].hp-=2;
  g.players[2].hp--;
  g.turn.attacks=1;
  const use={kind:"use" as const,actor:0,at:g.revision,target:2,cards:[a,b] as [number,number]};
  return {g,use,jink,tax};
}
function branches(s:HuaTrial){
  return s.game.events.filter(e=>e.type==="skill" && e.name==="灭害").map(e=>
    (e as unknown as {origin:{branchId:string}}).origin.branchId);
}
test("[msgs-16746-classic-sk-16747] 灭害 opt-in only, private refusal, stale, scope, exact pair",()=>{
  const {g,use}=setup();
  expect(openHua(g,binding)).toBe(undefined);
  expect(openHua(g,{...binding,mode:"identity"},ruling)).toBe(undefined);
  expect(openHua(g,{...binding,revision:37713},ruling)).toBe(undefined);
  const s=openHua(g,binding,ruling)!,before=JSON.stringify(s);
  expect(playHua(s,null)).toBe(undefined);
  expect(playHua(s,{...use,actor:2})).toBe(undefined);
  expect(playHua(s,{...use,target:0})).toBe(undefined);
  expect(playHua(s,{...use,at:use.at-1})).toBe(undefined);
  expect(playHua(s,{...use,cards:[use.cards[0],use.cards[0]]})).toBe(undefined);
  expect(playHua(s,{...use,cards:[use.cards[0],g.players[2].hand[0]]})).toBe(undefined);
  expect(JSON.stringify(s)).toBe(before);
});
test("[msgs-16746-classic-sk-16747] 灭害 two spades heal once, 刺杀 after 闪, private checkpoint and deterministic replay",()=>{
  const {g,use,jink,tax}=setup();
  expect(distance(g,0,2)).toBe(2);
  const opened=playHua(openHua(g,binding,ruling)!,use)!;
  expect(opened.game.turn.attacks).toBe(1);
  expect(opened.game.resolving).toEqual(use.cards);
  expect(opened.game.events.some(e=>e.type==="play" && e.as==="刺杀")).toBe(true);
  const mid=playHua(opened,{kind:"dodge",at:opened.game.revision,actor:2,card:jink})!;
  expect(mid.pending?.stage).toBe("discard");
  expect(mid.game.events.some(e=>"card" in e && e.card===tax)).toBe(false);
  const b={...binding,cursor:2},snapshot=saveHua(mid,b)!;
  const restore=restoreHua(g,b,ruling,mid.history,snapshot)!;
  expect(restore).toEqual(mid);
  expect(restoreHua(g,binding,ruling,mid.history,snapshot)).toBe(undefined);
  expect(restoreHua(g,{...b,matchId:"other"},ruling,mid.history,snapshot)).toBe(undefined);
  expect(restoreHua(g,b,ruling,mid.history.slice(1),snapshot)).toBe(undefined);
  const forged=JSON.parse(snapshot);
  forged.state.pending.spades.push(3);
  expect(restoreHua(g,b,ruling,mid.history,JSON.stringify(forged))).toBe(undefined);
  const play=(s:HuaTrial)=>{
    const paid=playHua(s,{kind:"discard",actor:2,at:s.game.revision,card:tax})!;
    expect(paid.game.players[0].hp).toBe(g.players[0].hp+1);
    expect(paid.game.players[2].hp).toBe(g.players[2].hp+1);
    expect(paid.game.events.some(e=>e.type==="damage")).toBe(false);
    const draw={kind:"draw" as const,actor:0,at:paid.game.revision};
    for(const targets of [[0,0],[1],[3]])expect(playHua(paid,{...draw,targets})).toBe(undefined);
    const done=playHua(paid,{...draw,targets:[2,0]})!;
    expect(branches(done)).toEqual(["use","heal","draw"]);
    expect(done.game.players[0].hand.length).toBe(2);
    expect(done.game.players[2].hand.length).toBe(2);
    expect(done.game.resolving).toEqual([]);
    checkState(done.game);
    return JSON.stringify(done);
  };
  expect(play(restore)).toBe(play(mid));
  const no=playHua(mid,{kind:"discard",actor:2,at:mid.game.revision,card:null})!;
  expect(no.game.players[2].hp).toBe(g.players[2].hp-1);
  expect(no.game.players[2].hand).toEqual([tax]);
  const declined=playHua(no,{kind:"draw",actor:0,at:no.game.revision,targets:[]})!;
  expect(branches(declined)).toEqual(["use","heal"]);
});
test("[msgs-16746-classic-sk-16747] 灭害 final 闪 needs no discard, third use allowed, fourth rejected",()=>{
  const {g,use,jink,tax}=setup();
  g.players[2].hand.pop();g.drawPile.push(tax);
  const opened=playHua(openHua(g,binding,ruling)!,use)!;
  const last=playHua(opened,{kind:"dodge",actor:2,at:opened.game.revision,card:jink})!;
  expect(last.pending?.stage).toBe("draw");
  expect(last.game.players[2].hp).toBe(g.players[2].hp);
  const t=setup().g;
  t.drawPile.push(...t.players[0].hand);t.players[0].hand=[];
  for(let i=0;i<8;i++)t.players[0].hand.push(take(t,"杀","♣"));
  let s=openHua(t,binding,ruling)!;
  for(const target of [1,2,3,2]){
    const [a,b]=s.game.players[0].hand;
    const next=playHua(s,{...use,target,cards:[a,b],at:s.game.revision});
    if(s.history.length===6){expect(next).toBe(undefined);break}
    s=playHua(next!,{kind:"dodge",actor:target,at:next!.game.revision,card:null})!;
  }
  expect(branches(s)).toEqual(["use","use","use"]);
  expect(s.game.turn.attacks).toBe(1);
  expect(s.game.players[0].hand.length).toBe(2);
  checkState(s.game);
});
