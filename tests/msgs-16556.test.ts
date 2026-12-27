import { expect,test } from "nsh/test";
import { bindYuan,yuanAddresses,yuanGuanyu,yuanSlash,finishYuanSlash,
  yuanBlocked,yuanCancelTarget,openYijue,yijueChoice,giftYijue,chooseYijue } from "../engine/abilities/msgs-16556.ts";
import { checkState } from "../engine/invariants.ts";
import type { Game } from "../engine/model.ts";
import { distance } from "../engine/rules.ts";
import { bench } from "./lab.ts";
import { choose,respond,take } from "./position.ts";

const begin=()=>bindYuan(yuanGuanyu.versionKey,0);
// Neutral seat 0 has no legacy conversion. Drain the native stack as a
// test fixture; real integration must add an action and a usage refund.
const table=()=>bench(["孙权","黄盖","刘备","张飞"],[[],[],["闪"]]);
function drain(g:Game){
  return choose({...g,prompt:{kind:"pick",actor:0,title:"fixture",options:[{label:"run",steps:[]}]}});
}
test("[msgs-16556-classic] version, cancellation and invalid costs leave the play window intact",()=>{
  expect(()=>bindYuan("msgs-228-classic",0)).toThrow();
  const g=table(),s=begin(),p=g.players[0],id=take(g,"杀","♠");
  p.hand.push(id);
  const before=JSON.stringify([g,s]);
  for(const ids of [null,[],[id,id],[g.players[2].hand[0]]])
    expect(yuanSlash(g,s,g.revision,ids,2)).toBe(undefined);
  expect(yuanSlash(g,s,g.revision-1,[id],2)).toBe(undefined);
  expect(yuanSlash(g,s,g.revision,[id],0)).toBe(undefined);
  expect(JSON.stringify([g,s])).toBe(before);
});

test("[sk-16557] range-free black cards and gear, miss, first count refund after settlement only",()=>{
  let g=table();
  const s=begin(),p=g.players[0];
  const a=take(g,"杀","♠"),b=take(g,"杀","♣"),c=take(g,"杀","♠");
  p.hand.push(a,b,c);
  p.equipment.armor=take(g,"八卦阵");
  expect(distance(g,0,2)).toBe(2);
  const e=yuanSlash(g,s,g.revision,[a],2)!;
  expect(e.address).toEqual(yuanAddresses.use);
  expect(g.turn.attacks).toBe(1);
  expect(finishYuanSlash(g,s,e.seq)).toBe(false);
  g=respond(drain(g),"闪");
  expect(g.players[2].hp).toBe(4);
  expect(finishYuanSlash(g,s,e.seq)).toBe(true);
  expect(finishYuanSlash(g,s,e.seq)).toBe(false);
  expect(g.turn.attacks).toBe(0);
  expect(g.players[0].hand).toHaveLength(4);
  const e2=yuanSlash(g,s,g.revision,[b,g.players[0].equipment.armor!],2)!;
  g=drain(g);
  expect(g.players[2].hp).toBe(3);
  expect(finishYuanSlash(g,s,e2.seq)).toBe(true);
  expect(g.players[0].hand).toHaveLength(5);
  expect(g.turn.attacks).toBe(0);
  const e3=yuanSlash(g,s,g.revision,[c],2)!;
  g=drain(g);
  expect(finishYuanSlash(g,s,e3.seq)).toBe(true);
  expect(g.players[0].hand).toHaveLength(4);
  expect(g.turn.attacks).toBe(1);
  expect(yuanSlash(g,s,g.revision,g.players[0].hand,1)).toBe(undefined);
  checkState(g);
});

test("[sk-16557] response on a different turn resets size memory, restores pending materials",()=>{
  let g=table();
  const s=begin();
  s.turn=g.turn.number-1;s.sizes=[1];
  const id=take(g,"杀","♣");
  g.players[0].hand.push(id);
  g.turn.seat=1;
  g.stack.push({kind:"resume"});
  g.prompt={kind:"duel",source:1,actor:0,invasion:true};
  const e=yuanSlash(g,s,g.revision,[id],null)!;
  expect(e.address).toEqual(yuanAddresses.respond);
  const copy=JSON.parse(JSON.stringify(s));
  g=drain(g);
  expect(finishYuanSlash(g,copy,e.seq)).toBe(true);
  expect(g.players[0].hand).toHaveLength(2);
  expect(g.turn.attacks).toBe(0);
  checkState(g);
});

test("[sk-16559] compulsory post-mitigation window; private gift, hand-only suit loss, turn lock",()=>{
  const g=table(),s=begin(),p=g.players[0],t=g.players[1],at=g.revision;
  const a=take(g,"杀","♠"),b=take(g,"杀","♣"),c=take(g,"杀","♠");
  p.hand.push(a,b);t.hand.push(c);
  p.equipment.armor=take(g,"八卦阵","♠");
  expect(openYijue(g,s,at,1,2,1,t.hp)).toBe(false);
  expect(openYijue(g,s,at,1,0,1,t.hp-1)).toBe(false);
  expect(openYijue(g,s,at,1,0,1,t.hp)).toBe(true);
  expect(yijueChoice(g,s,2)).toBe(undefined);
  expect(chooseYijue(g,s,at,0,"spare")).toBe(undefined);
  expect(giftYijue(g,s,at,1,[a])).toBe(false);
  expect(giftYijue(g,s,at,1,[c,c])).toBe(false);
  const log=g.events.slice();
  expect(giftYijue(g,s,at,1,[c])).toBe(true);
  expect(g.events).toEqual(log);
  expect(yijueChoice(g,s,2)).toBe(undefined);
  expect(yijueChoice(g,s,0)).toEqual({kind:"decide",gift:[c]});
  expect(chooseYijue(g,s,at,1,"forbid")).toBe(undefined);
  const out=chooseYijue(g,s,at,0,"forbid")!;
  expect(out.event.address).toEqual(yuanAddresses.forbid);
  expect(out.amount).toBe(t.hp);
  expect(p.hand).toEqual([b]);
  expect(g.discardPile).toEqual([a,c]);
  expect(p.equipment.armor!==undefined).toBe(true);
  expect(openYijue(g,s,at,1,0,1,t.hp)).toBe(false);
  expect(yuanBlocked(g,s,1)).toBe(true);
  g.turn.number++;
  expect(yuanBlocked(g,s,1)).toBe(false);
});

test("[sk-16559] refusal does not bypass choice, spare cancels just the pair through round end",()=>{
  function replay(restore:boolean){
    const g=table(),s=begin(),at=g.revision;
    expect(openYijue(g,s,at,4,0,1,5)).toBe(true);
    expect(giftYijue(g,s,at,1,[])).toBe(true);
    const state=restore?JSON.parse(JSON.stringify(s)):s;
    const out=chooseYijue(g,state,at,0,"spare")!;
    expect(out.amount).toBe(0);
    expect(out.event.address).toEqual(yuanAddresses.spare);
    expect(chooseYijue(g,state,at,0,"spare")).toBe(undefined);
    expect(yuanBlocked(g,state,1)).toBe(false);
    g.turn.number++;
    expect(yuanCancelTarget(g,state,1,0)).toBe(true);
    expect(yuanCancelTarget(g,state,0,1)).toBe(true);
    expect(yuanCancelTarget(g,state,0,2)).toBe(false);
    g.turn.round++;
    expect(yuanCancelTarget(g,state,0,1)).toBe(false);
    return {state,events:g.events};
  }
  expect(replay(true)).toEqual(replay(false));
});

test("[sk-16557] locked hand and spent lord quota cannot be bypassed by conversion",()=>{
  const g=table(),s=begin(),id=take(g,"杀","♣");
  g.players[0].hand.push(id);
  g.turn.seat=1;
  g.turn.lockedHand=0;
  g.prompt={kind:"duel",source:1,actor:0,invasion:true};
  expect(yuanSlash(g,s,g.revision,[id],null)).toBe(undefined);
  delete g.turn.lockedHand;
  g.turn.attacks=1;
  g.prompt={kind:"assist",actor:0,request:{kind:"lordAttack",actor:1,target:2},rest:[]};
  const before=JSON.stringify([g,s]);
  expect(yuanSlash(g,s,g.revision,[id],null)).toBe(undefined);
  expect(JSON.stringify([g,s])).toBe(before);
});
