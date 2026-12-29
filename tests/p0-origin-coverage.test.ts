import {expect,test} from "nsh/test";
import {newMatch,perspective,submit} from "../engine/index.ts";
import type {GameEvent,Match} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {caiAt} from "./cai-pilot.ts";
import {thirdAt} from "./h3-third.ts";
import {decide} from "./h4.ts";

// Select only from the acting player's menu. Seat 3 is an uninvolved observer
// in all four matches and must receive the public skill origin and outcome.
function pick(m:Match,actor:number,title:string,accept:(o:{label:string;target?:number;card?:number})=>boolean){
  const v=perspective(m.state,actor),q=v.prompt;
  if(q?.kind!=="pick" || q.actor!==actor || !q.title.startsWith(title))throw Error("Missing prompt "+title);
  const index=q.options.findIndex(accept);
  const action=v.actions.find(a=>a.type==="choose" && a.index===index);
  if(!action)throw Error("Missing option for "+title);
  return submit(m,action);
}

function observed(before:Match,after:Match){
  return perspective(after.state,3).events.filter(e=>e.seq>before.state.sequence);
}

function origin(e:GameEvent,actor:number,name:string,versionKey:string,skillId:string,branchId:string){
  expect(e).toMatchObject({type:"skill",actor,name,origin:{versionKey,skillId,sourceId:"printed",branchId}});
}

test("[sk-4656] 强袭 · paying HP instead of a weapon precedes damage to the same target",()=>{
  const key="msgs-1065-classic";
  let m=newMatch(pilotIdentity(5,key),20);
  while(m.state.revision<13)m=submit(m,decide(m.state,key,1));
  const hp=observed(m,pick(m,4,"强袭",o=>o.target===0 && o.card===undefined));
  const weapon=observed(m,pick(m,4,"强袭",o=>o.target===0 && o.card!==undefined));
  origin(hp[0],4,"强袭",key,"sk-4656","hp");
  origin(weapon[0],4,"强袭",key,"sk-4656","weapon");
  expect(hp[1]).toMatchObject({type:"loseHp",actor:4,amount:1});
  expect(weapon[1]).toMatchObject({type:"discard",actor:4});
  for(const events of [hp,weapon])expect(events[2]).toMatchObject({type:"damage",source:4,actor:0,amount:1});
});

test("[sk-3964] 筹策 · red judgment draws one for self and two for the 先辅 partner",()=>{
  const key="msgs-3956-classic",m=thirdAt(key,6,14);
  const v=perspective(m.state,3),judge=v.events.findLast(e=>e.type==="judge" && e.name==="筹策");
  if(judge?.type!=="judge")throw Error("Missing 筹策 judgment");
  expect(v.scenario.cards[judge.card].suit).toBe("♥");
  const self=observed(m,pick(m,1,"筹策 · 选择摸牌者",o=>o.target===1));
  const partner=observed(m,pick(m,1,"筹策 · 选择摸牌者",o=>o.target===0));
  origin(self[0],1,"筹策",key,"sk-3964","red");
  origin(partner[0],1,"筹策",key,"sk-3964","double");
  expect(self[1]).toMatchObject({type:"draw",actor:1,amount:1});
  expect(partner[1]).toMatchObject({type:"draw",actor:0,amount:2});
});

test("[sk-4086] 鸡肋 · declaring equipment removes the damage source's legal equipment play",()=>{
  const key="msgs-4084-classic",m=thirdAt(key,6,10);
  expect(perspective(m.state,3).events.at(-1)).toMatchObject({type:"damage",actor:1,source:0});
  const ban=pick(m,1,"鸡肋",o=>o.label==="装备"),pass=pick(m,1,"鸡肋",o=>o.label==="放弃");
  origin(observed(m,ban)[0],1,"鸡肋",key,"sk-4086","equipment");
  expect(observed(m,pass).some(e=>e.type==="skill" && e.origin?.skillId==="sk-4086")).toBe(false);
  const free=perspective(pass.state,0),blocked=perspective(ban.state,0);
  const play=free.actions.find(a=>a.type==="play" && free.scenario.cards[a.card].family==="装备");
  if(play?.type!=="play")throw Error("Missing equipment play");
  expect(blocked.prompt).toMatchObject({kind:"play",actor:0});
  expect(blocked.hand).toContain(play.card);
  expect(blocked.actions.some(a=>a.type==="play" && a.card===play.card)).toBe(false);
});

test("[sk-3808] 陈情 · four distinct suits let the helper play a virtual 桃 on the patient",()=>{
  const key="msgs-3807-classic";
  let m=caiAt(1,19);
  m=pick(m,0,"陈情 · 选择协助者",o=>o.target===2);
  function discard(at:Match,suit:string){
    const cards=perspective(at.state,2).scenario.cards;
    return pick(at,2,"陈情 · 弃牌",o=>o.card!==undefined && cards[o.card].suit===suit);
  }
  for(const suit of ["♣","♠","♦"])m=discard(m,suit);
  const peach=observed(m,discard(m,"♥")),repeat=observed(m,discard(m,"♠"));
  expect(peach.slice(0,4).every(e=>e.type==="discard" && e.actor===2)).toBe(true);
  origin(peach[4],0,"陈情",key,"sk-3808","peach");
  expect(peach[5]).toMatchObject({type:"play",actor:2,target:1,as:"桃"});
  expect(peach[6]).toMatchObject({type:"heal",actor:1,amount:1});
  origin(repeat[4],0,"陈情",key,"sk-3808","discard");
  expect(repeat.some(e=>e.type==="play" && e.as==="桃")).toBe(false);
});
