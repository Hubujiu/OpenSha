import { expect,test } from "nsh/test";
import { bindRuan,cues,finishMingcha,gainJingzhong,mingchaChoices,openJingzhong,openMingcha,
  recordJingzhong,ruanhui,ruanTurn,type RuanState } from "../engine/abilities/msgs-4408.ts";
import { checkState } from "../engine/invariants.ts";
import { bench } from "./lab.ts";
import { take } from "./position.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"],[[],["杀","闪"]]);
  const s=bindRuan(ruanhui.versionKey,0);
  const top=[8,9,6].map(rank=>{
    const i=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===rank);
    return g.drawPile.splice(i,1)[0];
  });
  const rest=g.drawPile.slice();
  g.drawPile.push(...top.slice().reverse());
  return {g,s,top,rest,at:g.revision};
}
test("[sk-4409] three public reveals, bounded replacement, mandatory opaque random take and replay",()=>{
  function run(restore:boolean){
    const {g,s,top,rest,at}=start();
    expect(openMingcha(g,s,at)).toBe(undefined);
    g.turn.phase="draw";
    const out=openMingcha(g,s,at)!;
    expect(out.shown).toEqual(top);
    expect(out.event.address).toEqual(cues.reveal);
    expect(g.drawPile).toEqual(rest);
    const copy:RuanState=restore?JSON.parse(JSON.stringify(s)):s;
    expect(mingchaChoices(g,copy,1)).toBe(undefined);
    expect(mingchaChoices(g,copy,0)).toEqual({eligible:[top[0],top[2]],targets:[1]});
    expect(finishMingcha(g,copy,at,1,true,1)).toBe(undefined);
    expect(finishMingcha(g,copy,at,0,true,null)).toBe(undefined);
    expect(finishMingcha(g,copy,at,0,true,2)).toBe(undefined);
    expect(finishMingcha(g,copy,at,0,true,1)).toEqual({skipDraw:true});
    expect(g.players[0].hand).toHaveLength(3);
    expect(g.discardPile).toEqual([top[1]]);
    expect(g.events.at(-1)).toMatchObject({type:"take",card:null,actor:0,target:1});
    expect(openMingcha(g,copy,at)).toBe(undefined);
    g.turn.phase="play";g.prompt={kind:"play",actor:g.turn.seat};checkState(g);
    return {copy,players:g.players,events:g.events,rng:g.rng};
  }
  expect(run(false)).toEqual(run(true));
});
test("[sk-4409] decline leaves the normal draw and unrevealed deck untouched",()=>{
  const {g,s,top,rest,at}=start();
  g.turn.phase="draw";
  openMingcha(g,s,at);
  expect(finishMingcha(g,s,at-1,0,false,null)).toBe(undefined);
  expect(finishMingcha(g,s,at,0,false,null)).toEqual({skipDraw:false});
  expect(g.drawPile).toEqual(rest);
  expect(g.discardPile).toEqual(top);
  expect(g.players[0].hand).toEqual([]);
  g.turn.phase="play";g.prompt={kind:"play",actor:g.turn.seat};checkState(g);
});
function facts(){
  const {g,s,at}=start();
  g.turn.phase="discard";
  const a=take(g,"杀","♠"),b=take(g,"杀","♣"),red=take(g,"桃","♥");
  g.discardPile.push(a,b,red);
  expect(recordJingzhong(g,s,1,a)).toBe(false);
  expect(recordJingzhong(g,s,0,a)).toBe(true);
  expect(recordJingzhong(g,s,0,a)).toBe(false);
  expect(recordJingzhong(g,s,0,red)).toBe(false);
  expect(openJingzhong(g,s,at,1)).toBe(undefined);
  recordJingzhong(g,s,0,b);
  return {g,s,at};
}
test("[sk-4410] cancellation and a skipped play phase cannot defer collection to another turn",()=>{
  const {g,s,at}=facts();
  const seq=g.sequence;
  expect(openJingzhong(g,s,at,0)).toBe(undefined);
  openJingzhong(g,s,at,null);
  openJingzhong(g,s,at,1);
  expect(g.sequence).toBe(seq);
  const t=facts();
  openJingzhong(t.g,t.s,t.at,1);
  t.g.turn.number++;t.g.turn.seat=1;
  ruanTurn(t.g,t.s);
  t.g.turn.number++;
  ruanTurn(t.g,t.s);
  expect(t.s.active).toBe(undefined);
  expect(t.s.waiting).toEqual([]);
});
test("[sk-4410] only the next marked turn, cards still in discard, three gains per play phase",()=>{
  const {g,s,at}=facts();
  expect(openJingzhong(g,s,at,1)?.address).toEqual(cues.mark);
  g.turn.number++;g.turn.seat=2;
  ruanTurn(g,s);
  expect(s.active).toBe(undefined);
  g.turn.number++;g.turn.seat=1;g.turn.phase="play";
  const state:RuanState=JSON.parse(JSON.stringify(s));
  ruanTurn(g,state);
  const ids=g.drawPile.splice(-4);
  const use=(i:number)=>({actor:1,card:ids[i],target:0});
  expect(gainJingzhong(g,state,0,use(0))).toBe(false);
  for(let i=0;i<4;i++){
    g.discardPile.push(ids[i]);
    expect(gainJingzhong(g,state,i+1,use(i))).toBe(i<3);
  }
  expect(g.players[0].hand).toEqual(ids.slice(0,3));
  expect(gainJingzhong(g,state,5,use(3),g.turn.number+1)).toBe(true);
  expect(g.players[0].hand).toEqual(ids);
  g.turn.phase="play";g.prompt={kind:"play",actor:g.turn.seat};checkState(g);
});
