import { expect,test } from "nsh/test";
import { liushan,xiangle,fangquan,handLimit,delegate,ruoyu,jijiang } from "../engine/abilities/msgs-1796.ts";
import { bench,fixture } from "./lab.ts";
import { pass,respond,take } from "./position.ts";
import { processCard } from "../engine/movement.ts";
import { detach } from "../engine/zones.ts";
import { perspective } from "../engine/view.ts";
import type { Game } from "../engine/model.ts";

const event=(g:Game,key:string)=>({owner:1,key,at:g.revision});
function setup(){
  return bench(["张飞","刘禅","夏侯惇","赵云"],[["杀","闪","决斗"],["桃"],[],["杀"]],1);
}
test("[msgs-1796-classic/sk-4674] 享乐 basic cost, no refund and target-local cancellation",()=>{
  const g=setup(),p=g.players[0],[card,cost,trick]=p.hand;
  const e=event(g,liushan.xiangle),u={actor:0,target:1,card};
  processCard(g,card,detach(g,p,card));
  g.turn.attacks=1;
  const before=perspective(g,2);
  expect(xiangle(g,e,u,trick)).toBe(undefined);
  expect(xiangle(g,e,{...u,target:2},cost)).toBe(undefined);
  expect(xiangle(g,e,{...u,card:trick},cost)).toBe(undefined);
  expect(xiangle(g,e,{...u,taxed:true},cost)).toBe(undefined);
  expect(xiangle(g,{...e,at:-1},u,cost)).toBe(undefined);
  expect(perspective(g,2)).toEqual(before);
  const settle={kind:"settle" as const,card};
  const yes=fixture(g,...xiangle(g,e,u,cost)!,settle);
  expect(yes.players[1].hp).toBe(2);
  expect(yes.discardPile).toEqual([cost,card]);
  const no=fixture(g,...xiangle(g,e,u,null)!,{kind:"target",use:{...u,target:3}},settle);
  expect(no.players[1].hp).toBe(3);
  expect(no.players[0].hand).toEqual([cost,trick]);
  expect(no.turn.attacks).toBe(1);
  expect(no.prompt).toMatchObject({kind:"evade",actor:3});
  expect(pass(no).players[3].hp).toBe(3);
});
function ownTurn(){
  const g=setup();
  g.turn.seat=g.turn.anchor=1;
  g.players[1].hp=2;
  g.prompt={kind:"play",actor:1};
  return g;
}
test("[msgs-1796-classic/sk-4676] 放权 optional skip, maximum hand limit, paid extra turn",()=>{
  const g=ownTurn(),e=event(g,liushan.fangquan);
  expect(fangquan(g,e,true)).toBe(undefined);
  g.turn.phase="draw";
  const normal=fixture(g,...fangquan(g,e,false)!,{kind:"phase",phase:"play",checked:true});
  expect(handLimit(normal,event(normal,e.key),2)).toBe(2);
  g.players[1].hand.push(take(g,"闪"),take(g,"杀"),take(g,"杀"));
  const skipped=fixture(g,...fangquan(g,e,true)!,{kind:"phase",phase:"play",checked:true},
    {kind:"phase",phase:"discard",checked:true});
  expect(skipped.turn.skipped).toContain("play");
  expect(handLimit(skipped,event(skipped,e.key),2)).toBe(3);
  expect(delegate(skipped,event(skipped,e.key),null)).toBe(undefined);
  // Host substitutes handLimit in discardOptions and re-enters at turn end.
  skipped.discardPile.push(skipped.players[1].hand.pop()!);
  skipped.turn.phase="end";
  const end=event(skipped,e.key),card=skipped.players[1].hand[0];
  expect(handLimit(skipped,end,2)).toBe(3);
  expect(delegate(skipped,end,{card,target:1})).toBe(undefined);
  expect(delegate(skipped,end,{card:skipped.players[0].hand[0],target:0})).toBe(undefined);
  expect(delegate(skipped,{...end,at:end.at-1},{card,target:0})).toBe(undefined);
  expect(delegate(skipped,end,null)).toHaveLength(1);
  const pay=delegate(skipped,end,{card,target:0})!;
  skipped.stack=[{kind:"next",after:1}];
  const q=fixture(skipped,...pay);
  expect(q.turn).toMatchObject({seat:0,extra:true,anchor:1});
  expect(q.players[1].hand).toHaveLength(2);
  expect(q.discardPile).toContain(card);
  expect(handLimit(q,event(q,e.key),2)).toBe(2);
});

test("[msgs-1796-classic/sk-4679] 若愚 captain, tied minimum and once-only promotion",()=>{
  const g=ownTurn(),e=event(g,liushan.ruoyu);
  expect(ruoyu(g,e)).toBe(undefined);
  g.turn.phase="prepare";
  g.players[0].hp=1;
  expect(ruoyu(g,e)).toBe(undefined);
  g.players[0].hp=2;
  expect(ruoyu(g,{...e,key:"msgs-1796-other/sk-4679"})).toBe(undefined);
  const q=fixture(g,...ruoyu(g,e)!,{kind:"phase",phase:"judge"},
    {kind:"phase",phase:"draw"},{kind:"phase",phase:"play",checked:true});
  expect(q.players[1]).toMatchObject({maxHp:4,hp:3,spent:["若愚"]});
  expect(q.changes[1]).toEqual([{kind:5,amount:1},{kind:2,amount:1}]);
  q.turn.phase="prepare";
  expect(ruoyu(q,event(q,e.key))).toBe(undefined);
});

test("[msgs-1796-classic/sk-4677] 激将 Shu queue, refusal, replay, no lab bonus draw",()=>{
  const g=ownTurn(),e=event(g,liushan.jijiang);
  expect(jijiang(g,e,0)).toBe(undefined);
  g.players[1].spent=["若愚"];
  expect(jijiang(g,e,null)).toBe(undefined);
  expect(jijiang(g,e,1)).toBe(undefined);
  const asked=fixture(g,...jijiang(g,e,0)!);
  expect(asked.prompt).toMatchObject({kind:"assist",actor:3});
  const second=pass(asked);
  expect(second.prompt).toMatchObject({kind:"assist",actor:0});
  expect(pass(second).turn.attacks).toBe(0);
  const done=respond(asked,"杀");
  expect(done.turn.attacks).toBe(1);
  expect(done.players[3].hand).toHaveLength(0);
  expect(done.players[1].hand).toHaveLength(1);
  expect(done.prompt).toMatchObject({kind:"evade",actor:0});
  expect(respond(JSON.parse(JSON.stringify(asked)),"杀").events).toEqual(done.events);
});


test("[msgs-1796-classic/sk-4677] 激将 responds to invasion, never to a repeated request",()=>{
  const g=ownTurn(),e=event(g,liushan.jijiang);
  g.players[1].spent=["若愚"];
  g.prompt={kind:"duel",actor:1,source:2,invasion:true,called:true};
  expect(jijiang(g,e,null)).toBe(undefined);
  g.prompt.called=false;
  const q=fixture(g,...jijiang(g,e,null)!);
  expect(q.prompt).toMatchObject({kind:"assist",actor:3});
  const next=respond(q,"杀");
  expect(next.players[1].hp).toBe(2);
  expect(next.players[3].hand).toHaveLength(0);
  expect(next.turn.attacks).toBe(0);
});
