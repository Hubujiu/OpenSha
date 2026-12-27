import { expect,test } from "nsh/test";
import { bindQueen,blame,cues,expireBird,guonvwang,intercept,punish,yichong,type QueenState } from "../engine/abilities/msgs-13224.ts";
import { bench } from "./lab.ts";
import { choose,take } from "./position.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"]);
  g.turn.phase="prepare";
  const s=bindQueen(guonvwang.versionKey,0),at=g.revision,t=g.players[1];
  const a=take(g,"杀","♠"),b=take(g,"杀","♠"),red=take(g,"桃","♥");
  t.hand.push(a,b,red);
  const gear=take(g,"八卦阵","♠");
  t.equipment.armor=gear;
  return {g,s,at,t,a,b,red,gear};
}
test("[sk-13226] timing, cancellation, one hidden hand card plus matching equipment, replayable replacement",()=>{
  function run(restore:boolean){
    const {g,s,at,t,a,b,red,gear}=start();
    expect(yichong(g,s,at,0,"♠")).toBe(undefined);
    expect(yichong(g,s,at-1,1,"♠")).toBe(undefined);
    const seq=g.sequence;
    expect(yichong(g,s,at,1,"♠")).toEqual(cues.mark);
    expect(t.hand).toHaveLength(2);
    expect(t.hand).toContain(red);
    expect(g.players[0].hand).toHaveLength(2);
    expect(g.players[0].hand).toContain(gear);
    expect(g.events.filter(e=>e.seq>seq&&e.type==="take").map(e=>"card" in e?e.card:0)).toEqual([gear,null]);
    expect(yichong(g,s,at,2,"♥")).toBe(undefined);
    const copy:QueenState=restore?JSON.parse(JSON.stringify(s)):s;
    expect(intercept(g,copy,2,a)).toBe(undefined);
    expect(intercept(g,copy,1,red)).toBe(undefined);
    expect(intercept(g,copy,1,a)).toEqual(cues.redirect);
    expect(intercept(g,copy,1,b)).toBe(undefined);
    expect(copy.bird?.target).toBe(1);
    g.turn.number++;g.turn.seat=2;
    expireBird(g,copy);
    expect(copy.bird?.target).toBe(1);
    g.turn.number++;g.turn.seat=0;
    expireBird(g,copy);
    expect(copy.bird).toBe(undefined);
    return {copy,players:g.players,rng:g.rng};
  }
  expect(run(true)).toEqual(run(false));
  const {g,s,at}=start();
  expect(()=>bindQueen("msgs-13224-test",0)).toThrow();
  expect(yichong(g,s,at,null,"♠")).toBe(undefined);
  expect(yichong(g,s,at,1,"♠")).toBe(undefined);
  expect(s.bird).toBe(undefined);
});

test("[sk-13228] single target must differ from bird, multiple targets forbid only Slash attribution",()=>{
  const {g,s,at,a}=start();
  const card=take(g,"南蛮入侵"),u={actor:0,target:2,card:a};
  const e={kind:"damage",source:0,target:2,card:a,damage:1,nature:"normal",spread:false} as const;
  expect(blame(g,s,u,[2],e)).toBe(undefined);
  yichong(g,s,at,1,"♣");
  expect(blame(g,s,u,[2],e)?.effect.source).toBe(1);
  expect(blame(g,s,u,[1],{...e,target:1})).toBe(undefined);
  expect(blame(g,s,u,[1,2],e)).toBe(undefined);
  expect(blame(g,s,u,[2],{...e,source:2})).toBe(undefined);
  expect(blame(g,s,{...u,card},[1,2],{...e,card})?.address).toEqual(cues.blame);
  expect(e.source).toBe(0);
});

test("[sk-13228] strictly above three HP, optional post-damage effect has no source",()=>{
  const {g,s,at,t}=start();
  yichong(g,s,at,1,"♦");
  t.hp=3;
  expect(punish(g,s,1,0,1,true)).toBe(undefined);
  t.hp=4;
  expect(punish(g,s,2,0,1,false)).toBe(undefined);
  expect(punish(g,s,2,0,1,true)).toBe(undefined);
  expect(punish(g,s,3,0,2,true)).toEqual(cues.punish);
  g.turn.phase="play";
  const hit=choose({...g,prompt:{kind:"pick",actor:0,title:"fixture",options:[{label:"run",steps:[]}]}});
  expect(hit.events.find(e=>e.type==="damage")).toMatchObject({source:null,actor:1,amount:1});
  expect(hit.players[1].hp).toBe(3);
});
