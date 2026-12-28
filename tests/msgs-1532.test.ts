import {test,expect} from "nsh/test";
import type {Game} from "../engine/model.ts";
import {pair1532,mayGui,guizao,blocked1532,jiyu,jiyuTargets} from "../engine/abilities/msgs-1532.ts";
import {setup,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
function board(){
  const g=setup([[],[],[],[],[]]),p=g.players[0];
  p.general=pair1532;p.maxHp=3;p.hp=2;p.hand=[take(g,"桃","♥"),take(g,"杀","♠")];
  g.players[1].hand=[take(g,"闪","♦"),take(g,"杀","♠")];g.stack=[];g.prompt=null;
  return g;
}
test("[sk-1549] 瑰藻仅本弃牌阶段至少两张、所有花色不同、一次",()=>{
  for(const choice of ["heal","draw"] as const){
    const g=board(),p=g.players[0];g.turn.phase="end";
    g.turn.scraps=[take(g,"杀","♠")];expect(mayGui(g,p)).toBe(false);
    g.turn.scraps=[...g.turn.scraps,take(g,"杀","♠")];expect(mayGui(g,p)).toBe(false);
    g.turn.scraps=[g.turn.scraps[0],take(g,"闪","♦")];
    const before=JSON.stringify(g);
    expect(guizao(g,0,g.sequence,null)).toBe(false);
    expect(guizao(g,0,g.sequence+1,choice)).toBe(false);
    expect(JSON.stringify(g)).toBe(before);
    expect(guizao(g,0,g.sequence,choice)).toBe(true);
    expect(guizao(g,0,g.sequence,choice)).toBe(false);
    const e=g.stack.pop()!;
    if(e.kind==="heal" || e.kind==="draw")resolveEffect(g,e);
    expect([p.hp,p.hand.length]).toEqual(choice==="heal"?[3,2]:[2,3]);
  }
});
test("[sk-1550] 讥谀由目标弃手牌，失败无变化，追加不能重复选目标",()=>{
  const g=board(),[p,t]=g.players,before=JSON.stringify(g);
  for(const id of [null,p.hand[0],999])expect(jiyu(g,0,1,g.sequence,id)).toBe(false);
  expect(jiyu(g,0,1,g.sequence+1,t.hand[0])).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const id=t.hand[0];expect(jiyu(g,0,1,g.sequence,id)).toBe(true);
  expect(blocked1532(g,p,id)).toBe(true);
  expect(jiyuTargets(g,p).map(t=>t.seat)).toEqual([0]);
  expect(jiyu(g,0,1,g.sequence,t.hand[0])).toBe(false);
  expect(p.faceDown).toBe(false);
});
test("[sk-1550] 讥谀黑桃翻面和体力流失，剩余不可用手牌时停止，恢复一致",()=>{
  const g=board();g.players[0].hand=[take(g,"闪","♥")];
  const restored:Game=JSON.parse(JSON.stringify(g));
  for(const x of [g,restored]){
    const [p,t]=x.players;
    expect(jiyu(x,0,1,x.sequence,t.hand[1])).toBe(true);
    expect(p.faceDown).toBe(true);expect(jiyuTargets(x,p)).toEqual([]);
    const e=x.stack.pop()!;
    if(e.kind==="loseHp")resolveEffect(x,e);
    expect(t.hp).toBe(3);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
});
