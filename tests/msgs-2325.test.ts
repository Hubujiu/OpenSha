import {test,expect} from "nsh/test";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";
import {damage,distress} from "../engine/damage.ts";
import {perspective} from "../engine/view.ts";
import {wounds} from "../engine/abilities/jobs.ts";
import {caoRui,restore2325,result2325,mingjian,open2325,xingshuai,allies2325,aid2325} from "../engine/abilities/msgs-2325.ts";
import {setup,take} from "./position.ts";
function board(){
  const g=setup([["桃","闪"],[],[],[],[]]);
  g.players[0].general=caoRui;g.players[0].maxHp=g.players[0].hp=4;
  g.stack=[];g.prompt=null;
  return g;
}
test("[sk-2347] 恢拓依实际伤害值及改判后的牌结算",()=>{
  for(const black of [false,true]){
    const g=board();
    damage(g,wounds(1,0,2));const seq=g.sequence,before=JSON.stringify(g);
    expect(restore2325(g,1,seq,0)).toBe(false);
    expect(restore2325(g,0,seq,null)).toBe(false);
    expect(restore2325(g,0,seq,99)).toBe(false);
    expect(JSON.stringify(g)).toBe(before);
    expect(restore2325(g,0,seq,0)).toBe(true);
    expect(restore2325(g,0,seq,0)).toBe(false);
    const q=g.stack.pop()!;
    if(q.kind!=="judgeStart")throw Error("judge");
    const card=take(g,"杀",black?"♠":"♥");
    expect(result2325(g,q.judge,card)).toEqual([]);
    g.resolving.push(card);
    const e=result2325(g,q.judge,card)[0];
    if(e.kind!=="draw" && e.kind!=="heal")throw Error("missing result");
    resolveEffect(g,e);
    expect([g.players[0].hp,g.players[0].hand.length]).toEqual(black?[2,4]:[3,2]);
  }
});
test("[sk-2348] 明鉴全交、私密、仅受赠者下回合，存档恢复",()=>{
  const g=board(),seq=g.sequence,before=JSON.stringify(g);
  for(const target of [null,0,99])expect(mingjian(g,0,seq,target)).toBe(false);
  expect(mingjian(g,0,seq+1,1)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(mingjian(g,0,seq,1)).toBe(true);
  expect(mingjian(g,0,g.sequence,2)).toBe(false);
  const restored:Game=JSON.parse(JSON.stringify(g));
  for(const x of [g,restored]){
    const e=x.stack.pop()!;
    if(e.kind!=="gift")throw Error("gift");
    resolveEffect(x,e);
    expect(x.players[0].hand.length).toBe(0);expect(x.players[1].hand.length).toBe(2);
    expect(perspective(x,2).events.some(v=>v.seq>seq && "card" in v)).toBe(false);
    x.turn.phase="prepare";x.turn.seat=3;open2325(x);
    expect(x.turn.flags.includes("mingjian/2325")).toBe(false);
    x.turn.seat=1;open2325(x);open2325(x);
    expect(x.turn.flags.filter(v=>v==="mingjian/2325").length).toBe(1);
  }
  expect(JSON.stringify(restored)).toBe(JSON.stringify(g));
});
test("[sk-2349] 兴衰仅主公新濒死可发动，按魏势力席询问，濒死后才反伤",()=>{
  const g=board(),[p,t]=g.players;
  t.general={...caoRui,name:"魏席",skills:[]};
  p.life="dying";p.hp=0;distress(g,p,2);
  p.role="内奸";expect(allies2325(g,p)).toEqual([]);p.role="主公";
  const before=JSON.stringify(g);
  expect(xingshuai(g,0,g.sequence,false)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(allies2325(g,p)).toEqual([1]);
  expect(xingshuai(g,0,g.sequence,true)).toBe(true);
  expect(xingshuai(g,0,g.sequence,true)).toBe(false);
  expect(aid2325(g,0,2,true)).toBe(false);
  expect(aid2325(g,0,1,false)).toBe(false);
  expect(aid2325(g,0,1,true)).toBe(true);
  expect(g.stack.map(e=>e.kind)).toEqual(["damage","rescue","heal"]);
  const e=g.stack.pop()!;
  if(e.kind==="heal")resolveEffect(g,e);
  expect(p.hp).toBe(1);expect(g.stack).toEqual([wounds(null,1)]);
});
