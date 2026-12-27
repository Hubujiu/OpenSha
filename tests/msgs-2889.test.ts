import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {guo2889,writers,reveal2889,names2889,declare2889,danxin,allowed2889,used2889} from "../engine/abilities/msgs-2889.ts";
import {commit} from "../engine/use.ts";

function start(){
  const g=setup([["闪","决斗"],[],[],[],[]]);
  g.players[0].general=guo2889;
  g.prompt=null;g.stack=[];
  return g;
}
test("[sk-2918] 矫诏 ties at nearest, private declaration, original hand, real use and replay",()=>{
  const g=start(),card=g.players[0].hand[0];
  expect(writers(g,0)).toEqual([1,4]);
  expect(reveal2889(g,0,g.revision,card,1)).toBe(true);
  expect(g.events.at(-1)).toMatchObject({type:"reveal",card});
  expect(names2889(g,0)).toEqual([]);
  expect(declare2889(g,1,g.revision,"决斗")).toBe(false);
  const saved=JSON.parse(JSON.stringify(g));
  for(const state of [g,saved]){
    expect(declare2889(state,1,state.revision,"杀")).toBe(true);
    expect(writers(state,0)).toEqual([]);
    const play={type:"play" as const,actor:0,card,as:"杀",at:state.revision,target:1};
    expect(allowed2889(state,{...play,target:0})).toBe(false);
    expect(allowed2889(state,{...play,extra:[0]})).toBe(false);
    expect(allowed2889(state,play)).toBe(true);
    commit(state,play,false);used2889(state);
    expect(state.players[0].hand.includes(card)).toBe(false);
    expect(state.events.at(-1)).toMatchObject({type:"skill",origin:{branchId:"use"}});
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[sk-2918] 矫诏 pass, stale, hidden, invalid payer and non-nearest leave no event",()=>{
  const g=start(),card=g.players[0].hand[0],before=JSON.stringify(g);
  expect(reveal2889(g,0,g.revision,card,2)).toBe(false);
  expect(reveal2889(g,0,g.revision,null,1)).toBe(false);
  expect(reveal2889(g,0,g.revision+1,card,1)).toBe(false);
  expect(reveal2889(g,0,g.revision,g.drawPile[0],1)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].concealed=true;
  expect(writers(g,0)).toEqual([]);
});
test("[sk-2919] 殚心 one choice per damage event, two upgrades then private draw",()=>{
  const g=start();
  expect(danxin(g,0,g.revision,"draw")).toBe(false);
  for(const choice of [null,"upgrade","upgrade","draw"] as const){
    g.stack.push({kind:"afterDamage",actor:0,source:1,amount:2});
    expect(danxin(g,0,g.revision,choice)).toBe(choice!==null);
    expect(danxin(g,0,g.revision,"draw")).toBe(false);
  }
  expect(g.players[0].hand).toHaveLength(3);
  expect(writers(g,0)).toEqual([0]);
  expect(reveal2889(g,0,g.revision,g.players[0].hand[1],0)).toBe(true);
  expect(names2889(g,0).includes("乐不思蜀")).toBe(false);
  expect(declare2889(g,0,g.revision,"过河拆桥")).toBe(true);
});
