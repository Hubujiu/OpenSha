import { expect,test } from "nsh/test";
import { cancelled,convert,cues,designated,guan,openFocus,slashGate,startGuan,wushengOptions,yijue } from "../engine/abilities/msgs-13510.ts";
import { bench,fixture } from "./lab.ts";
import { play } from "./position.ts";

const w=(seq:number,owner=0)=>({owner,key:guan.wusheng,seq});
const y=(seq:number)=>({owner:0,key:guan.yijue,seq});

test("13510/13564 identity excludes lord and self, decline closes only this phase",()=>{
  const g=bench(["关羽","张飞","吕布","赵云"],[["决斗"]],1),s=startGuan(0);
  expect(openFocus(g,s,w(1),1,1)).toBe(undefined);
  expect(openFocus(g,s,w(1),1,0)).toBe(undefined);
  expect(openFocus(g,s,y(1),1,2)).toBe(undefined);
  expect(openFocus(g,s,w(1),1,null)).toEqual({});
  expect(openFocus(g,s,w(2),1,2)).toBe(undefined);
  expect(openFocus(g,s,w(2),2,2)).toEqual({address:cues.focus});
  expect(slashGate(g,s,1,2).waive).toBe(false);
});

test("13510/13564 any hand card, distant target, three draws of two with private replay",()=>{
  const g=bench(["关羽","张飞","吕布","赵云"],[["决斗"]]),s=startGuan(0);
  g.turn.attacks=1;
  expect(wushengOptions(g,s,1,0,guan.wusheng)).toEqual([]);
  openFocus(g,s,w(1),1,2);
  expect(wushengOptions(g,s,1,1,guan.wusheng)).toEqual([]);
  const list=wushengOptions(g,s,1,0,guan.wusheng);
  expect(list).toHaveLength(3);
  expect(list.every(a=>a.type==="play" && a.target===2)).toBe(true);
  expect(convert(g,s,w(2),1,null)).toBe(undefined);
  const saved=JSON.parse(JSON.stringify(s));
  const committed=convert(g,s,w(2),1,list[1])!;
  expect(committed).toEqual(convert(g,saved,w(2),1,list[1]));
  expect(committed.address).toEqual(cues.convert);
  const use={actor:0,target:2,card:g.players[0].hand[0],as:"火杀"};
  let t=fixture(g,{kind:"launch",use});
  expect(t.players[2].hp).toBe(3);
  expect(t.players[0].hand).toEqual([]);
  for(let seq=3;seq<=5;seq++){
    const reward=designated(t,s,w(seq),1,use)!;
    t=fixture(t,reward);
    expect(designated(t,s,w(seq),1,use)).toBe(undefined);
  }
  expect(t.players[0].hand).toHaveLength(6);
  expect(slashGate(t,s,1,2)).toEqual({waive:false,exclude:true});
  expect(slashGate(t,s,1,3).exclude).toBe(false);
  expect(designated(t,s,w(6),1,use)).toBe(undefined);
});

test("13510/13564 Duel response can spend a non-red card without triggering target draws",()=>{
  const t=play(bench(["张飞","关羽"],[["决斗"],["过河拆桥","杀"]]),"决斗",1);
  const s=startGuan(1),list=wushengOptions(t,s,1,1,guan.wusheng);
  expect(list.some(a=>a.type==="respond" && a.card===t.players[1].hand[0] && a.as==="雷杀")).toBe(true);
  expect(convert(t,s,w(1,1),1,list[0])?.address).toEqual(cues.convert);
  expect(s.count).toBe(0);
});

test("13510/13563 only own-turn lethal damage, cancel all later card targets, lifetime once per seat",()=>{
  const g=bench(["关羽","张飞","吕布"]),s=startGuan(0);
  g.players[1].shield=1;
  expect(yijue(g,s,y(1),0,1,4)).toBe(undefined);
  expect(yijue(g,s,y(1),2,1,9)).toBe(undefined);
  expect(yijue(g,s,y(1),0,0,9)).toBe(undefined);
  expect(yijue(g,s,y(1),0,1,5)).toEqual({prevent:true,address:cues.spare});
  expect(cancelled(g,s,0,1)).toBe(true);
  expect(cancelled(g,s,2,1)).toBe(false);
  const copy=JSON.parse(JSON.stringify(s));
  g.turn.number++;
  expect(cancelled(g,copy,0,1)).toBe(false);
  expect(yijue(g,copy,y(2),0,1,9)).toBe(undefined);
  expect(yijue(g,copy,y(2),0,2,4)?.prevent).toBe(true);
});
