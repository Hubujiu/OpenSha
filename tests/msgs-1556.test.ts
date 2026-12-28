import { expect,test } from "nsh/test";
import { bindDai,chooseQianxi,cues,daiDistance,jieMadai,openQianxi,payQianxi,
  qianxiAllowed,qianxiCosts,qianxiTargets,type DaiState } from "../engine/abilities/msgs-1556.ts";
import { bench } from "./lab.ts";
import { take } from "./position.ts";
import { legalActions } from "../engine/rules.ts";
import { checkState } from "../engine/invariants.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备","张飞","吕蒙","陆逊"]),s=bindDai(jieMadai.versionKey,0);
  g.turn.phase="prepare";
  const cost=take(g,"杀","♠"),black=take(g,"杀","♣"),red=take(g,"闪","♦");
  g.players[0].hand.push(cost);
  g.players[2].hand.push(black,red);
  return {g,s,at:g.revision,cost,black,red};
}
test("[sk-4778] outward floor, native distance not discounted twice; skip and decline never draw",()=>{
  const {g,s,at}=start(),seq=g.sequence;
  expect(()=>bindDai("msgs-1541-classic",0)).toThrow();
  expect(daiDistance(g,s,0)).toBe(0);
  expect(daiDistance(g,s,1)).toBe(1);
  expect(daiDistance(g,s,2)).toBe(1);
  expect(daiDistance(g,s,2,true)).toBe(2);
  expect(daiDistance(g,s,3)).toBe(2);
  g.turn.skipped.push("prepare");
  expect(openQianxi(g,s,at,true)).toBe(undefined);
  g.turn.skipped.pop();
  expect(openQianxi(g,s,at,false)).toBe(undefined);
  expect(openQianxi(g,s,at,true)).toBe(undefined);
  expect(g.sequence).toBe(seq);
});
test("[sk-4780] private draw then actual discard, forced range-one target and replay from both windows",()=>{
  function run(restore:boolean){
    const {g,s,at,cost,black,red}=start(),seq=g.sequence;
    const copy=(x:DaiState):DaiState=>restore?JSON.parse(JSON.stringify(x)):x;
    expect(openQianxi(g,s,at-1,true)).toBe(undefined);
    expect(openQianxi(g,s,at,true)).toEqual(cues.ambush);
    expect(g.players[0].hand).toHaveLength(2);
    expect(g.events.filter(e=>e.seq>seq&&"card" in e)).toEqual([]);
    const t=copy(s);
    expect(qianxiCosts(g,t,2)).toEqual([]);
    expect(qianxiTargets(g,t)).toEqual([]);
    expect(payQianxi(g,t,at,0,black)).toBe(false);
    expect(payQianxi(g,t,at,0,cost)).toBe(true);
    const state=copy(t);
    expect(g.discardPile).toEqual([cost]);
    expect(chooseQianxi(g,state,at,0,3)).toBe(false);
    expect(chooseQianxi(g,state,at,0,null)).toBe(false);
    expect(chooseQianxi(g,state,at,0,2)).toBe(true);
    expect(chooseQianxi(g,state,at,0,1)).toBe(false);
    const a={actor:2,at,type:"respond",card:black,as:"闪"} as const;
    expect(qianxiAllowed(g,state,a)).toBe(false);
    expect(qianxiAllowed(g,state,{...a,actor:1})).toBe(true);
    expect(qianxiAllowed(g,state,{...a,card:red})).toBe(true);
    expect(qianxiAllowed(g,state,{...a,materials:[black,red]})).toBe(true);
    expect(qianxiAllowed(g,state,{actor:2,at,type:"play",card:black,target:1})).toBe(false);
    expect(qianxiAllowed(g,state,{actor:2,at,type:"discard",card:black})).toBe(true);
    g.turn.number++;
    expect(qianxiAllowed(g,state,a)).toBe(true);
    g.turn.phase="play";checkState(g);
    return {events:g.events,players:g.players,state};
  }
  expect(run(true)).toEqual(run(false));
});
test("[sk-4780] red equipment payment removes a real Dodge response, preserves pass",()=>{
  const {g,s,at}=start();
  const id=take(g,"诸葛连弩","♦");
  g.players[0].equipment.weapon=id;
  openQianxi(g,s,at,true);
  expect(payQianxi(g,s,at,0,id)).toBe(true);
  expect(g.players[0].equipment.weapon).toBe(undefined);
  chooseQianxi(g,s,at,0,2);
  const card=g.players[0].hand[0];
  g.prompt={kind:"evade",actor:2,source:0,card,damage:1,nature:"normal",
    attack:{kind:"attack",source:0,target:2,card,damage:1,nature:"normal"}};
  const actions=legalActions(g);
  expect(actions.some(a=>a.type==="respond")).toBe(true);
  expect(actions.filter(a=>qianxiAllowed(g,s,a)).map(a=>a.type)).toEqual(["pass"]);
});
