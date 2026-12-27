import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {councilPhase,pardon,removeOne,dissentWindow,dissent,qiWangYun} from "../engine/abilities/msgs-14011.ts";

const binding={versionKey:qiWangYun.versionKey,mode:"identity",owner:0} as const;
function setup(){
  const g=bench(["张飞","赵云","吕布","关羽"],[[],["闪","杀"],[],["杀","杀"]]);
  const answers=[0,2].map(actor=>{
    const card=take(g,"桃");
    g.players[actor].hand.push(card);
    return {actor,card};
  });
  return {g,answers,b:councilPhase(g,binding)};
}
test("[msgs-14011-classic-sk-14020] 赦论 sealed replies, stale, range, cap, cancellation and replay",()=>{
  const {g,b,answers}=setup(),seq=g.sequence;
  const saved=JSON.stringify([g,b]);
  for(const targets of [[],[1,1],[0],[2]])expect(pardon(g,b,seq,targets,answers)).toBe(undefined);
  expect(pardon(g,b,seq,[1],answers.slice(0,1))).toBe(undefined);
  expect(pardon(g,b,seq-1,[1],answers)).toBe(undefined);
  expect(pardon(g,{...b,mode:"landlord"},seq,[1,3],answers)).toBe(undefined);
  expect(pardon(g,{...b,versionKey:"msgs-14010-classic"},seq,[1],answers)).toBe(undefined);
  expect(JSON.stringify([g,b])).toBe(saved);
  const [copy,state]=JSON.parse(saved);
  const r=pardon(g,b,seq,[3,1],answers)!;
  expect(r.discards).toEqual([1,1,3,3]);
  expect(pardon(copy,state,seq,[1,3],answers.slice().reverse())).toEqual(r);
  expect(JSON.stringify([g,b])).toBe(JSON.stringify([copy,state]));
  expect(pardon(g,b,g.sequence,[1],answers)).toBe(undefined);
  expect(removeOne(g,b,r.discards,g.sequence,g.players[1].hand[0])).toBe(false);
  for(let i=0;i<2;i++){
    expect(removeOne(g,b,r.discards,g.sequence,null)).toBe(true);
    const e=g.stack.pop()!;
    if(e.kind!=="take")throw Error("missing discard");
    resolveEffect(g,e);
  }
  expect(g.players[1].hand.length).toBe(0);
  expect(r.discards).toEqual([3,3]);
});
test("[msgs-14011-classic-sk-14020] 赦论 black, tied, equipment and shortfall",()=>{
  for(const n of [1,2]){
    const {g,b,answers}=setup();
    for(const a of answers.slice(0,n)){
      g.drawPile.push(a.card);
      a.card=take(g,"杀","♠");
      g.players[a.actor].hand=[a.card];
    }
    const count=g.stack.length;
    const r=pardon(g,b,g.sequence,[1],answers)!;
    expect(r.result).toBe(n===1?"tie":"black");
    expect(g.stack.length-count).toBe(n-1);
    if(n===2)expect(g.stack[count]).toEqual({kind:"damage",target:1,source:0,damage:1,nature:"normal",spread:false});
  }
  const {g,b,answers}=setup();
  g.drawPile.push(...g.players[1].hand.splice(0));
  equip(g,1,"八卦阵");
  const q=pardon(g,b,g.sequence,[1],answers)!.discards;
  expect(removeOne(g,b,q,g.sequence,g.players[1].equipment.armor!)).toBe(true);
  const e=g.stack.pop()!;
  if(e.kind!=="take")throw Error("missing equipment");
  resolveEffect(g,e);
  expect(removeOne(g,b,q,g.sequence,null)).toBe(true);
  expect(q).toEqual([]);
});
test("[msgs-14011-classic-sk-14021] 伐异 reacts independently of winner, excludes own side, one-shot",()=>{
  const {g}=setup();
  const votes=[true,false,true,false].map((red,actor)=>({red,actor}));
  expect(dissentWindow(g,binding,votes.slice(1))).toBe(undefined);
  const w=dissentWindow(g,binding,votes)!;
  expect(dissent(g,{...w,mode:"landlord"},[1,3])).toBe(false);
  expect(dissent(g,{...w,seq:w.seq-1},[1])).toBe(false);
  expect(dissent(g,w,[2])).toBe(false);
  const cancel={...w};
  expect(dissent(g,cancel,[])).toBe(true);
  expect(dissent(g,cancel,[1])).toBe(false);
  expect(dissent(g,w,[3,1])).toBe(true);
  expect(g.stack.slice(-2)).toEqual([3,1].map(target=>({kind:"damage",target,source:0,damage:1,nature:"normal",spread:false})));
  expect(dissent(g,w,[1])).toBe(false);
});
