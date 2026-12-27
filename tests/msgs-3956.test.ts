import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit} from "../engine/zones.ts";
import type {Game} from "../engine/model.ts";
import {announceEnvy,beginPlan,chooseAid,finishPlan,mirrorAid,planResult,xi,xiSkills} from "../engine/abilities/msgs-3956.ts";

function fixture(){
  const g=setup([[],["杀","闪"],["桃"]]);
  const general={name:"戏志才",versionKey:xi,skills:xiSkills.map(s=>s.key),hp:3,gender:"男",faction:"魏"} as const;
  g.players[2].general=general;
  g.players[2].hp=g.players[2].maxHp=3;
  g.prompt=null;
  g.turn.phase="prepare";
  return g;
}
function hit(g:Game,actor:number,amount=1){
  emit(g,{type:"damage",actor,source:0,amount,nature:"normal"});
  return g.events.at(-1)!;
}
function judge(g:Game,red:boolean){
  const card=take(g,"杀",red?"♥":"♠");
  g.drawPile.push(card);
  expect(beginPlan(g,2,hit(g,2),true)).toBe(true);
  for(let n=0;n<40;n++){
    const e=g.stack.pop()!;
    if(e.kind==="judgeResult"){
      expect(e.revealed).toBe(card);
      expect(planResult(g,2,card)).toBe(true);
      resolveEffect(g,e);
      return card;
    }
    if(e.kind==="judgeStart" || e.kind==="bus" || e.kind==="replaceJudge")resolveEffect(g,e);
    else throw Error(e.kind);
  }
  throw Error("missing judgement");
}
function step(g:Game){
  const e=g.stack.pop()!;
  if(e.kind==="take" || e.kind==="draw" || e.kind==="heal" || e.kind==="damage" || e.kind==="gain" ||
    e.kind==="discard")resolveEffect(g,e);
  else throw Error(e.kind);
}
test("[sk-3963] opening mandatory other, actual damage and heal mirror once; reject forged amounts",()=>{
  const g=fixture();
  expect(chooseAid(g,2,2)).toBe(false);
  expect(chooseAid(g,2,1)).toBe(true);
  expect(chooseAid(g,2,0)).toBe(false);
  const e=hit(g,1,2);
  if(e.type!=="damage")throw Error("event");
  expect(mirrorAid(g,2,{...e,amount:3})).toBe(false);
  expect(mirrorAid(g,2,e)).toBe(true);
  expect(mirrorAid(g,2,e)).toBe(false);
  step(g);
  while(g.stack.at(-1)?.kind==="bus" || g.stack.at(-1)?.kind==="applyDamage"){
    const job=g.stack.pop()!;
    if(job.kind==="bus" || job.kind==="applyDamage")resolveEffect(g,job);
  }
  expect(g.players[2].hp).toBe(1);
  emit(g,{type:"heal",actor:1,amount:1});
  expect(mirrorAid(g,2,g.events.at(-1)!)).toBe(true);
  step(g);
  expect(g.players[2].hp).toBe(2);
  expect(mirrorAid(g,2,hit(g,3))).toBe(false);
});
test("[sk-3963] reject later phase, concealed, non-identity and homonymous version",()=>{
  const g=fixture();
  g.turn.phase="play";
  expect(chooseAid(g,2,1)).toBe(false);
  g.turn.phase="prepare";
  g.players[2].concealed=true;
  expect(chooseAid(g,2,1)).toBe(false);
  g.players[2].concealed=false;
  const wrong={...g.players[2].general!,versionKey:"msgs-3956-other"};
  const original=g.players[2].general;
  g.players[2].general=wrong;
  expect(chooseAid(g,2,1)).toBe(false);
  g.players[2].general=original;
  g.scenario={...g.scenario,identity:undefined};
  expect(chooseAid(g,2,1)).toBe(false);
});
test("[sk-3962][sk-3964] real judge, only owner gains final card; red doubles for protected seat after restore",()=>{
  const g=fixture();
  chooseAid(g,2,1);
  const card=judge(g,true),copy:Game=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(announceEnvy(h,1,card)).toBe(false);
    expect(announceEnvy(h,2,h.drawPile[0])).toBe(false);
    expect(announceEnvy(h,2,card)).toBe(true);
    expect(announceEnvy(h,2,card)).toBe(false);
    step(h);
    expect(h.players[2].hand.includes(card)).toBe(true);
    expect(finishPlan(h,2,1,null)).toBe(true);
    expect(finishPlan(h,2,1,null)).toBe(false);
    expect(h.events.at(-1)).toMatchObject({origin:{skillId:"sk-3964",branchId:"double"}});
    step(h);
    expect(h.players[1].hand).toHaveLength(4);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[sk-3964] red normal seat draws one; black never selects an opponent hand ID, deterministic random loss",()=>{
  const red=fixture();
  chooseAid(red,2,1);
  judge(red,true);
  expect(finishPlan(red,2,3,null)).toBe(true);
  step(red);
  expect(red.players[3].hand).toHaveLength(1);
  const g=fixture();
  chooseAid(g,2,1);
  judge(g,false);
  const copy:Game=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(finishPlan(h,2,1,h.players[1].hand[0])).toBe(false);
    expect(finishPlan(h,2,1,null)).toBe(true);
    step(h);
    expect(h.players[1].hand).toHaveLength(1);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[sk-3964] declines consume one opportunity per damage point without publishing",()=>{
  const g=fixture();
  chooseAid(g,2,1);
  const e=hit(g,2,2);
  expect(beginPlan(g,2,e,false)).toBe(true);
  expect(beginPlan(g,2,e,false)).toBe(true);
  expect(beginPlan(g,2,e,true)).toBe(false);
  expect(g.sequence).toBe(e.seq);
  const old=hit(g,2);
  g.turn.number++;
  expect(beginPlan(g,2,old,true)).toBe(false);
});
