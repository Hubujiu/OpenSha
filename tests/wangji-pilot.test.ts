import {test,expect} from "nsh/test";
import {newMatch,encode,submit,restore,trySubmit,legalActions,perspective} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {wang,qizhi,jinqu,chargeStart,fund,qizhiTargets,qizhiInspection,jinquUse,receiveCharge,endJinqu} from "../engine/abilities/wangji-binding.ts";
import {wangDecision} from "./wangji.ts";

const mode=pilotIdentity(5,wang),own={versionKey:wang,skills:[qizhi.key,jinqu.key],mode:"identity",owner:0,actor:0,phase:"play",alive:true,revealed:true,revision:8};
const seats=[0,1,2].map(seat=>({seat,alive:seat!==2,hand:[seat],equipment:[]}));
test("界王基 · 精确经典修订与身份限定",()=>{
  expect(()=>pilotIdentity(6,wang)).toThrow();
  expect(()=>pilotIdentity(5,wang,"{}")).toThrow();
  const config=mode.identity!,list=config.generals;
  for(const patch of [{revision:40395},{name:"王基"},{skills:[jinqu.key]}]){
    const wrong={...list.at(-1)!,...patch};
    expect(()=>newMatch({...mode,identity:{...config,generals:[...list.slice(0,-1),wrong]}},1)).toThrow();
  }
});
test("奇制 · 一人一次，排除无点、已死、失效窗口、装备和延时牌",()=>{
  const c=chargeStart(),spent=fund(own,c,seats,1,8)!;
  expect(spent.point).toBe(0);
  expect(qizhiTargets(own,spent,seats)).toEqual([]);
  expect(qizhiTargets(own,receiveCharge(spent,2)!,seats)).toEqual([0]);
  expect(fund(own,c,seats,1,7)).toBe(null);
  expect(fund(own,c,seats,2,8)).toBe(null);
  for(const patch of [{actor:1},{phase:"end"},{revealed:false},{mode:"other"},{versionKey:"王基"}])
    expect(fund({...own,...patch},c,seats,1,8)).toBe(null);
  for(const f of ["equipment","delayed-trick"] as const)expect(qizhiInspection(own,spent,f,seats,[1])).toEqual([]);
  expect(qizhiInspection(own,spent,"basic",seats,[])).toEqual([]);
  expect(qizhiInspection(own,spent,"ordinary-trick",seats,[0,1])).toEqual([1]);
});
test("进趋 · 基本和普通锦囊混计，排除回合外，蓄力上限与峰值",()=>{
  const c=chargeStart(),one=jinquUse(own,c,"basic");
  expect(one.grant).toBe(false);
  for(const f of ["equipment","delayed-trick"] as const)expect(jinquUse(own,one.state,f).state).toEqual(one.state);
  expect(jinquUse({...own,actor:1},one.state,"basic").grant).toBe(false);
  const two=jinquUse(own,one.state,"ordinary-trick");
  expect(two.grant).toBe(true);
  const full=receiveCharge(two.state,2)!;
  expect(receiveCharge(full,2)).toBe(null);
  expect(receiveCharge(full,3)).toBe(null);
  const paid=fund(own,full,seats,0,8)!;
  expect(endJinqu(own,paid)).toBe(0);
  expect(endJinqu({...own,phase:"end"},paid)).toBe(2);
  expect(chargeStart(paid.point)).toEqual(c);
});
test("奇制 · 两名受资助者依次查看，读档仅授权当前席位选择手牌",()=>{
  let m=newMatch(mode,1);
  while(m.state.revision<18)m=submit(m,wangDecision(m.state,true));
  for(const target of [0,1]){
    m=restore(mode,encode(m));
    const g=m.state,q=perspective(g,0).prompt;
    expect(q?.kind==="pick" && q.options.map(o=>o.card)).toEqual(g.players[target].hand);
    expect(perspective(g,2).actions).toEqual([]);
    const a=legalActions(g)[0];
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    m=submit(m,a);
    expect(m.state.discardPile.includes(g.players[target].hand[0])).toBe(true);
  }
});
