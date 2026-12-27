import { expect,test } from "nsh/test";
import { bench,hurt } from "./lab.ts";
import { take } from "./position.ts";
import { emit,settle } from "../engine/zones.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { cues,hongyi,hongyiJudge,hongyiReveal,quanfeng,yangHuiyu,yangPhase,yangTurn } from "../engine/abilities/msgs-344.ts";
import type { YangState } from "../engine/abilities/msgs-344.ts";
import type { DamageEffect } from "../engine/model.ts";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["张飞","关羽","赵云","孙尚香"]);
  const s:YangState={owner:0,versionKey:yangHuiyu.versionKey,marks:[]};
  emit(g,{type:"phase",actor:0,phase:"play"});
  yangPhase(g,s);
  return {g,s,p:g.players[0]};
}

test("344 · no cost, optional once, no source or unmarked source, expires on next turn",()=>{
  const {g,s}=setup(),n=g.revision,before=JSON.stringify({g,s});
  for(const t of [0,null,10])expect(hongyi(g,s,0,n,t)).toBeUndefined();
  expect(hongyi(g,s,0,n+1,1)).toBeUndefined();
  expect(JSON.stringify({g,s})).toBe(before);
  expect(hongyi(g,s,0,n,1)).toEqual(cues.mark);
  expect(hongyi(g,s,0,n,2)).toBeUndefined();
  for(const source of [null,2])expect(hongyiReveal(g,s,1,hurt(2,source) as DamageEffect)).toBeUndefined();
  g.turn.number++;
  emit(g,{type:"turn",actor:0});
  yangTurn(g,s);
  expect(hongyiReveal(g,s,2,hurt(2,1) as DamageEffect)).toBeUndefined();
  expect(s.marks).toEqual([]);
});

test("344 · one judgement per hit, private restoration and public result, no double resolution",()=>{
  for(const [red,n] of [[false,1],[false,2],[true,3]] as const){
    const {g,s}=setup();
    hongyi(g,s,0,g.revision,1);
    const hit=hurt(2,1,n) as DamageEffect,card=take(g,red?"桃":"南蛮入侵");
    g.drawPile.push(card);
    expect(hongyiReveal(g,s,10,hit)).toBe(card);
    expect(perspective(g,3).events.some(e=>e.type==="judge")).toBe(false);
    const saved=clone({g,s});
    expect(hongyiJudge(g,s,11,hit,card)).toBeUndefined();
    const r=hongyiJudge(g,s,10,hit,card)!;
    expect(hongyiJudge(saved.g,saved.s,10,hit,card)).toEqual(r);
    expect(JSON.stringify(saved)).toBe(JSON.stringify({g,s}));
    expect(r.address).toEqual(red?cues.red:cues.black);
    expect(r.effect?.damage??0).toBe(red?n:n-1);
    expect(g.players[2].hand).toHaveLength(red?1:0);
    expect(hongyiJudge(g,s,10,hit,card)).toBeUndefined();
    expect(hongyiReveal(g,s,10,hit)).toBeUndefined();
    settle(g,card);
    checkState(g);
  }
});

test("344 · death decline does not spend rescue, +2 cap and up to 4 hp once",()=>{
  const {g,s,p}=setup();
  g.players[1].life="dead";
  emit(g,{type:"death",actor:1});
  quanfeng(g,s,0,g.revision,false);
  expect(quanfeng(g,s,0,g.revision,true,[])).toBeUndefined();
  const cap=p.maxHp;
  p.hp=-1;p.life="dying";
  emit(g,{type:"dying",actor:0});
  expect(quanfeng(g,s,0,g.revision,true)).toEqual(cues.rescue);
  expect(p.maxHp).toBe(cap+2);
  expect(p.hp).toBe(3);
  expect(p.life).toBe("alive");
  emit(g,{type:"death",actor:1});
  expect(quanfeng(g,s,0,g.revision,true,[])).toBeUndefined();
});

test("344 · death accepts only trusted seat descriptors, lose 弘仪, excludes lord, shared limit",()=>{
  const {g,s,p}=setup(),cap=p.maxHp;
  hongyi(g,s,0,g.revision,1);
  g.players[2].life="dead";
  emit(g,{type:"death",actor:2});
  const key="msgs-900001-classic/sk-900011";
  expect(quanfeng(g,s,0,g.revision,true,[{key,lord:false,seat:1}])).toBeUndefined();
  expect(quanfeng(g,s,0,g.revision,true,[{key,lord:false,seat:2},
    {key:"msgs-900001-classic/sk-900012",lord:true,seat:2}])).toEqual(cues.inherit);
  expect(s.inherited).toEqual([key]);
  expect(p.maxHp).toBe(cap+1);
  expect(p.hp).toBe(cap+1);
  expect(s.marks).toEqual([]);
  emit(g,{type:"phase",actor:0,phase:"play"});
  expect(yangPhase(g,s)).toBeUndefined();
  p.hp=0;p.life="dying";
  emit(g,{type:"dying",actor:0});
  expect(quanfeng(g,s,0,g.revision,true)).toBeUndefined();
});
